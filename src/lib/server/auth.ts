import { eq, and, gt } from 'drizzle-orm';
import type { Cookies } from '@sveltejs/kit';
import type { DbInstance } from './db';
import { appSettings, sessions, users } from './db/schema';
import type { AppSettingsDto, RegistrationMode } from '$lib/types';

export const SESSION_COOKIE_NAME = 'vocab_session';
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SESSION_REFRESH_THRESHOLD_MS = 15 * 24 * 60 * 60 * 1000;
const PBKDF2_ITERATIONS = 100_000;

const AVATAR_PALETTE = [
	'#5B8C99',
	'#678CA8',
	'#7F86A8',
	'#C47C78',
	'#5E937B',
	'#72949B',
	'#98849C',
	'#B49366'
];

export function pickAvatarColor(seed?: string): string {
	if (!seed) {
		const buf = new Uint8Array(1);
		crypto.getRandomValues(buf);
		return AVATAR_PALETTE[buf[0] % AVATAR_PALETTE.length];
	}
	let hash = 0;
	for (let i = 0; i < seed.length; i++) {
		hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
	}
	return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

function bytesToHex(bytes: Uint8Array): string {
	let out = '';
	for (let i = 0; i < bytes.length; i++) {
		out += bytes[i].toString(16).padStart(2, '0');
	}
	return out;
}

function hexToBytes(hex: string): Uint8Array {
	const clean = hex.trim();
	const out = new Uint8Array(clean.length / 2);
	for (let i = 0; i < out.length; i++) {
		out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
	}
	return out;
}

function toBase64Url(bytes: Uint8Array): string {
	let bin = '';
	for (let i = 0; i < bytes.length; i++) {
		bin += String.fromCharCode(bytes[i]);
	}
	return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function constantTimeEqual(a: string, b: string): boolean {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) {
		diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	}
	return diff === 0;
}

export async function sha256Hex(input: string): Promise<string> {
	const data = new TextEncoder().encode(input);
	const digest = await crypto.subtle.digest('SHA-256', data);
	return bytesToHex(new Uint8Array(digest));
}

export async function hashPassword(
	password: string,
	existingSalt?: string
): Promise<{ hash: string; salt: string }> {
	const saltBytes = existingSalt
		? hexToBytes(existingSalt)
		: crypto.getRandomValues(new Uint8Array(16));
	const salt = bytesToHex(saltBytes);

	const keyMaterial = await crypto.subtle.importKey(
		'raw',
		new TextEncoder().encode(password),
		'PBKDF2',
		false,
		['deriveBits']
	);

	const derivedBits = await crypto.subtle.deriveBits(
		{
			name: 'PBKDF2',
			salt: saltBytes.buffer as ArrayBuffer,
			iterations: PBKDF2_ITERATIONS,
			hash: 'SHA-256'
		},
		keyMaterial,
		256
	);

	return {
		hash: bytesToHex(new Uint8Array(derivedBits)),
		salt
	};
}

export async function verifyPassword(
	password: string,
	expectedHash: string,
	salt: string
): Promise<boolean> {
	const { hash } = await hashPassword(password, salt);
	return constantTimeEqual(hash, expectedHash);
}

export function generateId(): string {
	return crypto.randomUUID();
}

export function setSessionCookie(cookies: Cookies, token: string, expiresAtMs: number, url: URL): void {
	cookies.set(SESSION_COOKIE_NAME, token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: url.protocol === 'https:',
		expires: new Date(expiresAtMs)
	});
}

export function clearSessionCookie(cookies: Cookies, url: URL): void {
	cookies.delete(SESSION_COOKIE_NAME, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		secure: url.protocol === 'https:'
	});
}

export async function createSession(
	db: DbInstance,
	userId: string
): Promise<{ token: string; tokenHash: string; expiresAt: number }> {
	const raw = crypto.getRandomValues(new Uint8Array(32));
	const token = toBase64Url(raw);
	const tokenHash = await sha256Hex(token);
	const now = Date.now();
	const expiresAt = now + SESSION_TTL_MS;

	await db
		.insert(sessions)
		.values({
			id: generateId(),
			userId,
			tokenHash,
			expiresAt,
			createdAt: now
		})
		.run();

	return { token, tokenHash, expiresAt };
}

export async function invalidateSessionByTokenHash(db: DbInstance, tokenHash: string): Promise<void> {
	await db.delete(sessions).where(eq(sessions.tokenHash, tokenHash)).run();
}

export async function validateSessionToken(
	db: DbInstance,
	token: string,
	cookies: Cookies,
	url: URL
): Promise<{
	user: NonNullable<App.Locals['user']>;
	tokenHash: string;
} | null> {
	const tokenHash = await sha256Hex(token);
	const now = Date.now();

	const row = await db
		.select({
			sessionId: sessions.id,
			expiresAt: sessions.expiresAt,
			id: users.id,
			username: users.username,
			displayName: users.displayName,
			avatarColor: users.avatarColor,
			email: users.email,
			role: users.role,
			isActive: users.isActive
		})
		.from(sessions)
		.innerJoin(users, eq(sessions.userId, users.id))
		.where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)))
		.get();

	if (!row) {
		return null;
	}

	if (!row.isActive) {
		await invalidateSessionByTokenHash(db, tokenHash);
		return null;
	}

	if (row.expiresAt - now < SESSION_REFRESH_THRESHOLD_MS) {
		const newExpiry = now + SESSION_TTL_MS;
		await db
			.update(sessions)
			.set({ expiresAt: newExpiry })
			.where(eq(sessions.id, row.sessionId))
			.run();
		setSessionCookie(cookies, token, newExpiry, url);
	}

	return {
		tokenHash,
		user: {
			id: row.id,
			username: row.username,
			displayName: row.displayName,
			avatarColor: row.avatarColor,
			email: row.email,
			role: row.role,
			isActive: row.isActive
		}
	};
}

export async function getAppSettings(db: DbInstance): Promise<AppSettingsDto> {
	const rows = await db.select().from(appSettings).all();
	const map = new Map(rows.map((r) => [r.key, r.value]));

	const rawMode = map.get('registration_mode');
	const registrationMode: RegistrationMode =
		rawMode === 'open' || rawMode === 'closed' || rawMode === 'invite_only'
			? rawMode
			: 'invite_only';

	const rawHours = Number(map.get('min_sweep_interval_hours'));
	const minSweepIntervalHours =
		Number.isFinite(rawHours) && rawHours >= 0.5 && rawHours <= 168 ? rawHours : 3;

	return {
		registrationMode,
		minSweepIntervalHours
	};
}

export async function setAppSetting(db: DbInstance, key: string, value: string): Promise<void> {
	await db
		.insert(appSettings)
		.values({ key, value })
		.onConflictDoUpdate({
			target: appSettings.key,
			set: { value }
		})
		.run();
}
