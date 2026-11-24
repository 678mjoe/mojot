import { fail } from '@sveltejs/kit';
import { desc, eq } from 'drizzle-orm';
import type { Actions, PageServerLoad } from './$types';
import { inviteCodes, users } from '$lib/server/db/schema';
import { getAppSettings, hashPassword, setAppSetting } from '$lib/server/auth';
import { listDecks, upsertDeckWithWords } from '$lib/server/decks';
import { validateDeckPayload } from '$lib/deck-validation';

function randomInviteCode(): string {
	const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
	const bytes = crypto.getRandomValues(new Uint8Array(8));
	let out = '';
	for (let i = 0; i < 8; i++) {
		out += chars[bytes[i] % chars.length];
	}
	return `${out.slice(0, 4)}-${out.slice(4)}`;
}

export const load: PageServerLoad = async ({ locals }) => {
	const [settings, codes, userList, deckList] = await Promise.all([
		getAppSettings(locals.db),
		locals.db.select().from(inviteCodes).orderBy(desc(inviteCodes.createdAt)).all(),
		locals.db
			.select({
				id: users.id,
				username: users.username,
				displayName: users.displayName,
				avatarColor: users.avatarColor,
				email: users.email,
				role: users.role,
				isActive: users.isActive,
				createdAt: users.createdAt,
				lastLoginAt: users.lastLoginAt
			})
			.from(users)
			.orderBy(desc(users.createdAt))
			.all(),
		listDecks(locals.db)
	]);

	return {
		settings,
		inviteCodes: codes,
		users: userList,
		decks: deckList
	};
};

export const actions: Actions = {
	updateSettings: async ({ request, locals }) => {
		const data = await request.formData();
		const mode = String(data.get('registrationMode') || 'invite_only');
		const hoursRaw = Number(data.get('minSweepIntervalHours'));

		if (mode !== 'invite_only' && mode !== 'open' && mode !== 'closed') {
			return fail(400, { settingsError: '注册模式无效。' });
		}
		if (!Number.isFinite(hoursRaw) || hoursRaw < 0.5 || hoursRaw > 168) {
			return fail(400, { settingsError: '扫词最小间隔需在 0.5 到 168 小时之间。' });
		}

		await setAppSetting(locals.db, 'registration_mode', mode);
		await setAppSetting(locals.db, 'min_sweep_interval_hours', String(hoursRaw));

		return { settingsSuccess: '系统策略已保存（已立即对所有同学生效）。' };
	},

	createInvite: async ({ request, locals }) => {
		const data = await request.formData();
		const rawCode = String(data.get('code') || '')
			.trim()
			.toUpperCase();
		const code = rawCode || randomInviteCode();
		const label = String(data.get('label') || '').trim().slice(0, 48);
		const maxUses = Math.max(1, Math.min(1000, Number(data.get('maxUses') || 30)));
		const expireDaysRaw = String(data.get('expireDays') || '').trim();
		const expireDays = expireDaysRaw ? Number(expireDaysRaw) : 0;

		if (!/^[A-Z0-9-]{4,24}$/.test(code)) {
			return fail(400, { inviteError: '邀请码需为 4–24 位大写字母、数字或连字符。' });
		}

		const existing = await locals.db
			.select({ code: inviteCodes.code })
			.from(inviteCodes)
			.where(eq(inviteCodes.code, code))
			.get();
		if (existing) {
			return fail(409, { inviteError: `邀请码 ${code} 已存在。` });
		}

		const now = Date.now();
		const expiresAt =
			Number.isFinite(expireDays) && expireDays > 0 ? now + expireDays * 86_400_000 : null;

		await locals.db
			.insert(inviteCodes)
			.values({
				code,
				label,
				maxUses,
				usedCount: 0,
				expiresAt,
				isActive: true,
				createdBy: locals.user!.id,
				createdAt: now
			})
			.run();

		return { inviteSuccess: `已创建邀请码 ${code}` };
	},

	toggleInvite: async ({ request, locals }) => {
		const data = await request.formData();
		const code = String(data.get('code') || '').trim();
		const nextActive = String(data.get('nextActive') || '0') === '1';

		await locals.db
			.update(inviteCodes)
			.set({ isActive: nextActive })
			.where(eq(inviteCodes.code, code))
			.run();

		return { inviteSuccess: `邀请码 ${code} 已${nextActive ? '启用' : '停用'}。` };
	},

	toggleUserActive: async ({ request, locals }) => {
		const data = await request.formData();
		const targetUserId = String(data.get('userId') || '');
		const nextActive = String(data.get('nextActive') || '0') === '1';

		if (targetUserId === locals.user!.id && !nextActive) {
			return fail(400, { userError: '不能停用当前登录的管理员账号。' });
		}

		await locals.db
			.update(users)
			.set({ isActive: nextActive })
			.where(eq(users.id, targetUserId))
			.run();

		return { userSuccess: '用户状态已更新。' };
	},

	resetUserPassword: async ({ request, locals }) => {
		const data = await request.formData();
		const targetUserId = String(data.get('userId') || '');
		const newPassword = String(data.get('newPassword') || '');

		if (newPassword.length < 6) {
			return fail(400, { userError: '重置密码长度至少 6 位。' });
		}

		const { hash, salt } = await hashPassword(newPassword);
		await locals.db
			.update(users)
			.set({ passwordHash: hash, passwordSalt: salt })
			.where(eq(users.id, targetUserId))
			.run();

		return { userSuccess: '已重置该用户密码。' };
	},

	uploadDeck: async ({ request, locals }) => {
		const data = await request.formData();
		const deckFile = data.get('deckFile');
		const wordsFile = data.get('wordsFile');

		if (!(deckFile instanceof File) || !(wordsFile instanceof File)) {
			return fail(400, { deckError: '请同时选择 deck.json 与 words.json 文件。' });
		}

		try {
			const rawDeck = JSON.parse(await deckFile.text());
			const rawWords = JSON.parse(await wordsFile.text());
			const validation = validateDeckPayload(rawDeck, rawWords);

			if (!validation.ok || !validation.deck || !validation.words) {
				return fail(400, {
					deckError: `词库校验失败：${validation.errors.slice(0, 5).join('；')}`
				});
			}

			const res = await upsertDeckWithWords(locals.db, validation.deck, validation.words);
			return {
				deckSuccess: `词库「${validation.deck.title}」导入成功（${res.wordCount} 词，分 ${res.chunkCount} 个分片）。`
			};
		} catch (err) {
			return fail(400, {
				deckError: `JSON 解析失败：${err instanceof Error ? err.message : String(err)}`
			});
		}
	}
};
