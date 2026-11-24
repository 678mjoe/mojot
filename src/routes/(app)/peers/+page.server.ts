import type { PageServerLoad } from './$types';
import { getPeersSummary } from '$lib/server/presence';

export const load: PageServerLoad = async ({ locals }) => {
	const peers = await getPeersSummary(locals.db);
	return {
		peers,
		serverTime: Date.now()
	};
};
