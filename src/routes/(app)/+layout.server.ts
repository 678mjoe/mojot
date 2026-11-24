import { eq } from 'drizzle-orm';
import type { LayoutServerLoad } from './$types';
import { users } from '$lib/server/db/schema';
import { getAppSettings } from '$lib/server/auth';
import { isLocalExportEnabled } from '$local-export';

export const load: LayoutServerLoad = async ({ locals, platform }) => {
	const currentUser = locals.user!;
	const [prefs, settings] = await Promise.all([
		locals.db
			.select({
				unitSizePref: users.unitSizePref,
				speechAccent: users.speechAccent
			})
			.from(users)
			.where(eq(users.id, currentUser.id))
			.get(),
		getAppSettings(locals.db)
	]);

	return {
		user: {
			...currentUser,
			unitSizePref: prefs?.unitSizePref ?? 25,
			speechAccent: prefs?.speechAccent ?? 'en-US'
		},
		settings,
		localExportEnabled: isLocalExportEnabled(platform)
	};
};
