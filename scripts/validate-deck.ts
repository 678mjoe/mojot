import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { validateDeckPayload } from '../src/lib/deck-validation';

const dirArg = Bun.argv[2];
if (!dirArg || dirArg === '--help' || dirArg === '-h') {
	console.log('Usage: bun run deck:validate <deck-directory>');
	process.exit(dirArg ? 0 : 1);
}

const deckDir = resolve(dirArg);
let rawDeck: unknown;
let rawWords: unknown;

try {
	rawDeck = JSON.parse(readFileSync(resolve(deckDir, 'deck.json'), 'utf8'));
	rawWords = JSON.parse(readFileSync(resolve(deckDir, 'words.json'), 'utf8'));
} catch (err) {
	console.error(`Failed to read deck files in ${deckDir}:`, err instanceof Error ? err.message : err);
	process.exit(1);
}

const result = validateDeckPayload(rawDeck, rawWords);
if (!result.ok || !result.deck || !result.words) {
	console.error(`Deck validation FAILED (${result.errors.length} errors):`);
	for (const err of result.errors) {
		console.error(`  - ${err}`);
	}
	process.exit(1);
}

const freqDist: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
const tagSet = new Set<string>();
for (const w of result.words) {
	freqDist[w.frequency] = (freqDist[w.frequency] || 0) + 1;
	for (const t of w.tags) tagSet.add(t);
}

console.log(`Deck validation PASSED: ${result.deck.title} (${result.deck.id}, v${result.deck.version})`);
console.log(`  Exam: ${result.deck.exam}`);
console.log(`  Total valid unique words: ${result.words.length}`);
console.log(
	`  Frequency tiers: F5=${freqDist[5]}, F4=${freqDist[4]}, F3=${freqDist[3]}, F2=${freqDist[2]}, F1=${freqDist[1]}`
);
console.log(`  Unique tags (${tagSet.size}): ${Array.from(tagSet).slice(0, 12).join(', ')}`);
