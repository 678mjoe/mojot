import { and, eq } from 'drizzle-orm';
import type { PageServerLoad } from './$types';
import { listDecks } from '$lib/server/decks';
import { getDeckUserData } from '$lib/server/progress';
import { getPeersSummary } from '$lib/server/presence';
import { dailyStudyStats } from '$lib/server/db/schema';
import { getTodayYmd } from '$lib/server/presence';

export const load: PageServerLoad = async ({ locals }) => {
	const userId = locals.user!.id;
	const [deckList, peers, todayRow] = await Promise.all([
		listDecks(locals.db),
		getPeersSummary(locals.db),
		locals.db
			.select()
			.from(dailyStudyStats)
			.where(and(eq(dailyStudyStats.userId, userId), eq(dailyStudyStats.dateYmd, getTodayYmd())))
			.get()
	]);

	const deckCards = await Promise.all(
		deckList.map(async (deck) => {
			const summary = await getDeckUserData(locals.db, userId, deck.id);
			return {
				deck,
				state: summary.state,
				totalFlagged: summary.totalFlagged,
				unknownCount: summary.unknownCount,
				masteredCount: summary.masteredCount,
				sweepReadyCount: summary.sweepReadyCount,
				sweepCooldownCount: summary.sweepCooldownCount,
				minSweepIntervalHours: summary.minSweepIntervalHours
			};
		})
	);

	return {
		deckCards,
		peersPreview: peers.slice(0, 6),
		totalPeers: peers.length,
		myStreakDays: peers.find((p) => p.userId === userId)?.streakDays ?? 0,
		onlinePeersCount: peers.filter((p) => p.status === 'online').length,
		todayStats: todayRow ?? {
			activeSeconds: 0,
			screenedDelta: 0,
			markedUnknownDelta: 0,
			masteredDelta: 0
		}
	};
};
