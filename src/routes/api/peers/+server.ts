import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getPeersSummary } from '$lib/server/presence';

export const GET: RequestHandler = async ({ locals, url }) => {
	if (!locals.user) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}
	const dateYmd = url.searchParams.get('dateYmd') || undefined;
	const peers = await getPeersSummary(locals.db, dateYmd);
	return json({ peers, serverTime: Date.now() });
};
