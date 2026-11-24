import { asc, desc, eq, sql } from 'drizzle-orm';
import type { DbInstance } from './db';
import {
	dailyStudyStats,
	decks,
	userDeckState,
	userPresence,
	userWordProgress,
	users
} from './db/schema';

export function getTodayYmd(inputYmd?: string): string {
	if (inputYmd && /^\d{4}-\d{2}-\d{2}$/.test(inputYmd)) {
		return inputYmd;
	}
	// Default UTC+8 calendar day
	const nowPlus8 = new Date(Date.now() + 8 * 3600_000);
	return nowPlus8.toISOString().slice(0, 10);
}

export async function recordHeartbeat(
	db: DbInstance,
	userId: string,
	input: {
		deltaSeconds: number;
		dateYmd?: string;
		activityType?: string;
		currentDeckId?: string | null;
		currentDetail?: string;
	}
): Promise<void> {
	const now = Date.now();
	const deltaSeconds = Math.max(0, Math.min(180, Math.round(input.deltaSeconds || 0)));
	const dateYmd = getTodayYmd(input.dateYmd);
	const activityType = (input.activityType || 'idle').slice(0, 32);
	const currentDeckId = input.currentDeckId ? String(input.currentDeckId).slice(0, 64) : null;
	const currentDetail = (input.currentDetail || '').slice(0, 80);

	await db
		.insert(userPresence)
		.values({
			userId,
			lastSeenAt: now,
			activityType,
			currentDeckId,
			currentDetail
		})
		.onConflictDoUpdate({
			target: userPresence.userId,
			set: {
				lastSeenAt: now,
				activityType,
				currentDeckId,
				currentDetail
			}
		})
		.run();

	if (deltaSeconds > 0) {
		await db
			.insert(dailyStudyStats)
			.values({
				userId,
				dateYmd,
				activeSeconds: deltaSeconds,
				screenedDelta: 0,
				markedUnknownDelta: 0,
				masteredDelta: 0
			})
			.onConflictDoUpdate({
				target: [dailyStudyStats.userId, dailyStudyStats.dateYmd],
				set: {
					activeSeconds: sql`${dailyStudyStats.activeSeconds} + ${deltaSeconds}`
				}
			})
			.run();
	}
}

export interface PeerDeckProgress {
	deckId: string;
	deckTitle: string;
	exam: string;
	wordCount: number;
	round1Cursor: number;
	unknownCount: number;
	masteredCount: number;
}

export interface PeerSummary {
	userId: string;
	username: string;
	displayName: string;
	avatarColor: string;
	role: 'admin' | 'user';
	status: 'online' | 'recent' | 'offline';
	lastSeenAt: number | null;
	activityType: string;
	currentDetail: string;
	todaySeconds: number;
	totalSeconds: number;
	streakDays: number;
	decks: PeerDeckProgress[];
}

function prevYmd(ymd: string): string {
	const [y, m, d] = ymd.split('-').map(Number);
	const dt = new Date(Date.UTC(y, m - 1, d) - 86_400_000);
	return dt.toISOString().slice(0, 10);
}

function computeStreak(activeDaysSet: Set<string>, todayYmd: string): number {
	let cursor = activeDaysSet.has(todayYmd) ? todayYmd : prevYmd(todayYmd);
	let streak = 0;
	while (activeDaysSet.has(cursor)) {
		streak++;
		cursor = prevYmd(cursor);
	}
	return streak;
}

export async function getPeersSummary(
	db: DbInstance,
	referenceTodayYmd?: string
): Promise<PeerSummary[]> {
	const todayYmd = getTodayYmd(referenceTodayYmd);
	const now = Date.now();

	const [userRows, presenceRows, deckRows, stateRows, progressAggRows, dailyRows] = await Promise.all([
		db
			.select({
				id: users.id,
				username: users.username,
				displayName: users.displayName,
				avatarColor: users.avatarColor,
				role: users.role
			})
			.from(users)
			.where(eq(users.isActive, true))
			.orderBy(asc(users.createdAt))
			.all(),
		db.select().from(userPresence).all(),
		db.select().from(decks).orderBy(asc(decks.id)).all(),
		db.select().from(userDeckState).all(),
		db
			.select({
				userId: userWordProgress.userId,
				deckId: userWordProgress.deckId,
				status: userWordProgress.status,
				cnt: sql<number>`count(*)`
			})
			.from(userWordProgress)
			.groupBy(userWordProgress.userId, userWordProgress.deckId, userWordProgress.status)
			.all(),
		db
			.select()
			.from(dailyStudyStats)
			.orderBy(desc(dailyStudyStats.dateYmd))
			.all()
	]);

	const presenceByUser = new Map(presenceRows.map((p) => [p.userId, p]));
	const stateMap = new Map(stateRows.map((s) => [`${s.userId}:${s.deckId}`, s]));

	const countsMap = new Map<string, { unknown: number; mastered: number }>();
	for (const row of progressAggRows) {
		const key = `${row.userId}:${row.deckId}`;
		const entry = countsMap.get(key) || { unknown: 0, mastered: 0 };
		if (row.status === 'unknown') entry.unknown = Number(row.cnt);
		if (row.status === 'mastered') entry.mastered = Number(row.cnt);
		countsMap.set(key, entry);
	}

	const statsByUser = new Map<
		string,
		{ todaySeconds: number; totalSeconds: number; activeDays: Set<string> }
	>();
	for (const row of dailyRows) {
		const st = statsByUser.get(row.userId) || {
			todaySeconds: 0,
			totalSeconds: 0,
			activeDays: new Set<string>()
		};
		st.totalSeconds += row.activeSeconds;
		if (row.dateYmd === todayYmd) {
			st.todaySeconds += row.activeSeconds;
		}
		if (row.activeSeconds >= 30 || row.screenedDelta > 0 || row.masteredDelta > 0) {
			st.activeDays.add(row.dateYmd);
		}
		statsByUser.set(row.userId, st);
	}

	const summaries: PeerSummary[] = userRows.map((u) => {
		const p = presenceByUser.get(u.id);
		const lastSeenAt = p?.lastSeenAt ?? null;
		const diff = lastSeenAt ? now - lastSeenAt : Infinity;
		const status: PeerSummary['status'] =
			diff <= 2 * 60_000 ? 'online' : diff <= 15 * 60_000 ? 'recent' : 'offline';

		const st = statsByUser.get(u.id);
		const userDecks: PeerDeckProgress[] = deckRows.map((d) => {
			const s = stateMap.get(`${u.id}:${d.id}`);
			const c = countsMap.get(`${u.id}:${d.id}`) || { unknown: 0, mastered: 0 };
			return {
				deckId: d.id,
				deckTitle: d.title,
				exam: d.exam,
				wordCount: d.wordCount,
				round1Cursor: s?.round1Cursor ?? 0,
				unknownCount: c.unknown,
				masteredCount: c.mastered
			};
		});

		return {
			userId: u.id,
			username: u.username,
			displayName: u.displayName,
			avatarColor: u.avatarColor,
			role: u.role,
			status,
			lastSeenAt,
			activityType: p?.activityType ?? 'idle',
			currentDetail: p?.currentDetail ?? '',
			todaySeconds: st?.todaySeconds ?? 0,
			totalSeconds: st?.totalSeconds ?? 0,
			streakDays: st ? computeStreak(st.activeDays, todayYmd) : 0,
			decks: userDecks
		};
	});

	// Online first, then recent, then by today study time descending
	const rank = { online: 0, recent: 1, offline: 2 };
	summaries.sort((a, b) => {
		if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
		if (b.todaySeconds !== a.todaySeconds) return b.todaySeconds - a.todaySeconds;
		return (b.lastSeenAt ?? 0) - (a.lastSeenAt ?? 0);
	});

	return summaries;
}
