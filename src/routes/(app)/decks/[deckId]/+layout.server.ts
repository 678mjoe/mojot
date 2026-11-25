import { error } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import type { LayoutServerLoad } from './$types';
import { getDeckMeta, getDeckWords } from '$lib/server/decks';
import { userDeckState } from '$lib/server/db/schema';

export const load: LayoutServerLoad = async ({ params, locals, depends }) => {
	depends('vocab:deck-words');
	depends('vocab:deck-progress');
	const deck = await getDeckMeta(locals.db, params.deckId);
	if (!deck) {
		throw error(404, '词库不存在或已被移除。');
	}
	const [{ words }, stateRow] = await Promise.all([
		getDeckWords(locals.db, deck.id),
		locals.db
			.select({ round1CompletedAt: userDeckState.round1CompletedAt })
			.from(userDeckState)
			.where(and(eq(userDeckState.userId, locals.user!.id), eq(userDeckState.deckId, deck.id)))
			.get()
	]);
	return {
		deck,
		words,
		round1Completed: Boolean(stateRow?.round1CompletedAt)
	};
};
