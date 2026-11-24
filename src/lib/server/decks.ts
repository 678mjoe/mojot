import { asc, eq } from 'drizzle-orm';
import type { DbInstance } from './db';
import { deckChunks, decks } from './db/schema';
import { sha256Hex } from './auth';
import type { DeckMeta, WordEntry } from '$lib/types';

export const DECK_CHUNK_SIZE = 400;

export async function listDecks(db: DbInstance): Promise<DeckMeta[]> {
	const rows = await db.select().from(decks).orderBy(asc(decks.id)).all();
	return rows.map((r) => ({
		id: r.id,
		title: r.title,
		exam: r.exam,
		description: r.description,
		version: r.version,
		wordCount: r.wordCount,
		updatedAt: r.updatedAt
	}));
}

export async function getDeckMeta(db: DbInstance, deckId: string): Promise<DeckMeta | null> {
	const row = await db.select().from(decks).where(eq(decks.id, deckId)).get();
	if (!row) return null;
	return {
		id: row.id,
		title: row.title,
		exam: row.exam,
		description: row.description,
		version: row.version,
		wordCount: row.wordCount,
		updatedAt: row.updatedAt
	};
}

export async function getDeckWords(
	db: DbInstance,
	deckId: string
): Promise<{ words: WordEntry[]; etag: string }> {
	const rows = await db
		.select()
		.from(deckChunks)
		.where(eq(deckChunks.deckId, deckId))
		.orderBy(asc(deckChunks.chunkIndex))
		.all();

	const words: WordEntry[] = [];
	const etagParts: string[] = [];

	for (const row of rows) {
		etagParts.push(row.etag);
		const parsed = JSON.parse(row.payloadJson) as WordEntry[];
		for (const item of parsed) {
			words.push(item);
		}
	}

	const combinedEtag = etagParts.length > 0 ? await sha256Hex(etagParts.join(':')) : 'empty';
	return { words, etag: combinedEtag.slice(0, 24) };
}

export async function getDeckEtag(db: DbInstance, deckId: string): Promise<string> {
	const rows = await db
		.select({ etag: deckChunks.etag })
		.from(deckChunks)
		.where(eq(deckChunks.deckId, deckId))
		.orderBy(asc(deckChunks.chunkIndex))
		.all();
	if (rows.length === 0) return 'empty';
	return (await sha256Hex(rows.map((r) => r.etag).join(':'))).slice(0, 24);
}

export async function upsertDeckWithWords(
	db: DbInstance,
	meta: DeckMeta,
	words: WordEntry[]
): Promise<{ chunkCount: number; wordCount: number }> {
	const now = Date.now();
	await db
		.insert(decks)
		.values({
			id: meta.id,
			title: meta.title,
			exam: meta.exam,
			description: meta.description,
			version: meta.version,
			wordCount: words.length,
			updatedAt: now
		})
		.onConflictDoUpdate({
			target: decks.id,
			set: {
				title: meta.title,
				exam: meta.exam,
				description: meta.description,
				version: meta.version,
				wordCount: words.length,
				updatedAt: now
			}
		})
		.run();

	await db.delete(deckChunks).where(eq(deckChunks.deckId, meta.id)).run();

	let chunkIndex = 0;
	for (let i = 0; i < words.length; i += DECK_CHUNK_SIZE) {
		const slice = words.slice(i, i + DECK_CHUNK_SIZE);
		const payloadJson = JSON.stringify(slice);
		const etag = (await sha256Hex(payloadJson)).slice(0, 24);
		await db
			.insert(deckChunks)
			.values({
				deckId: meta.id,
				chunkIndex,
				payloadJson,
				etag
			})
			.run();
		chunkIndex++;
	}

	return { chunkCount: chunkIndex, wordCount: words.length };
}
