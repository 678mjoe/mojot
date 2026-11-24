import { redirect } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { clearSessionCookie, invalidateSessionByTokenHash } from '$lib/server/auth';

export const POST: RequestHandler = async ({ locals, cookies, url }) => {
	if (locals.sessionTokenHash) {
		await invalidateSessionByTokenHash(locals.db, locals.sessionTokenHash);
	}
	clearSessionCookie(cookies, url);
	throw redirect(303, '/login');
};
