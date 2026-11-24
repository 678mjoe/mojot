import { error } from '@sveltejs/kit';
import type { LayoutServerLoad } from './$types';
import { getDeckMeta, getDeckWords } from '$lib/server/decks';

export const load: LayoutServerLoad = async ({ params, locals, depends }) => {
	depends('vocab:deck-words');
	const deck = await getDeckMeta(locals.db, params.deckId);
	if (!deck) {
		throw error(404, '词库不存在或已被移除。');
	}
	const { words } = await getDeckWords(locals.db, deck.id);
	return {
		deck,
		words
	};
};
