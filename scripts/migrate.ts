import { Database } from 'bun:sqlite';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

const dbPath = resolve(process.env.DATABASE_PATH || './data/local.db');
mkdirSync(dirname(dbPath), { recursive: true });

const sqlite = new Database(dbPath, { create: true });
sqlite.exec('PRAGMA journal_mode = WAL;');
sqlite.exec('PRAGMA foreign_keys = ON;');

const drizzleDir = resolve('drizzle');
const sqlFiles = readdirSync(drizzleDir)
	.filter((name) => name.endsWith('.sql'))
	.sort();

function hasColumn(table: string, col: string): boolean {
	const cols = sqlite.query(`PRAGMA table_info(${table})`).all() as { name: string }[];
	return cols.some((c) => c.name === col);
}

for (const file of sqlFiles) {
	if (file === '0001_screen_shuffle.sql') {
		if (hasColumn('user_deck_state', 'screen_round') && hasColumn('user_deck_state', 'screen_seed')) {
			console.log(`Skipped already-present schema in: ${file}`);
			continue;
		}
		if (!hasColumn('user_deck_state', 'screen_round')) {
			sqlite.exec('ALTER TABLE user_deck_state ADD COLUMN screen_round INTEGER NOT NULL DEFAULT 1;');
		}
		if (!hasColumn('user_deck_state', 'screen_seed')) {
			sqlite.exec('ALTER TABLE user_deck_state ADD COLUMN screen_seed INTEGER NOT NULL DEFAULT 0;');
		}
		console.log(`Applied migration: ${file}`);
		continue;
	}

	const sql = readFileSync(resolve(drizzleDir, file), 'utf8');
	sqlite.exec(sql);
	console.log(`Applied migration: ${file}`);
}

sqlite.close();
console.log(`Database ready at ${dbPath}`);
