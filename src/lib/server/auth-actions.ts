import { eq, or, sql } from 'drizzle-orm';
import type { Cookies } from '@sveltejs/kit';
import type { DbInstance } from './db';
import { inviteCodes, users } from './db/schema';
import {
	createSession,
	generateId,
	getAppSettings,
	hashPassword,
	pickAvatarColor,
	setSessionCookie,
	verifyPassword
} from './auth';

export interface AuthActionResult {
	ok: boolean;
	status: number;
	error?: string;
	user?: {
		id: string;
		username: string;
		displayName: string;
		role: 'admin' | 'user';
	};
}

export function sanitizeNextUrl(rawNext: string | null | undefined): string {
	if (!rawNext) return '/';
	const trimmed = rawNext.trim();
	if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
		return trimmed;
	}
	return '/';
}

export async function loginWithCredentials(
	db: DbInstance,
	cookies: Cookies,
	url: URL,
	identifierInput: string,
	passwordInput: string
): Promise<AuthActionResult> {
	const identifier = identifierInput.trim();
	const password = passwordInput;
	if (!identifier || !password) {
		return { ok: false, status: 400, error: '请输入用户名/邮箱与密码。' };
	}

	const lowerEmail = identifier.toLowerCase();
	const userRow = await db
		.select()
		.from(users)
		.where(or(eq(users.username, identifier), eq(users.email, lowerEmail)))
		.get();

	if (!userRow) {
		return { ok: false, status: 401, error: '账号或密码错误。' };
	}

	if (!userRow.isActive) {
		return { ok: false, status: 403, error: '该账号已被管理员停用。' };
	}

	const valid = await verifyPassword(password, userRow.passwordHash, userRow.passwordSalt);
	if (!valid) {
		return { ok: false, status: 401, error: '账号或密码错误。' };
	}

	const now = Date.now();
	await db.update(users).set({ lastLoginAt: now }).where(eq(users.id, userRow.id)).run();

	const session = await createSession(db, userRow.id);
	setSessionCookie(cookies, session.token, session.expiresAt, url);

	return {
		ok: true,
		status: 200,
		user: {
			id: userRow.id,
			username: userRow.username,
			displayName: userRow.displayName,
			role: userRow.role
		}
	};
}

export async function registerUserAccount(
	db: DbInstance,
	cookies: Cookies,
	url: URL,
	input: {
		username: string;
		displayName?: string;
		email?: string;
		password: string;
		inviteCode?: string;
	}
): Promise<AuthActionResult> {
	const settings = await getAppSettings(db);
	if (settings.registrationMode === 'closed') {
		return { ok: false, status: 403, error: '当前系统已暂停新用户注册。' };
	}

	const username = input.username.trim();
	const displayName = (input.displayName || username).trim();
	const emailRaw = input.email ? input.email.trim().toLowerCase() : '';
	const email = emailRaw || null;
	const password = input.password || '';
	const inviteCode = (input.inviteCode || '').trim().toUpperCase();

	if (!/^[a-zA-Z0-9_.-]{2,32}$/.test(username)) {
		return { ok: false, status: 400, error: '用户名需为 2–32 位字母、数字、点、下划线或连字符。' };
	}
	if (!displayName || displayName.length > 32) {
		return { ok: false, status: 400, error: '昵称需在 1–32 个字符之间。' };
	}
	if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
		return { ok: false, status: 400, error: '邮箱格式不正确。' };
	}
	if (password.length < 6 || password.length > 128) {
		return { ok: false, status: 400, error: '密码长度需在 6–128 个字符之间。' };
	}

	const existingUser = await db.select({ id: users.id }).from(users).where(eq(users.username, username)).get();
	if (existingUser) {
		return { ok: false, status: 409, error: '该用户名已被注册。' };
	}

	if (email) {
		const existingEmail = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).get();
		if (existingEmail) {
			return { ok: false, status: 409, error: '该邮箱已被使用。' };
		}
	}

	const now = Date.now();
	if (settings.registrationMode === 'invite_only') {
		if (!inviteCode) {
			return { ok: false, status: 400, error: '当前需凭邀请码注册，请向同学或管理员获取。' };
		}
		const codeRow = await db
			.select()
			.from(inviteCodes)
			.where(eq(inviteCodes.code, inviteCode))
			.get();

		if (!codeRow || !codeRow.isActive) {
			return { ok: false, status: 403, error: '邀请码无效或已停用。' };
		}
		if (codeRow.expiresAt !== null && codeRow.expiresAt <= now) {
			return { ok: false, status: 403, error: '邀请码已过期。' };
		}
		if (codeRow.usedCount >= codeRow.maxUses) {
			return { ok: false, status: 403, error: '邀请码使用次数已达上限。' };
		}

		await db
			.update(inviteCodes)
			.set({ usedCount: sql`${inviteCodes.usedCount} + 1` })
			.where(eq(inviteCodes.code, inviteCode))
			.run();
	}

	const { hash, salt } = await hashPassword(password);
	const userId = generateId();

	await db
		.insert(users)
		.values({
			id: userId,
			username,
			displayName,
			avatarColor: pickAvatarColor(username),
			email,
			passwordHash: hash,
			passwordSalt: salt,
			role: 'user',
			isActive: true,
			unitSizePref: 25,
			speechAccent: 'en-US',
			createdAt: now,
			lastLoginAt: now
		})
		.run();

	const session = await createSession(db, userId);
	setSessionCookie(cookies, session.token, session.expiresAt, url);

	return {
		ok: true,
		status: 201,
		user: {
			id: userId,
			username,
			displayName,
			role: 'user'
		}
	};
}
