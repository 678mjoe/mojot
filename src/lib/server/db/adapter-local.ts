import { createRequire } from 'node:module';
import type { Database as BunSqliteDatabase } from 'bun:sqlite';
import { drizzle } from 'drizzle-orm/bun-sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import * as schema from './schema';

type LocalDb = ReturnType<typeof drizzle<typeof schema>>;

let cachedDb: LocalDb | null = null;
let cachedPath: string | null = null;

function openBunDatabase(resolvedPath: string): BunSqliteDatabase {
	const req = createRequire(import.meta.url);
	const sqliteMod = req('bun:' + 'sqlite') as typeof import('bun:sqlite');
	return new sqliteMod.Database(resolvedPath, { create: true });
}

export function createLocalDb(dbPath?: string): LocalDb {
	const resolvedPath = resolve(dbPath || process.env.DATABASE_PATH || './data/local.db');
	mkdirSync(dirname(resolvedPath), { recursive: true });
	const sqlite = openBunDatabase(resolvedPath);
	sqlite.exec('PRAGMA journal_mode = WAL;');
	sqlite.exec('PRAGMA foreign_keys = ON;');
	ensureSchema(sqlite);
	return drizzle(sqlite, { schema });
}

function ensureSchema(sqlite: BunSqliteDatabase): void {
	const tableExists = sqlite
		.query("SELECT name FROM sqlite_master WHERE type='table' AND name='users'")
		.get();
	if (!tableExists) {
		const initSqlPath = resolve('drizzle/0000_init.sql');
		const sql = readFileSync(initSqlPath, 'utf8');
		sqlite.exec(sql);
		return;
	}

	const cols = sqlite.query('PRAGMA table_info(user_deck_state)').all() as { name: string }[];
	if (!cols.some((c) => c.name === 'screen_round')) {
		sqlite.exec('ALTER TABLE user_deck_state ADD COLUMN screen_round INTEGER NOT NULL DEFAULT 1;');
	}
	if (!cols.some((c) => c.name === 'screen_seed')) {
		sqlite.exec('ALTER TABLE user_deck_state ADD COLUMN screen_seed INTEGER NOT NULL DEFAULT 0;');
	}
}

export function getAdapterDb(_platform?: App.Platform): LocalDb {
	const targetPath = resolve(process.env.DATABASE_PATH || './data/local.db');
	if (!cachedDb || cachedPath !== targetPath) {
		cachedDb = createLocalDb(targetPath);
		cachedPath = targetPath;
	}
	return cachedDb;
}
