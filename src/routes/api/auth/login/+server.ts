import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { loginWithCredentials } from '$lib/server/auth-actions';

export const POST: RequestHandler = async ({ request, locals, cookies, url }) => {
	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	const identifier = typeof body?.identifier === 'string' ? body.identifier : '';
	const password = typeof body?.password === 'string' ? body.password : '';

	const result = await loginWithCredentials(locals.db, cookies, url, identifier, password);
	if (!result.ok) {
		return json({ error: result.error }, { status: result.status });
	}
	return json({ user: result.user });
};
