import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { eq } from 'drizzle-orm';
import { validateDeckPayload } from '../src/lib/deck-validation';
import { createLocalDb } from '../src/lib/server/db/adapter-local';
import { deckChunks, decks } from '../src/lib/server/db/schema';
import { sha256Hex } from '../src/lib/server/auth';

const CHUNK_SIZE = 400;

const { values, positionals } = parseArgs({
	args: Bun.argv.slice(2),
	options: {
		'd1-sql': { type: 'string' },
		help: { type: 'boolean', default: false }
	},
	allowPositionals: true
});

if (values.help || positionals.length === 0) {
	console.log(`Usage:
  bun run deck:import <deck-directory> [--d1-sql <out-file.sql>]

Options:
  --d1-sql <file>   Write idempotent D1 import SQL instead of importing into local SQLite`);
	process.exit(values.help ? 0 : 1);
}

const deckDir = resolve(positionals[0]);
const rawDeck = JSON.parse(readFileSync(resolve(deckDir, 'deck.json'), 'utf8'));
const rawWords = JSON.parse(readFileSync(resolve(deckDir, 'words.json'), 'utf8'));

const validation = validateDeckPayload(rawDeck, rawWords);
if (!validation.ok || !validation.deck || !validation.words) {
	console.error('Deck validation failed:');
	for (const err of validation.errors) {
		console.error(`  - ${err}`);
	}
	process.exit(1);
}

const { deck, words } = validation;
const now = Date.now();

const chunks: { chunkIndex: number; payloadJson: string; etag: string }[] = [];
for (let i = 0; i < words.length; i += CHUNK_SIZE) {
	const payloadJson = JSON.stringify(words.slice(i, i + CHUNK_SIZE));
	const etag = (await sha256Hex(payloadJson)).slice(0, 24);
	chunks.push({
		chunkIndex: chunks.length,
		payloadJson,
		etag
	});
}

if (values['d1-sql']) {
	const esc = (s: string) => `'${s.replace(/'/g, "''")}'`;
	const lines: string[] = [
		`-- Generated D1 import for deck "${deck.id}" (${words.length} words, ${chunks.length} chunks)`,
		`INSERT INTO decks (id, title, exam, description, version, word_count, updated_at) VALUES (${esc(deck.id)}, ${esc(deck.title)}, ${esc(deck.exam)}, ${esc(deck.description)}, ${esc(deck.version)}, ${words.length}, ${now}) ON CONFLICT(id) DO UPDATE SET title = excluded.title, exam = excluded.exam, description = excluded.description, version = excluded.version, word_count = excluded.word_count, updated_at = excluded.updated_at;`,
		`DELETE FROM deck_chunks WHERE deck_id = ${esc(deck.id)};`
	];

	for (const chunk of chunks) {
		lines.push(
			`INSERT INTO deck_chunks (deck_id, chunk_index, payload_json, etag) VALUES (${esc(deck.id)}, ${chunk.chunkIndex}, ${esc(chunk.payloadJson)}, ${esc(chunk.etag)});`
		);
	}

	const outFile = resolve(values['d1-sql']);
	writeFileSync(outFile, lines.join('\n') + '\n', 'utf8');
	console.log(`Generated Cloudflare D1 SQL (${words.length} words, ${chunks.length} chunks): ${outFile}`);
	process.exit(0);
}

const db = createLocalDb();
await db
	.insert(decks)
	.values({
		id: deck.id,
		title: deck.title,
		exam: deck.exam,
		description: deck.description,
		version: deck.version,
		wordCount: words.length,
		updatedAt: now
	})
	.onConflictDoUpdate({
		target: decks.id,
		set: {
			title: deck.title,
			exam: deck.exam,
			description: deck.description,
			version: deck.version,
			wordCount: words.length,
			updatedAt: now
		}
	})
	.run();

await db.delete(deckChunks).where(eq(deckChunks.deckId, deck.id)).run();
for (const chunk of chunks) {
	await db
		.insert(deckChunks)
		.values({
			deckId: deck.id,
			chunkIndex: chunk.chunkIndex,
			payloadJson: chunk.payloadJson,
			etag: chunk.etag
		})
		.run();
}

console.log(
	`Imported "${deck.title}" (${deck.id}) into local SQLite: ${words.length} words across ${chunks.length} chunks.`
);
