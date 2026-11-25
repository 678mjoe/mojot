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

	return {
		round1Completed,
		deckState: summary.state,
		unknownCount: summary.unknownCount,
		masteredCount: summary.masteredCount,
		sweepReadyCount: summary.sweepReadyCount,
		units: units.map((u) => ({
			unitIndex: u.unitIndex,
			totalCount: u.items.length,
			unknownCount: u.unknownCount,
			masteredCount: u.masteredCount,
			streak0Count: u.streak0Count,
			streak1Count: u.streak1Count,
			streak2Count: u.streak2Count,
			previewWords: u.items.slice(0, 5).map((x) => x.word.word)
		}))
	};
};
