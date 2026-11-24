import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { loginWithCredentials, sanitizeNextUrl } from '$lib/server/auth-actions';
import { getAppSettings } from '$lib/server/auth';

export const load: PageServerLoad = async ({ locals, url }) => {
	const next = sanitizeNextUrl(url.searchParams.get('next'));
	if (locals.user) {
		throw redirect(303, next);
	}
	const settings = await getAppSettings(locals.db);
	return {
		next,
		registrationMode: settings.registrationMode
	};
};

export const actions: Actions = {
	default: async ({ request, locals, cookies, url }) => {
		const data = await request.formData();
		const identifier = String(data.get('identifier') || '');
		const password = String(data.get('password') || '');
		const next = sanitizeNextUrl(String(data.get('next') || '/'));

		const result = await loginWithCredentials(locals.db, cookies, url, identifier, password);
		if (!result.ok) {
			return fail(result.status, {
				error: result.error,
				identifier
			});
		}

		throw redirect(303, next);
	}
};
