import { and, asc, eq, sql } from 'drizzle-orm';
import type { DbInstance } from './db';
import { dailyStudyStats, decks, userDeckState, userWordProgress } from './db/schema';
import { getAppSettings } from './auth';
import { getTodayYmd } from './presence';
import { generateRandomSeed } from '$lib/shuffle';
import type { DeckStateDto, WordEntry, WordProgressRecord } from '$lib/types';

export interface DeckUserSummary {
	state: DeckStateDto;
	progress: WordProgressRecord[];
	minSweepIntervalHours: number;
	minSweepIntervalMs: number;
	totalFlagged: number;
	unknownCount: number;
	masteredCount: number;
	sweepReadyCount: number;
	sweepCooldownCount: number;
}

export async function getDeckUserData(
	db: DbInstance,
	userId: string,
	deckId: string,
	defaultUnitSize = 25
): Promise<DeckUserSummary> {
	const [stateRow, progressRows, settings] = await Promise.all([
		db
			.select()
			.from(userDeckState)
			.where(and(eq(userDeckState.userId, userId), eq(userDeckState.deckId, deckId)))
			.get(),
		db
			.select()
			.from(userWordProgress)
			.where(and(eq(userWordProgress.userId, userId), eq(userWordProgress.deckId, deckId)))
			.orderBy(asc(userWordProgress.unitSeq), asc(userWordProgress.markedAt))
			.all(),
		getAppSettings(db)
	]);

	const now = Date.now();
	const minSweepIntervalMs = Math.round(settings.minSweepIntervalHours * 3600_000);
	const round1Completed = Boolean(stateRow?.round1CompletedAt);

	let unknownCount = 0;
	let masteredCount = 0;
	let sweepReadyCount = 0;
	let sweepCooldownCount = 0;

	const progress: WordProgressRecord[] = progressRows.map((r) => {
		if (r.status === 'unknown') {
			unknownCount++;
			if (round1Completed) {
				if (now - r.lastSweepAt >= minSweepIntervalMs) {
					sweepReadyCount++;
				} else {
					sweepCooldownCount++;
				}
			}
		} else {
			masteredCount++;
		}
		return {
			wordId: r.wordId,
			status: r.status,
			knownStreak: r.knownStreak,
			lastSweepAt: r.lastSweepAt,
			unitSeq: r.unitSeq,
			note: r.note,
			wrongCount: r.wrongCount,
			reviewCount: r.reviewCount,
			markedAt: r.markedAt,
			masteredAt: r.masteredAt,
			updatedAt: r.updatedAt
		};
	});

	const state: DeckStateDto = stateRow
		? {
				deckId: stateRow.deckId,
				round1Cursor: stateRow.round1Cursor,
				round1CompletedAt: stateRow.round1CompletedAt,
				screenRound: stateRow.screenRound,
				screenSeed: stateRow.screenSeed,
				unitSize: stateRow.unitSize,
				rebalancedAt: stateRow.rebalancedAt,
				updatedAt: stateRow.updatedAt
			}
		: {
				deckId,
				round1Cursor: 0,
				round1CompletedAt: null,
				screenRound: 1,
				screenSeed: 0,
				unitSize: defaultUnitSize,
				rebalancedAt: null,
				updatedAt: 0
			};

	return {
		state,
		progress,
		minSweepIntervalHours: settings.minSweepIntervalHours,
		minSweepIntervalMs,
		totalFlagged: progress.length,
		unknownCount,
		masteredCount,
		sweepReadyCount,
		sweepCooldownCount
	};
}

export async function ensureScreenSeed(
	db: DbInstance,
	userId: string,
	deckId: string,
	defaultUnitSize = 25
): Promise<{ screenRound: number; screenSeed: number }> {
	const stateRow = await db
		.select()
		.from(userDeckState)
		.where(and(eq(userDeckState.userId, userId), eq(userDeckState.deckId, deckId)))
		.get();

	if (stateRow && stateRow.screenSeed > 0) {
		return { screenRound: stateRow.screenRound, screenSeed: stateRow.screenSeed };
	}

	const seed = generateRandomSeed();
	const screenRound = stateRow?.screenRound ?? 1;
	const now = Date.now();

	await db
		.insert(userDeckState)
		.values({
			userId,
			deckId,
			round1Cursor: stateRow?.round1Cursor ?? 0,
			round1CompletedAt: stateRow?.round1CompletedAt ?? null,
			screenRound,
			screenSeed: seed,
			unitSize: stateRow?.unitSize ?? defaultUnitSize,
			rebalancedAt: stateRow?.rebalancedAt ?? null,
			updatedAt: now
		})
		.onConflictDoUpdate({
			target: [userDeckState.userId, userDeckState.deckId],
			set: {
				screenRound,
				screenSeed: seed,
				updatedAt: now
			}
		})
		.run();

	return { screenRound, screenSeed: seed };
}

export interface PersonalUnitItem {
	word: WordEntry;
	progress: WordProgressRecord;
}

export interface PersonalUnit {
	unitIndex: number; // 1-based
	items: PersonalUnitItem[];
	unknownCount: number;
	masteredCount: number;
	streak0Count: number;
	streak1Count: number;
	streak2Count: number;
}

export function buildPersonalUnits(
	words: WordEntry[],
	progress: WordProgressRecord[],
	unitSize: number
): PersonalUnit[] {
	const wordMap = new Map(words.map((w) => [w.id, w]));
	const activeItems = progress
		.filter((p) => p.unitSeq > 0)
		.sort((a, b) => a.unitSeq - b.unitSeq || a.markedAt - b.markedAt)
		.map((p) => {
			const word = wordMap.get(p.wordId);
			return word ? { word, progress: p } : null;
		})
		.filter((item): item is PersonalUnitItem => item !== null);

	const size = Math.max(10, Math.min(60, unitSize || 25));
	const units: PersonalUnit[] = [];

	for (let i = 0; i < activeItems.length; i += size) {
		const slice = activeItems.slice(i, i + size);
		let unknownCount = 0;
		let masteredCount = 0;
		let streak0Count = 0;
		let streak1Count = 0;
		let streak2Count = 0;

		for (const item of slice) {
			if (item.progress.status === 'mastered') {
				masteredCount++;
			} else {
				unknownCount++;
				if (item.progress.knownStreak === 0) streak0Count++;
				else if (item.progress.knownStreak === 1) streak1Count++;
				else if (item.progress.knownStreak >= 2) streak2Count++;
			}
		}

		units.push({
			unitIndex: units.length + 1,
			items: slice,
			unknownCount,
			masteredCount,
			streak0Count,
			streak1Count,
			streak2Count
		});
	}

	return units;
}

async function bumpDailyStat(
	db: DbInstance,
	userId: string,
	dateYmd: string,
	deltas: {
		screenedDelta?: number;
		markedUnknownDelta?: number;
		masteredDelta?: number;
	}
): Promise<void> {
	const s = Math.max(0, deltas.screenedDelta ?? 0);
	const u = Math.max(0, deltas.markedUnknownDelta ?? 0);
	const m = Math.max(0, deltas.masteredDelta ?? 0);
	if (s === 0 && u === 0 && m === 0) return;

	await db
		.insert(dailyStudyStats)
		.values({
			userId,
			dateYmd,
			activeSeconds: 0,
			screenedDelta: s,
			markedUnknownDelta: u,
			masteredDelta: m
		})
		.onConflictDoUpdate({
			target: [dailyStudyStats.userId, dailyStudyStats.dateYmd],
			set: {
				screenedDelta: sql`${dailyStudyStats.screenedDelta} + ${s}`,
				markedUnknownDelta: sql`${dailyStudyStats.markedUnknownDelta} + ${u}`,
				masteredDelta: sql`${dailyStudyStats.masteredDelta} + ${m}`
			}
		})
		.run();
}

export type ProgressActionInput =
	| { action: 'flag_unknown'; deckId: string; wordId: string; dateYmd?: string }
	| { action: 'unflag_round1'; deckId: string; wordId: string }
	| { action: 'sweep_pass'; deckId: string; wordId: string; dateYmd?: string }
	| { action: 'sweep_fail'; deckId: string; wordId: string }
	| { action: 'update_note'; deckId: string; wordId: string; note: string }
	| { action: 'advance_round1'; deckId: string; cursor: number; dateYmd?: string }
	| { action: 'start_new_screen_round'; deckId: string }
	| { action: 'update_unit_size'; deckId: string; unitSize: number }
	| { action: 'rebalance_units'; deckId: string };

export interface ProgressActionResult {
	ok: boolean;
	status: number;
	error?: string;
	remainingMs?: number;
	nextAvailableAt?: number;
	data?: Record<string, unknown>;
}

async function getNextUnitSeq(db: DbInstance, userId: string, deckId: string): Promise<number> {
	const row = await db
		.select({ maxSeq: sql<number>`coalesce(max(${userWordProgress.unitSeq}), 0)` })
		.from(userWordProgress)
		.where(and(eq(userWordProgress.userId, userId), eq(userWordProgress.deckId, deckId)))
		.get();
	return Number(row?.maxSeq ?? 0) + 1;
}

export async function applyProgressAction(
	db: DbInstance,
	userId: string,
	input: ProgressActionInput
): Promise<ProgressActionResult> {
	const deck = await db.select().from(decks).where(eq(decks.id, input.deckId)).get();
	if (!deck) {
		return { ok: false, status: 404, error: '词库不存在。' };
	}

	const now = Date.now();
	const todayYmd = getTodayYmd('dateYmd' in input ? input.dateYmd : undefined);

	switch (input.action) {
		case 'flag_unknown': {
			const wordId = input.wordId.trim();
			if (!wordId) return { ok: false, status: 400, error: '缺少 wordId。' };

			const existing = await db
				.select()
				.from(userWordProgress)
				.where(
					and(
						eq(userWordProgress.userId, userId),
						eq(userWordProgress.deckId, deck.id),
						eq(userWordProgress.wordId, wordId)
					)
				)
				.get();

			if (existing) {
				const unitSeq = existing.unitSeq > 0 ? existing.unitSeq : await getNextUnitSeq(db, userId, deck.id);
				await db
					.update(userWordProgress)
					.set({
						status: 'unknown',
						knownStreak: 0,
						lastSweepAt: now,
						unitSeq,
						wrongCount: existing.wrongCount + 1,
						masteredAt: null,
						updatedAt: now
					})
					.where(
						and(
							eq(userWordProgress.userId, userId),
							eq(userWordProgress.deckId, deck.id),
							eq(userWordProgress.wordId, wordId)
						)
					)
					.run();
			} else {
				const unitSeq = await getNextUnitSeq(db, userId, deck.id);
				await db
					.insert(userWordProgress)
					.values({
						userId,
						deckId: deck.id,
						wordId,
						status: 'unknown',
						knownStreak: 0,
						lastSweepAt: now,
						unitSeq,
						note: '',
						wrongCount: 1,
						reviewCount: 0,
						markedAt: now,
						masteredAt: null,
						updatedAt: now
					})
					.run();
			}

			await bumpDailyStat(db, userId, todayYmd, { markedUnknownDelta: 1 });
			return {
				ok: true,
				status: 200,
				data: { wordId, status: 'unknown', knownStreak: 0, lastSweepAt: now }
			};
		}

		case 'unflag_round1': {
			const wordId = input.wordId.trim();
			const existing = await db
				.select()
				.from(userWordProgress)
				.where(
					and(
						eq(userWordProgress.userId, userId),
						eq(userWordProgress.deckId, deck.id),
						eq(userWordProgress.wordId, wordId)
					)
				)
				.get();

			if (!existing) {
				return { ok: true, status: 200, data: { removed: true } };
			}

			const withinGraceWindow = now - existing.markedAt < 5 * 60_000;
			if (
				existing.status !== 'unknown' ||
				existing.knownStreak !== 0 ||
				existing.reviewCount > 0 ||
				existing.wrongCount > 1 ||
				!withinGraceWindow
			) {
				return {
					ok: false,
					status: 400,
					error: '该词已进入生词记忆流程，不可直接取消标红，请通过「生词复扫」连续 3 次认识来掌握。'
				};
			}

			await db
				.delete(userWordProgress)
				.where(
					and(
						eq(userWordProgress.userId, userId),
						eq(userWordProgress.deckId, deck.id),
						eq(userWordProgress.wordId, wordId)
					)
				)
				.run();

			return { ok: true, status: 200, data: { removed: true } };
		}

		case 'sweep_pass': {
			const wordId = input.wordId.trim();
			const stateRow = await db
				.select({ round1CompletedAt: userDeckState.round1CompletedAt })
				.from(userDeckState)
				.where(and(eq(userDeckState.userId, userId), eq(userDeckState.deckId, deck.id)))
				.get();

			if (!stateRow?.round1CompletedAt) {
				return {
					ok: false,
					status: 409,
					error: 'round1_incomplete'
				};
			}

			const existing = await db
				.select()
				.from(userWordProgress)
				.where(
					and(
						eq(userWordProgress.userId, userId),
						eq(userWordProgress.deckId, deck.id),
						eq(userWordProgress.wordId, wordId)
					)
				)
				.get();

			if (!existing || existing.status !== 'unknown') {
				return { ok: false, status: 404, error: '该词不在未掌握生词队列中。' };
			}

			const settings = await getAppSettings(db);
			const minIntervalMs = Math.round(settings.minSweepIntervalHours * 3600_000);
			const elapsed = now - existing.lastSweepAt;

			if (elapsed < minIntervalMs) {
				return {
					ok: false,
					status: 409,
					error: 'cooldown',
					remainingMs: minIntervalMs - elapsed,
					nextAvailableAt: existing.lastSweepAt + minIntervalMs
				};
			}

			const nextStreak = existing.knownStreak + 1;
			const isNowMastered = nextStreak >= 3;

			await db
				.update(userWordProgress)
				.set({
					knownStreak: nextStreak,
					reviewCount: existing.reviewCount + 1,
					lastSweepAt: now,
					status: isNowMastered ? 'mastered' : 'unknown',
					masteredAt: isNowMastered ? now : null,
					updatedAt: now
				})
				.where(
					and(
						eq(userWordProgress.userId, userId),
						eq(userWordProgress.deckId, deck.id),
						eq(userWordProgress.wordId, wordId)
					)
				)
				.run();

			if (isNowMastered) {
				await bumpDailyStat(db, userId, todayYmd, { masteredDelta: 1 });
			}

			return {
				ok: true,
				status: 200,
				data: {
					wordId,
					status: isNowMastered ? 'mastered' : 'unknown',
					knownStreak: nextStreak,
					lastSweepAt: now,
					masteredNow: isNowMastered
				}
			};
		}

		case 'sweep_fail': {
			const wordId = input.wordId.trim();
			const existing = await db
				.select()
				.from(userWordProgress)
				.where(
					and(
						eq(userWordProgress.userId, userId),
						eq(userWordProgress.deckId, deck.id),
						eq(userWordProgress.wordId, wordId)
					)
				)
				.get();

			if (!existing) {
				return { ok: false, status: 404, error: '生词记录不存在。' };
			}

			const unitSeq = existing.unitSeq > 0 ? existing.unitSeq : await getNextUnitSeq(db, userId, deck.id);
			await db
				.update(userWordProgress)
				.set({
					status: 'unknown',
					knownStreak: 0,
					lastSweepAt: now,
					unitSeq,
					wrongCount: existing.wrongCount + 1,
					reviewCount: existing.reviewCount + 1,
					masteredAt: null,
					updatedAt: now
				})
				.where(
					and(
						eq(userWordProgress.userId, userId),
						eq(userWordProgress.deckId, deck.id),
						eq(userWordProgress.wordId, wordId)
					)
				)
				.run();

			return {
				ok: true,
				status: 200,
				data: { wordId, status: 'unknown', knownStreak: 0, lastSweepAt: now }
			};
		}

		case 'update_note': {
			const wordId = input.wordId.trim();
			const note = String(input.note || '').slice(0, 1000);
			const existing = await db
				.select({ wordId: userWordProgress.wordId })
				.from(userWordProgress)
				.where(
					and(
						eq(userWordProgress.userId, userId),
						eq(userWordProgress.deckId, deck.id),
						eq(userWordProgress.wordId, wordId)
					)
				)
				.get();

			if (!existing) {
				return { ok: false, status: 404, error: '请先将单词加入生词本再编辑助记笔记。' };
			}

			await db
				.update(userWordProgress)
				.set({ note, updatedAt: now })
				.where(
					and(
						eq(userWordProgress.userId, userId),
						eq(userWordProgress.deckId, deck.id),
						eq(userWordProgress.wordId, wordId)
					)
				)
				.run();

			return { ok: true, status: 200, data: { wordId, note } };
		}

		case 'advance_round1': {
			const requested = Math.max(0, Math.min(deck.wordCount, Math.round(input.cursor || 0)));
			const stateRow = await db
				.select()
				.from(userDeckState)
				.where(and(eq(userDeckState.userId, userId), eq(userDeckState.deckId, deck.id)))
				.get();

			const prevCursor = stateRow?.round1Cursor ?? 0;
			const nextCursor = Math.max(prevCursor, requested);
			const completedAt =
				stateRow?.round1CompletedAt ?? (nextCursor >= deck.wordCount ? now : null);

			await db
				.insert(userDeckState)
				.values({
					userId,
					deckId: deck.id,
					round1Cursor: nextCursor,
					round1CompletedAt: completedAt,
					screenRound: stateRow?.screenRound ?? 1,
					screenSeed:
						stateRow && stateRow.screenSeed > 0 ? stateRow.screenSeed : generateRandomSeed(),
					unitSize: stateRow?.unitSize ?? 25,
					rebalancedAt: stateRow?.rebalancedAt ?? null,
					updatedAt: now
				})
				.onConflictDoUpdate({
					target: [userDeckState.userId, userDeckState.deckId],
					set: {
						round1Cursor: nextCursor,
						round1CompletedAt: completedAt,
						updatedAt: now
					}
				})
				.run();

			const delta = Math.max(0, nextCursor - prevCursor);
			if (delta > 0) {
				await bumpDailyStat(db, userId, todayYmd, { screenedDelta: delta });
			}

			return {
				ok: true,
				status: 200,
				data: { round1Cursor: nextCursor, round1CompletedAt: completedAt }
			};
		}

		case 'start_new_screen_round': {
			const stateRow = await db
				.select()
				.from(userDeckState)
				.where(and(eq(userDeckState.userId, userId), eq(userDeckState.deckId, deck.id)))
				.get();

			const prevSeed = stateRow?.screenSeed ?? 0;
			const nextRound = (stateRow?.screenRound ?? 1) + 1;
			let newSeed = generateRandomSeed();
			if (newSeed === prevSeed) {
				newSeed = ((newSeed + 1) >>> 0) || 1;
			}

			await db
				.insert(userDeckState)
				.values({
					userId,
					deckId: deck.id,
					round1Cursor: 0,
					round1CompletedAt: stateRow?.round1CompletedAt ?? null,
					screenRound: nextRound,
					screenSeed: newSeed,
					unitSize: stateRow?.unitSize ?? 25,
					rebalancedAt: stateRow?.rebalancedAt ?? null,
					updatedAt: now
				})
				.onConflictDoUpdate({
					target: [userDeckState.userId, userDeckState.deckId],
					set: {
						round1Cursor: 0,
						screenRound: nextRound,
						screenSeed: newSeed,
						updatedAt: now
					}
				})
				.run();

			return {
				ok: true,
				status: 200,
				data: { screenRound: nextRound, screenSeed: newSeed, round1Cursor: 0 }
			};
		}

		case 'update_unit_size': {
			const cleanSize = Math.max(10, Math.min(60, Math.round(input.unitSize || 25)));
			const stateRow = await db
				.select()
				.from(userDeckState)
				.where(and(eq(userDeckState.userId, userId), eq(userDeckState.deckId, deck.id)))
				.get();

			await db
				.insert(userDeckState)
				.values({
					userId,
					deckId: deck.id,
					round1Cursor: stateRow?.round1Cursor ?? 0,
					round1CompletedAt: stateRow?.round1CompletedAt ?? null,
					screenRound: stateRow?.screenRound ?? 1,
					screenSeed:
						stateRow && stateRow.screenSeed > 0 ? stateRow.screenSeed : generateRandomSeed(),
					unitSize: cleanSize,
					rebalancedAt: stateRow?.rebalancedAt ?? null,
					updatedAt: now
				})
				.onConflictDoUpdate({
					target: [userDeckState.userId, userDeckState.deckId],
					set: {
						unitSize: cleanSize,
						updatedAt: now
					}
				})
				.run();

			return { ok: true, status: 200, data: { unitSize: cleanSize } };
		}

		case 'rebalance_units': {
			await db
				.update(userWordProgress)
				.set({ unitSeq: 0, updatedAt: now })
				.where(
					and(
						eq(userWordProgress.userId, userId),
						eq(userWordProgress.deckId, deck.id),
						eq(userWordProgress.status, 'mastered')
					)
				)
				.run();

			const unknowns = await db
				.select({
					wordId: userWordProgress.wordId
				})
				.from(userWordProgress)
				.where(
					and(
						eq(userWordProgress.userId, userId),
						eq(userWordProgress.deckId, deck.id),
						eq(userWordProgress.status, 'unknown')
					)
				)
				.orderBy(asc(userWordProgress.unitSeq), asc(userWordProgress.markedAt))
				.all();

			for (let i = 0; i < unknowns.length; i++) {
				await db
					.update(userWordProgress)
					.set({ unitSeq: i + 1, updatedAt: now })
					.where(
						and(
							eq(userWordProgress.userId, userId),
							eq(userWordProgress.deckId, deck.id),
							eq(userWordProgress.wordId, unknowns[i].wordId)
						)
					)
					.run();
			}

			const stateRow = await db
				.select()
				.from(userDeckState)
				.where(and(eq(userDeckState.userId, userId), eq(userDeckState.deckId, deck.id)))
				.get();

			await db
				.insert(userDeckState)
				.values({
					userId,
					deckId: deck.id,
					round1Cursor: stateRow?.round1Cursor ?? 0,
					round1CompletedAt: stateRow?.round1CompletedAt ?? null,
					screenRound: stateRow?.screenRound ?? 1,
					screenSeed:
						stateRow && stateRow.screenSeed > 0 ? stateRow.screenSeed : generateRandomSeed(),
					unitSize: stateRow?.unitSize ?? 25,
					rebalancedAt: now,
					updatedAt: now
				})
				.onConflictDoUpdate({
					target: [userDeckState.userId, userDeckState.deckId],
					set: {
						rebalancedAt: now,
						updatedAt: now
					}
				})
				.run();

			return { ok: true, status: 200, data: { activeCount: unknowns.length, rebalancedAt: now } };
		}

		default:
			return { ok: false, status: 400, error: 'Unsupported progress action.' };
	}
}
