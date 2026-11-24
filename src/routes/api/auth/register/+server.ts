import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { registerUserAccount } from '$lib/server/auth-actions';

export const POST: RequestHandler = async ({ request, locals, cookies, url }) => {
	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	if (!body) {
		return json({ error: 'Invalid JSON payload' }, { status: 400 });
	}

	const result = await registerUserAccount(locals.db, cookies, url, {
		username: typeof body.username === 'string' ? body.username : '',
		displayName: typeof body.displayName === 'string' ? body.displayName : undefined,
		email: typeof body.email === 'string' ? body.email : undefined,
		password: typeof body.password === 'string' ? body.password : '',
		inviteCode: typeof body.inviteCode === 'string' ? body.inviteCode : undefined
	});

	if (!result.ok) {
		return json({ error: result.error }, { status: result.status });
	}
	return json({ user: result.user }, { status: 201 });
};
