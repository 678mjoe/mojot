import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { getAppSettings } from '$lib/server/auth';
import { registerUserAccount } from '$lib/server/auth-actions';

export const load: PageServerLoad = async ({ locals, url }) => {
	if (locals.user) {
		throw redirect(303, '/');
	}
	const settings = await getAppSettings(locals.db);
	return {
		registrationMode: settings.registrationMode,
		prefillCode: url.searchParams.get('code') || ''
	};
};

export const actions: Actions = {
	default: async ({ request, locals, cookies, url }) => {
		const data = await request.formData();
		const username = String(data.get('username') || '');
		const displayName = String(data.get('displayName') || '');
		const email = String(data.get('email') || '');
		const password = String(data.get('password') || '');
		const inviteCode = String(data.get('inviteCode') || '');

		const result = await registerUserAccount(locals.db, cookies, url, {
			username,
			displayName,
			email,
			password,
			inviteCode
		});

		if (!result.ok) {
			return fail(result.status, {
				error: result.error,
				username,
				displayName,
				email,
				inviteCode
			});
		}

		throw redirect(303, '/?welcome=1');
	}
};
