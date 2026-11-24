import { fail } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { users } from '$lib/server/db/schema';
import { hashPassword, verifyPassword } from '$lib/server/auth';

export const load: PageServerLoad = async ({ locals }) => {
	const userRow = await locals.db
		.select({
			id: users.id,
			username: users.username,
			displayName: users.displayName,
			avatarColor: users.avatarColor,
			email: users.email,
			unitSizePref: users.unitSizePref,
			speechAccent: users.speechAccent,
			role: users.role
		})
		.from(users)
		.where(eq(users.id, locals.user!.id))
		.get();

	return {
		profile: userRow!
	};
};

export const actions: Actions = {
	updateProfile: async ({ request, locals }) => {
		const data = await request.formData();
		const displayName = String(data.get('displayName') || '').trim();
		const avatarColor = String(data.get('avatarColor') || '#5B8C99').trim();
		const unitSizePref = Number(data.get('unitSizePref') || 25);
		const speechAccent = String(data.get('speechAccent') || 'en-US') === 'en-GB' ? 'en-GB' : 'en-US';

		if (!displayName || displayName.length > 32) {
			return fail(400, { profileError: '昵称需在 1–32 个字符之间。' });
		}
		if (!/^#[0-9a-fA-F]{6}$/.test(avatarColor)) {
			return fail(400, { profileError: '头像颜色格式无效。' });
		}
		const cleanUnitSize = Math.max(10, Math.min(60, Math.round(unitSizePref || 25)));

		await locals.db
			.update(users)
			.set({
				displayName,
				avatarColor,
				unitSizePref: cleanUnitSize,
				speechAccent
			})
			.where(eq(users.id, locals.user!.id))
			.run();

		return { profileSuccess: '个人资料与学习偏好已保存。' };
	},

	changePassword: async ({ request, locals }) => {
		const data = await request.formData();
		const currentPassword = String(data.get('currentPassword') || '');
		const newPassword = String(data.get('newPassword') || '');
		const confirmPassword = String(data.get('confirmPassword') || '');

		if (newPassword.length < 6 || newPassword.length > 128) {
			return fail(400, { passwordError: '新密码长度需在 6–128 个字符之间。' });
		}
		if (newPassword !== confirmPassword) {
			return fail(400, { passwordError: '两次输入的新密码不一致。' });
		}

		const userRow = await locals.db
			.select()
			.from(users)
			.where(eq(users.id, locals.user!.id))
			.get();
		if (!userRow) {
			return fail(404, { passwordError: '用户不存在。' });
		}

		const ok = await verifyPassword(currentPassword, userRow.passwordHash, userRow.passwordSalt);
		if (!ok) {
			return fail(401, { passwordError: '当前密码不正确。' });
		}

		const { hash, salt } = await hashPassword(newPassword);
		await locals.db
			.update(users)
			.set({ passwordHash: hash, passwordSalt: salt })
			.where(eq(users.id, userRow.id))
			.run();

		return { passwordSuccess: '密码已更新。' };
	}
};
