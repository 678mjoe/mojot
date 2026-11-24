import { parseArgs } from 'node:util';
import { eq } from 'drizzle-orm';
import { createLocalDb } from '../src/lib/server/db/adapter-local';
import { users } from '../src/lib/server/db/schema';
import { generateId, hashPassword, pickAvatarColor } from '../src/lib/server/auth';

const { values } = parseArgs({
	args: Bun.argv.slice(2),
	options: {
		username: { type: 'string' },
		password: { type: 'string' },
		'display-name': { type: 'string' },
		email: { type: 'string' },
		promote: { type: 'boolean', default: false },
		'd1-sql': { type: 'boolean', default: false },
		help: { type: 'boolean', default: false }
	},
	allowPositionals: false
});

function printUsage(): void {
	console.log(`Usage:
  bun run admin:create --username <name> --password <pass> [--display-name <label>] [--email <mail>] [--promote] [--d1-sql]

Options:
  --username       Login username (2-32 chars, letters/digits/._-)
  --password       Account password (>= 6 chars, required unless --promote existing local user)
  --display-name   Display name shown in /peers (defaults to username)
  --email          Optional email address
  --promote        Promote an existing user to admin (or update password if provided)
  --d1-sql         Print SQL statement for Cloudflare D1 instead of modifying local SQLite`);
}

if (values.help || !values.username) {
	printUsage();
	process.exit(values.help ? 0 : 1);
}

const username = values.username.trim();
if (!/^[a-zA-Z0-9_.-]{2,32}$/.test(username)) {
	console.error('Error: username must be 2-32 chars of [a-zA-Z0-9_.-].');
	process.exit(1);
}

const displayName = (values['display-name'] || username).trim();
const email = values.email ? values.email.trim().toLowerCase() : null;
const sqlEscape = (val: string | null): string =>
	val === null ? 'NULL' : `'${val.replace(/'/g, "''")}'`;

if (values['d1-sql']) {
	if (!values.password && !values.promote) {
		console.error('Error: --password is required when using --d1-sql (unless promoting an existing user with --promote).');
		process.exit(1);
	}
	if (values.promote && !values.password) {
		const sql = `UPDATE users SET role = 'admin', is_active = 1 WHERE username = ${sqlEscape(username)};`;
		console.log('-- Run with: wrangler d1 execute <DB_NAME> --remote --command "<SQL>"');
		console.log(sql);
		process.exit(0);
	}
	if ((values.password || '').length < 6) {
		console.error('Error: password must be at least 6 characters.');
		process.exit(1);
	}
	const { hash, salt } = await hashPassword(values.password!);
	const id = generateId();
	const avatar = pickAvatarColor(username);
	const now = Date.now();
	const sql = `INSERT INTO users (id, username, display_name, avatar_color, email, password_hash, password_salt, role, is_active, unit_size_pref, speech_accent, created_at) VALUES (${sqlEscape(id)}, ${sqlEscape(username)}, ${sqlEscape(displayName)}, ${sqlEscape(avatar)}, ${sqlEscape(email)}, ${sqlEscape(hash)}, ${sqlEscape(salt)}, 'admin', 1, 25, 'en-US', ${now}) ON CONFLICT(username) DO UPDATE SET role = 'admin', is_active = 1, display_name = excluded.display_name, password_hash = excluded.password_hash, password_salt = excluded.password_salt;`;
	console.log('-- Run with: wrangler d1 execute <DB_NAME> --remote --command "<SQL>"');
	console.log(sql);
	process.exit(0);
}

const db = createLocalDb();
const existing = await db.select().from(users).where(eq(users.username, username)).get();

if (existing && !values.promote && !values.password) {
	console.error(`Error: user "${username}" already exists. Use --promote to grant admin role.`);
	process.exit(1);
}

if (existing && values.promote && !values.password) {
	await db
		.update(users)
		.set({ role: 'admin', isActive: true })
		.where(eq(users.id, existing.id))
		.run();
	console.log(`Promoted existing user "${username}" to admin.`);
	process.exit(0);
}

if (!values.password || values.password.length < 6) {
	console.error('Error: --password (>= 6 characters) is required.');
	process.exit(1);
}

const { hash, salt } = await hashPassword(values.password);
const now = Date.now();

if (existing) {
	await db
		.update(users)
		.set({
			role: 'admin',
			isActive: true,
			displayName,
			passwordHash: hash,
			passwordSalt: salt,
			...(email ? { email } : {})
		})
		.where(eq(users.id, existing.id))
		.run();
	console.log(`Updated & promoted admin user "${username}".`);
} else {
	await db
		.insert(users)
		.values({
			id: generateId(),
			username,
			displayName,
			avatarColor: pickAvatarColor(username),
			email,
			passwordHash: hash,
			passwordSalt: salt,
			role: 'admin',
			isActive: true,
			unitSizePref: 25,
			speechAccent: 'en-US',
			createdAt: now
		})
		.run();
	console.log(`Created admin user "${username}" in ${process.env.DATABASE_PATH || './data/local.db'}.`);
}
