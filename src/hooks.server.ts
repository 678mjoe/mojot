import { json, redirect, type Handle } from '@sveltejs/kit';
import { getDb } from '$lib/server/db';
import {
	clearSessionCookie,
	SESSION_COOKIE_NAME,
	validateSessionToken
} from '$lib/server/auth';

const PUBLIC_PATHS = new Set([
	'/login',
	'/register',
	'/api/auth/login',
	'/api/auth/register',
	'/api/auth/logout',
	'/favicon.ico',
	'/favicon.svg',
	'/apple-touch-icon.png',
	'/manifest.webmanifest',
	'/sw.js'
]);

function isPublicRoute(pathname: string): boolean {
	if (PUBLIC_PATHS.has(pathname)) return true;
	if (pathname.startsWith('/_app/')) return true;
	if (pathname.startsWith('/icons/')) return true;
	return false;
}

export const handle: Handle = async ({ event, resolve }) => {
	const db = getDb(event.platform);
	event.locals.db = db;
	event.locals.user = null;
	event.locals.sessionTokenHash = null;

	const token = event.cookies.get(SESSION_COOKIE_NAME);
	if (token) {
		const validated = await validateSessionToken(db, token, event.cookies, event.url);
		if (validated) {
			event.locals.user = validated.user;
			event.locals.sessionTokenHash = validated.tokenHash;
		} else {
			clearSessionCookie(event.cookies, event.url);
		}
	}

	const { pathname } = event.url;

	if (!isPublicRoute(pathname)) {
		if (!event.locals.user) {
			if (pathname.startsWith('/api/')) {
				return json({ error: 'Unauthorized' }, { status: 401 });
			}
			const next = pathname !== '/' ? `?next=${encodeURIComponent(pathname + event.url.search)}` : '';
			throw redirect(303, `/login${next}`);
		}

		if (pathname.startsWith('/admin') || pathname.startsWith('/api/admin')) {
			if (event.locals.user.role !== 'admin') {
				if (pathname.startsWith('/api/')) {
					return json({ error: 'Forbidden' }, { status: 403 });
				}
				throw redirect(303, '/');
			}
		}
	}

	return resolve(event);
};
