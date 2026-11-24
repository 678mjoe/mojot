import type { PageServerLoad } from './$types';
import { ensureScreenSeed, getDeckUserData } from '$lib/server/progress';

export const load: PageServerLoad = async ({ locals, parent, depends }) => {
	depends('vocab:deck-progress');
	const { deck, user } = await parent();
	const [summary, seedInfo] = await Promise.all([
		getDeckUserData(locals.db, locals.user!.id, deck.id, user.unitSizePref),
		ensureScreenSeed(locals.db, locals.user!.id, deck.id, user.unitSizePref)
	]);

	return {
		deckState: {
			...summary.state,
			screenRound: seedInfo.screenRound,
			screenSeed: seedInfo.screenSeed
		},
		progressList: summary.progress
	};
};
