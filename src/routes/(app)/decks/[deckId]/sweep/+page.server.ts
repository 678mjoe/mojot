import type { PageServerLoad } from './$types';
import { getDeckUserData } from '$lib/server/progress';

export const load: PageServerLoad = async ({ locals, parent, depends }) => {
	depends('vocab:deck-progress');
	const { deck } = await parent();
	const summary = await getDeckUserData(locals.db, locals.user!.id, deck.id);

	return {
		deckState: summary.state,
		unknownCount: summary.unknownCount,
		progressList: summary.progress,
		minSweepIntervalHours: summary.minSweepIntervalHours,
		minSweepIntervalMs: summary.minSweepIntervalMs,
		serverNow: Date.now()
	};
};
