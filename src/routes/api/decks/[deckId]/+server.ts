import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDeckEtag, getDeckMeta, getDeckWords } from '$lib/server/decks';

export const GET: RequestHandler = async ({ params, locals, request }) => {
	if (!locals.user) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}

	const deck = await getDeckMeta(locals.db, params.deckId);
	if (!deck) {
		return json({ error: 'Deck not found.' }, { status: 404 });
	}

	const etag = await getDeckEtag(locals.db, deck.id);
	const quotedEtag = `"${etag}"`;
	const ifNoneMatch = request.headers.get('if-none-match');

	if (ifNoneMatch === quotedEtag || ifNoneMatch === etag) {
		return new Response(null, {
			status: 304,
			headers: {
				ETag: quotedEtag,
				'Cache-Control': 'private, max-age=60, must-revalidate'
			}
		});
	}

	const { words } = await getDeckWords(locals.db, deck.id);
	return json(
		{ deck, words, etag },
		{
			headers: {
				ETag: quotedEtag,
				'Cache-Control': 'private, max-age=60, must-revalidate'
			}
		}
	);
};
