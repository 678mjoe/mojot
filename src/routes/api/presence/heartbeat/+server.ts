import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { recordHeartbeat } from '$lib/server/presence';

export const POST: RequestHandler = async ({ request, locals }) => {
	if (!locals.user) {
		return json({ error: 'Unauthorized' }, { status: 401 });
	}
	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	await recordHeartbeat(locals.db, locals.user.id, {
		deltaSeconds: typeof body?.deltaSeconds === 'number' ? body.deltaSeconds : 0,
		dateYmd: typeof body?.dateYmd === 'string' ? body.dateYmd : undefined,
		activityType: typeof body?.activityType === 'string' ? body.activityType : 'idle',
		currentDeckId: typeof body?.currentDeckId === 'string' ? body.currentDeckId : null,
		currentDetail: typeof body?.currentDetail === 'string' ? body.currentDetail : ''
	});
	return json({ ok: true });
};
