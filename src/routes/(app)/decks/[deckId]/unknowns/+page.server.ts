import type { PageServerLoad } from './$types';
import { buildPersonalUnits, getDeckUserData } from '$lib/server/progress';

export const load: PageServerLoad = async ({ locals, parent, depends }) => {
	depends('vocab:deck-progress');
	const { deck, words, user } = await parent();
	const summary = await getDeckUserData(locals.db, locals.user!.id, deck.id, user.unitSizePref);
	const round1Completed = Boolean(summary.state.round1CompletedAt);
	const units = round1Completed
		? buildPersonalUnits(words, summary.progress, summary.state.unitSize)
		: [];

	const unitByWordId: Record<string, string> = {};
	for (const u of units) {
		for (const item of u.items) {
			unitByWordId[item.word.id] = `Unit ${u.unitIndex}`;
		}
	}

	return {
		round1Completed,
		progressList: summary.progress,
		unitByWordId,
		minSweepIntervalMs: summary.minSweepIntervalMs,
		serverNow: Date.now()
	};
};
