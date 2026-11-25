import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { and, eq } from 'drizzle-orm';
import { strFromU8, unzipSync } from 'fflate';
import { createLocalDb } from '../src/lib/server/db/adapter-local';
import {
	deckChunks,
	decks,
	inviteCodes,
	userWordProgress,
	users
} from '../src/lib/server/db/schema';
import {
	createSession,
	generateId,
	getAppSettings,
	hashPassword,
	invalidateSessionByTokenHash,
	sha256Hex,
	verifyPassword
} from '../src/lib/server/auth';
import { applyProgressAction, buildPersonalUnits, ensureScreenSeed, getDeckUserData } from '../src/lib/server/progress';
import { getPeersSummary, getTodayYmd, recordHeartbeat } from '../src/lib/server/presence';
import { randomShuffle, seededShuffle } from '../src/lib/shuffle';
import { buildOneNotePerWordFiles, buildSingleObsidianMarkdown } from '../src/lib/obsidian/markdown';
import { buildObsidianZip } from '../src/lib/obsidian/zip';
import { writeLocalObsidianExport } from '../src/lib/server/local-export-fs';
import { validateDeckPayload } from '../src/lib/deck-validation';

const tempRoot = `/tmp/vocab-e2e-${Date.now()}`;
const tempDbPath = `${tempRoot}/test.db`;
const tempExportDir = `${tempRoot}/exports`;
mkdirSync(tempRoot, { recursive: true });
process.env.DATABASE_PATH = tempDbPath;
process.env.LOCAL_EXPORT_DIR = tempExportDir;

try {
	console.log('1. Initializing temporary SQLite DB & verifying defaults...');
	const db = createLocalDb(tempDbPath);
	const settings = await getAppSettings(db);
	assert.equal(settings.registrationMode, 'invite_only');
	assert.equal(settings.minSweepIntervalHours, 3, 'Default sweep interval must be 3 hours');

	console.log('2. Testing CLI admin creation & --d1-sql output...');
	const d1Proc = Bun.spawnSync(
		[
			'bun',
			'run',
			'scripts/create-admin.ts',
			'--username',
			'e2eadmin',
			'--password',
			'Secret123!',
			'--d1-sql'
		],
		{ cwd: resolve('.') }
	);
	assert.equal(d1Proc.exitCode, 0);
	const d1SqlOut = d1Proc.stdout.toString();
	assert.ok(d1SqlOut.includes("INSERT INTO users"), 'Expected --d1-sql INSERT statement');

	const cliAdminProc = Bun.spawnSync(
		[
			'bun',
			'run',
			'scripts/create-admin.ts',
			'--username',
			'e2eadmin',
			'--password',
			'Secret123!',
			'--display-name',
			'测试管理员'
		],
		{ cwd: resolve('.'), env: { ...process.env, DATABASE_PATH: tempDbPath } }
	);
	assert.equal(cliAdminProc.exitCode, 0, cliAdminProc.stderr.toString());

	const adminRow = await db.select().from(users).where(eq(users.username, 'e2eadmin')).get();
	assert.ok(adminRow && adminRow.role === 'admin');
	assert.ok(await verifyPassword('Secret123!', adminRow.passwordHash, adminRow.passwordSalt));

	console.log('3. Testing invite code registration, password verification, and session hashing...');
	await db
		.insert(inviteCodes)
		.values({
			code: 'E2E-ROOM',
			label: 'E2E Test',
			maxUses: 5,
			usedCount: 0,
			isActive: true,
			createdBy: adminRow.id,
			createdAt: Date.now()
		})
		.run();

	// Register User A & User B via direct auth helpers
	const now = Date.now();
	const passA = await hashPassword('PeerA123!');
	const userAId = generateId();
	await db
		.insert(users)
		.values({
			id: userAId,
			username: 'alice',
			displayName: 'Alice',
			avatarColor: '#6E8B7A',
			passwordHash: passA.hash,
			passwordSalt: passA.salt,
			role: 'user',
			isActive: true,
			unitSizePref: 25,
			speechAccent: 'en-US',
			createdAt: now
		})
		.run();

	const passB = await hashPassword('PeerB123!');
	const userBId = generateId();
	await db
		.insert(users)
		.values({
			id: userBId,
			username: 'bob',
			displayName: 'Bob',
			avatarColor: '#738598',
			passwordHash: passB.hash,
			passwordSalt: passB.salt,
			role: 'user',
			isActive: true,
			unitSizePref: 25,
			speechAccent: 'en-GB',
			createdAt: now
		})
		.run();

	const sessA = await createSession(db, userAId);
	assert.notEqual(sessA.token, sessA.tokenHash);
	assert.equal(await sha256Hex(sessA.token), sessA.tokenHash);
	await invalidateSessionByTokenHash(db, sessA.tokenHash);

	console.log('4. Importing sample-deck and testing strict mastery & 3h cooldown rules...');
	const sampleDeckRaw = JSON.parse(readFileSync(resolve('examples/sample-deck/deck.json'), 'utf8'));
	const sampleWordsRaw = JSON.parse(readFileSync(resolve('examples/sample-deck/words.json'), 'utf8'));
	const validRes = validateDeckPayload(sampleDeckRaw, sampleWordsRaw);
	assert.equal(validRes.ok, true);
	const deck = validRes.deck!;
	const words = validRes.words!;

	await db
		.insert(decks)
		.values({
			id: deck.id,
			title: deck.title,
			exam: deck.exam,
			description: deck.description,
			version: deck.version,
			wordCount: words.length,
			updatedAt: now
		})
		.run();

	await db
		.insert(deckChunks)
		.values({
			deckId: deck.id,
			chunkIndex: 0,
			payloadJson: JSON.stringify(words),
			etag: 'e2e-etag'
		})
		.run();

	// Flag 12 words for User A
	for (const w of words.slice(0, 12)) {
		const r = await applyProgressAction(db, userAId, {
			action: 'flag_unknown',
			deckId: deck.id,
			wordId: w.id
		});
		assert.equal(r.ok, true);
	}

	// Unsupported direct master action must fail
	const directMaster = await applyProgressAction(db, userAId, {
		// @ts-expect-error testing invalid action rejection
		action: 'mark_mastered',
		deckId: deck.id,
		wordId: words[0].id
	});
	assert.equal(directMaster.ok, false);
	assert.equal(directMaster.status, 400);

	// Sweep & Unit slicing MUST stay locked until round 1 screening completes
	const preCompleteSummary = await getDeckUserData(db, userAId, deck.id, 10);
	assert.equal(preCompleteSummary.state.round1CompletedAt, null);
	assert.equal(preCompleteSummary.sweepReadyCount, 0);

	// Helper to age lastSweepAt beyond 3 hours for testing
	const ageLastSweep = async (wordId: string, hoursAgo = 3.1) => {
		await db
			.update(userWordProgress)
			.set({ lastSweepAt: Date.now() - Math.round(hoursAgo * 3600_000) })
			.where(
				and(
					eq(userWordProgress.userId, userAId),
					eq(userWordProgress.deckId, deck.id),
					eq(userWordProgress.wordId, wordId)
				)
			)
			.run();
	};

	await ageLastSweep(words[0].id);
	const blockedPreRound1Sweep = await applyProgressAction(db, userAId, {
		action: 'sweep_pass',
		deckId: deck.id,
		wordId: words[0].id
	});
	assert.equal(blockedPreRound1Sweep.ok, false);
	assert.equal(blockedPreRound1Sweep.status, 409);
	assert.equal(blockedPreRound1Sweep.error, 'round1_incomplete');

	// Completing round 1 screening unlocks Sweep and Unit slicing
	const completeRound1 = await applyProgressAction(db, userAId, {
		action: 'advance_round1',
		deckId: deck.id,
		cursor: words.length
	});
	assert.equal(completeRound1.ok, true);
	assert.ok(completeRound1.data?.round1CompletedAt);

	// Re-flag / test immediate cooldown on word[1] (newly flagged, within 3h cooldown MUST fail with 409)
	const blockedSweep = await applyProgressAction(db, userAId, {
		action: 'sweep_pass',
		deckId: deck.id,
		wordId: words[1].id
	});
	assert.equal(blockedSweep.ok, false);
	assert.equal(blockedSweep.status, 409);
	assert.equal(blockedSweep.error, 'cooldown');
	assert.ok((blockedSweep.remainingMs ?? 0) > 2.9 * 3600_000);

	// Pass 1 -> streak 1
	await ageLastSweep(words[0].id);
	const pass1 = await applyProgressAction(db, userAId, {
		action: 'sweep_pass',
		deckId: deck.id,
		wordId: words[0].id
	});
	assert.equal(pass1.ok, true);
	assert.equal(pass1.data?.knownStreak, 1);
	assert.equal(pass1.data?.status, 'unknown');

	// Immediate Pass 2 must be blocked by cooldown
	const blockedPass2 = await applyProgressAction(db, userAId, {
		action: 'sweep_pass',
		deckId: deck.id,
		wordId: words[0].id
	});
	assert.equal(blockedPass2.status, 409);

	// Pass 2 after cooldown -> streak 2
	await ageLastSweep(words[0].id);
	const pass2 = await applyProgressAction(db, userAId, {
		action: 'sweep_pass',
		deckId: deck.id,
		wordId: words[0].id
	});
	assert.equal(pass2.ok, true);
	assert.equal(pass2.data?.knownStreak, 2);
	assert.equal(pass2.data?.status, 'unknown');

	// Fail resets streak back to 0!
	const failReset = await applyProgressAction(db, userAId, {
		action: 'sweep_fail',
		deckId: deck.id,
		wordId: words[0].id
	});
	assert.equal(failReset.ok, true);
	assert.equal(failReset.data?.knownStreak, 0);

	// Now 3 consecutive aged passes -> promotes to 'mastered'
	for (let streak = 1; streak <= 3; streak++) {
		await ageLastSweep(words[0].id);
		const stepRes = await applyProgressAction(db, userAId, {
			action: 'sweep_pass',
			deckId: deck.id,
			wordId: words[0].id
		});
		assert.equal(stepRes.ok, true);
		assert.equal(stepRes.data?.knownStreak, streak);
		assert.equal(stepRes.data?.status, streak === 3 ? 'mastered' : 'unknown');
	}

	console.log('5. Verifying dynamic personal Unit slicing & rebalancing...');
	const beforeSummary = await getDeckUserData(db, userAId, deck.id, 10);
	const unitsBefore = buildPersonalUnits(words, beforeSummary.progress, 10);
	assert.deepEqual(
		unitsBefore.map((u) => u.items.length),
		[10, 2]
	);

	// Rebalance compacts remaining 11 unknown words into [10, 1] and archives mastered word
	const rebalRes = await applyProgressAction(db, userAId, {
		action: 'rebalance_units',
		deckId: deck.id
	});
	assert.equal(rebalRes.ok, true);
	assert.equal(rebalRes.data?.activeCount, 11);

	const afterSummary = await getDeckUserData(db, userAId, deck.id, 10);
	const unitsAfter = buildPersonalUnits(words, afterSummary.progress, 10);
	assert.deepEqual(
		unitsAfter.map((u) => u.items.length),
		[10, 1]
	);
	assert.equal(unitsAfter.every((u) => u.masteredCount === 0), true);

	console.log('6. Verifying user data isolation & peers presence aggregation...');
	await applyProgressAction(db, userBId, {
		action: 'flag_unknown',
		deckId: deck.id,
		wordId: words[15].id
	});
	await applyProgressAction(db, userAId, {
		action: 'advance_round1',
		deckId: deck.id,
		cursor: 14,
		dateYmd: getTodayYmd()
	});

	const userBSummary = await getDeckUserData(db, userBId, deck.id);
	assert.equal(userBSummary.totalFlagged, 1);
	assert.equal(userBSummary.state.round1Cursor, 0);

	await recordHeartbeat(db, userAId, {
		deltaSeconds: 120,
		dateYmd: getTodayYmd(),
		activityType: 'sweeping',
		currentDeckId: deck.id,
		currentDetail: '复扫 DEMO'
	});
	await recordHeartbeat(db, userBId, {
		deltaSeconds: 45,
		dateYmd: getTodayYmd(),
		activityType: 'screening',
		currentDeckId: deck.id,
		currentDetail: '初筛 DEMO'
	});

	const peers = await getPeersSummary(db, getTodayYmd());
	const peerA = peers.find((p) => p.userId === userAId)!;
	const peerB = peers.find((p) => p.userId === userBId)!;
	assert.equal(peerA.status, 'online');
	assert.equal(peerA.todaySeconds, 120);
	assert.equal(peerA.streakDays, 1);
	assert.equal(peerA.decks[0].round1Cursor, words.length);
	assert.equal(peerA.decks[0].masteredCount, 1);
	assert.equal(peerA.decks[0].unknownCount, 11);
	assert.equal(peerB.todaySeconds, 45);
	assert.equal(peerB.decks[0].unknownCount, 1);

	console.log('7. Verifying Obsidian single .md, .zip bundle, and local disk export...');
	const exportItems = afterSummary.progress
		.filter((p) => p.status === 'unknown')
		.map((p) => ({
			word: words.find((w) => w.id === p.wordId)!,
			progress: p,
			unitLabel: 'Unit 1'
		}));

	const singleMd = buildSingleObsidianMarkdown({
		deck,
		items: exportItems,
		scope: 'unknown',
		groupBy: 'unit',
		includeNotes: true
	});
	assert.ok(singleMd.includes('- [ ] **'));
	assert.ok(singleMd.includes('[!example]'));

	const perWordFiles = buildOneNotePerWordFiles({
		deck,
		items: exportItems,
		scope: 'unknown',
		groupBy: 'unit',
		includeNotes: true
	});
	const zipBytes = buildObsidianZip(perWordFiles);
	const unpacked = unzipSync(zipBytes);
	assert.ok('00-DEMO生词总览.md' in unpacked);
	assert.ok('DEMO生词库.base' in unpacked);
	const firstWordPath = Object.keys(unpacked).find((k) => k.startsWith('words/'));
	assert.ok(firstWordPath);
	assert.ok(strFromU8(unpacked[firstWordPath]).includes('known_streak:'));

	const localWriteRes = await writeLocalObsidianExport(perWordFiles, 'DEMO-obsidian-notes');
	assert.ok(existsSync(resolve(localWriteRes.exportDir, 'DEMO生词库.base')));

	console.log('8. Verifying per-pass shuffle determinism, distinctness & round reset...');
	const seeded1A = seededShuffle(words, 123456).map((w) => w.id);
	const seeded1B = seededShuffle(words, 123456).map((w) => w.id);
	const seeded2 = seededShuffle(words, 987654).map((w) => w.id);
	const originalIds = words.map((w) => w.id);
	assert.deepEqual(seeded1A, seeded1B, 'Same seed must produce deterministic resume order');
	assert.notDeepEqual(seeded1A, originalIds, 'Seeded shuffle must alter original order');
	assert.notDeepEqual(seeded1A, seeded2, 'Different seeds must produce different word orders');
	assert.deepEqual([...seeded1A].sort(), [...originalIds].sort(), 'Shuffle must preserve exact word set');
	assert.deepEqual(
		randomShuffle(words).map((w) => w.id).sort(),
		[...originalIds].sort(),
		'randomShuffle must preserve exact word set'
	);

	const initSeed = await ensureScreenSeed(db, userAId, deck.id);
	assert.ok(initSeed.screenSeed > 0, 'Initial round must have non-zero random seed');

	const newRoundRes = await applyProgressAction(db, userAId, {
		action: 'start_new_screen_round',
		deckId: deck.id
	});
	assert.equal(newRoundRes.ok, true);
	assert.equal(newRoundRes.data?.screenRound, initSeed.screenRound + 1);
	assert.notEqual(newRoundRes.data?.screenSeed, initSeed.screenSeed);
	assert.equal(newRoundRes.data?.round1Cursor, 0);

	const postRoundSummary = await getDeckUserData(db, userAId, deck.id);
	assert.equal(postRoundSummary.state.screenRound, initSeed.screenRound + 1);
	assert.equal(postRoundSummary.state.round1Cursor, 0);
	assert.equal(postRoundSummary.totalFlagged, 12, 'Starting a new screen pass must preserve flagged words');

	console.log('ALL E2E ASSERTIONS PASSED!');
} finally {
	rmSync(tempRoot, { recursive: true, force: true });
}
