import { sqliteTable, text, integer, primaryKey, index } from 'drizzle-orm/sqlite-core';

export const users = sqliteTable('users', {
	id: text('id').primaryKey(),
	username: text('username').notNull().unique(),
	displayName: text('display_name').notNull(),
	avatarColor: text('avatar_color').notNull().default('#5B8C99'),
	email: text('email').unique(),
	passwordHash: text('password_hash').notNull(),
	passwordSalt: text('password_salt').notNull(),
	role: text('role').$type<'admin' | 'user'>().notNull().default('user'),
	isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
	unitSizePref: integer('unit_size_pref').notNull().default(25),
	speechAccent: text('speech_accent').$type<'en-US' | 'en-GB'>().notNull().default('en-US'),
	createdAt: integer('created_at').notNull(),
	lastLoginAt: integer('last_login_at')
});

export const sessions = sqliteTable(
	'sessions',
	{
		id: text('id').primaryKey(),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		tokenHash: text('token_hash').notNull().unique(),
		expiresAt: integer('expires_at').notNull(),
		createdAt: integer('created_at').notNull()
	},
	(table) => [index('idx_sessions_user_id').on(table.userId)]
);

export const appSettings = sqliteTable('app_settings', {
	key: text('key').primaryKey(),
	value: text('value').notNull()
});

export const inviteCodes = sqliteTable('invite_codes', {
	code: text('code').primaryKey(),
	label: text('label').notNull().default(''),
	maxUses: integer('max_uses').notNull().default(50),
	usedCount: integer('used_count').notNull().default(0),
	expiresAt: integer('expires_at'),
	isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
	createdBy: text('created_by'),
	createdAt: integer('created_at').notNull()
});

export const decks = sqliteTable('decks', {
	id: text('id').primaryKey(),
	title: text('title').notNull(),
	exam: text('exam').notNull(),
	description: text('description').notNull().default(''),
	version: text('version').notNull(),
	wordCount: integer('word_count').notNull(),
	updatedAt: integer('updated_at').notNull()
});

export const deckChunks = sqliteTable(
	'deck_chunks',
	{
		deckId: text('deck_id')
			.notNull()
			.references(() => decks.id, { onDelete: 'cascade' }),
		chunkIndex: integer('chunk_index').notNull(),
		payloadJson: text('payload_json').notNull(),
		etag: text('etag').notNull()
	},
	(table) => [primaryKey({ columns: [table.deckId, table.chunkIndex] })]
);

export const userDeckState = sqliteTable(
	'user_deck_state',
	{
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		deckId: text('deck_id')
			.notNull()
			.references(() => decks.id, { onDelete: 'cascade' }),
		round1Cursor: integer('round1_cursor').notNull().default(0),
		round1CompletedAt: integer('round1_completed_at'),
		screenRound: integer('screen_round').notNull().default(1),
		screenSeed: integer('screen_seed').notNull().default(0),
		unitSize: integer('unit_size').notNull().default(25),
		rebalancedAt: integer('rebalanced_at'),
		updatedAt: integer('updated_at').notNull()
	},
	(table) => [primaryKey({ columns: [table.userId, table.deckId] })]
);

export const userWordProgress = sqliteTable(
	'user_word_progress',
	{
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		deckId: text('deck_id')
			.notNull()
			.references(() => decks.id, { onDelete: 'cascade' }),
		wordId: text('word_id').notNull(),
		status: text('status').$type<'unknown' | 'mastered'>().notNull(),
		knownStreak: integer('known_streak').notNull().default(0),
		lastSweepAt: integer('last_sweep_at').notNull(),
		unitSeq: integer('unit_seq').notNull(),
		note: text('note').notNull().default(''),
		wrongCount: integer('wrong_count').notNull().default(1),
		reviewCount: integer('review_count').notNull().default(0),
		markedAt: integer('marked_at').notNull(),
		masteredAt: integer('mastered_at'),
		updatedAt: integer('updated_at').notNull()
	},
	(table) => [
		primaryKey({ columns: [table.userId, table.deckId, table.wordId] }),
		index('idx_uwp_user_deck_status').on(table.userId, table.deckId, table.status)
	]
);

export const userPresence = sqliteTable('user_presence', {
	userId: text('user_id')
		.primaryKey()
		.references(() => users.id, { onDelete: 'cascade' }),
	lastSeenAt: integer('last_seen_at').notNull(),
	activityType: text('activity_type').notNull().default('idle'),
	currentDeckId: text('current_deck_id'),
	currentDetail: text('current_detail').notNull().default('')
});

export const dailyStudyStats = sqliteTable(
	'daily_study_stats',
	{
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		dateYmd: text('date_ymd').notNull(),
		activeSeconds: integer('active_seconds').notNull().default(0),
		screenedDelta: integer('screened_delta').notNull().default(0),
		markedUnknownDelta: integer('marked_unknown_delta').notNull().default(0),
		masteredDelta: integer('mastered_delta').notNull().default(0)
	},
	(table) => [primaryKey({ columns: [table.userId, table.dateYmd] })]
);
