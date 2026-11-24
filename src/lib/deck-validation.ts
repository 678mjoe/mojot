import type { DeckMeta, WordEntry } from '$lib/types';

export interface DeckValidationResult {
	ok: boolean;
	errors: string[];
	deck?: DeckMeta;
	words?: WordEntry[];
}

const VALID_FREQS = new Set([1, 2, 3, 4, 5]);

const IRREGULAR_STEMS: Record<string, string[]> = {
	arise: ['arose', 'arisen'],
	bear: ['bore', 'borne', 'born'],
	become: ['became'],
	begin: ['began', 'begun'],
	bind: ['bound'],
	bite: ['bit', 'bitten'],
	blow: ['blew', 'blown'],
	break: ['broke', 'broken'],
	breed: ['bred'],
	bring: ['brought'],
	build: ['built'],
	burn: ['burnt'],
	buy: ['bought'],
	catch: ['caught'],
	choose: ['chose', 'chosen'],
	cling: ['clung'],
	come: ['came'],
	creep: ['crept'],
	deal: ['dealt'],
	dig: ['dug'],
	draw: ['drew', 'drawn'],
	dream: ['dreamt'],
	drink: ['drank', 'drunk'],
	drive: ['drove', 'driven'],
	eat: ['ate', 'eaten'],
	fall: ['fell', 'fallen'],
	feed: ['fed'],
	feel: ['felt'],
	fight: ['fought'],
	find: ['found'],
	flee: ['fled'],
	fling: ['flung'],
	fly: ['flew', 'flown'],
	forbid: ['forbade', 'forbidden'],
	forget: ['forgot', 'forgotten'],
	forgive: ['forgave', 'forgiven'],
	freeze: ['froze', 'frozen'],
	give: ['gave', 'given'],
	go: ['went', 'gone'],
	grow: ['grew', 'grown'],
	hang: ['hung'],
	hide: ['hid', 'hidden'],
	hold: ['held'],
	keep: ['kept'],
	kneel: ['knelt'],
	know: ['knew', 'known'],
	lay: ['laid'],
	lead: ['led'],
	lean: ['leant'],
	leap: ['leapt'],
	learn: ['learnt'],
	leave: ['left'],
	lend: ['lent'],
	lie: ['lay', 'lain', 'lying'],
	light: ['lit'],
	lose: ['lost'],
	make: ['made'],
	mean: ['meant'],
	meet: ['met'],
	mistake: ['mistook', 'mistaken'],
	overcome: ['overcame'],
	pay: ['paid'],
	prove: ['proven'],
	ride: ['rode', 'ridden'],
	ring: ['rang', 'rung'],
	rise: ['rose', 'risen'],
	run: ['ran'],
	say: ['said'],
	see: ['saw', 'seen'],
	seek: ['sought'],
	sell: ['sold'],
	send: ['sent'],
	shake: ['shook', 'shaken'],
	shine: ['shone'],
	shoot: ['shot'],
	show: ['shown'],
	shrink: ['shrank', 'shrunk'],
	sing: ['sang', 'sung'],
	sink: ['sank', 'sunk'],
	sit: ['sat'],
	sleep: ['slept'],
	slide: ['slid'],
	speak: ['spoke', 'spoken'],
	spend: ['spent'],
	spin: ['spun'],
	spread: ['spread'],
	spring: ['sprang', 'sprung'],
	stand: ['stood'],
	steal: ['stole', 'stolen'],
	stick: ['stuck'],
	sting: ['stung'],
	strike: ['struck', 'stricken'],
	strive: ['strove', 'striven'],
	swear: ['swore', 'sworn'],
	sweep: ['swept'],
	swell: ['swelled', 'swollen'],
	swim: ['swam', 'swum'],
	swing: ['swung'],
	take: ['took', 'taken'],
	teach: ['taught'],
	tear: ['tore', 'torn'],
	tell: ['told'],
	think: ['thought'],
	throw: ['threw', 'thrown'],
	tread: ['trod', 'trodden'],
	understand: ['understood'],
	undertake: ['undertook', 'undertaken'],
	wake: ['woke', 'woken'],
	wear: ['wore', 'worn'],
	weave: ['wove', 'woven'],
	weep: ['wept'],
	win: ['won'],
	wind: ['wound'],
	withdraw: ['withdrew', 'withdrawn'],
	withstand: ['withstood'],
	write: ['wrote', 'written']
};

export function exampleContainsWord(sentence: string, headword: string): boolean {
	const cleanSentence = sentence.toLowerCase();
	const tokens = cleanSentence.match(/[a-z]+(?:'[a-z]+)?/g) || [];
	const parts = headword
		.toLowerCase()
		.trim()
		.split(/[\s-]+/)
		.filter(Boolean);

	if (parts.length === 0) return false;

	// For multi-word phrases, ensure the full phrase or all constituent words appear
	if (parts.length > 1) {
		if (cleanSentence.includes(headword.toLowerCase().trim())) return true;
		return parts.every((p) => exampleContainsWord(sentence, p));
	}

	const w = parts[0];
	const candidates = new Set<string>([w]);
	if (w.endsWith('y') && w.length > 2) {
		candidates.add(w.slice(0, -1) + 'ies');
		candidates.add(w.slice(0, -1) + 'ied');
		candidates.add(w.slice(0, -1) + 'ier');
		candidates.add(w.slice(0, -1) + 'iest');
		candidates.add(w.slice(0, -1) + 'ily');
	}
	if (w.endsWith('e') && w.length > 2) {
		candidates.add(w.slice(0, -1) + 'ing');
		candidates.add(w.slice(0, -1) + 'ed');
		candidates.add(w.slice(0, -1) + 'd');
		candidates.add(w.slice(0, -1) + 'ation');
		candidates.add(w.slice(0, -1) + 'able');
	}
	if (w.endsWith('f')) {
		candidates.add(w.slice(0, -1) + 'ves');
	}
	if (w.endsWith('fe')) {
		candidates.add(w.slice(0, -2) + 'ves');
	}
	if (w.endsWith('ic')) {
		candidates.add(w + 'ally');
	}
	candidates.add(w + 's');
	candidates.add(w + 'es');
	candidates.add(w + 'ed');
	candidates.add(w + 'ing');
	candidates.add(w + 'er');
	candidates.add(w + 'est');
	candidates.add(w + 'ly');
	if (w.length >= 3) {
		const last = w[w.length - 1];
		candidates.add(w + last + 'ed');
		candidates.add(w + last + 'ing');
		candidates.add(w + last + 'er');
	}

	for (const irr of IRREGULAR_STEMS[w] || []) {
		candidates.add(irr);
	}

	for (const tok of tokens) {
		if (candidates.has(tok)) return true;
		if (w.length >= 5) {
			const stem = w.replace(/(e|y)$/, '');
			if (tok.startsWith(stem) && stem.length >= 4) return true;
		}
	}

	return false;
}

export function validateDeckPayload(rawDeck: unknown, rawWords: unknown): DeckValidationResult {
	const errors: string[] = [];

	if (!rawDeck || typeof rawDeck !== 'object' || Array.isArray(rawDeck)) {
		return { ok: false, errors: ['deck.json must be a JSON object.'] };
	}

	const d = rawDeck as Record<string, unknown>;
	const id = typeof d.id === 'string' ? d.id.trim() : '';
	const title = typeof d.title === 'string' ? d.title.trim() : '';
	const exam = typeof d.exam === 'string' ? d.exam.trim() : '';
	const description = typeof d.description === 'string' ? d.description.trim() : '';
	const version = typeof d.version === 'string' ? d.version.trim() : '1.0.0';

	if (!/^[a-z0-9-]+$/.test(id)) {
		errors.push('deck.id must match ^[a-z0-9-]+$');
	}
	if (!title) errors.push('deck.title is required.');
	if (!exam) errors.push('deck.exam is required.');

	if (!Array.isArray(rawWords) || rawWords.length === 0) {
		errors.push('words.json must be a non-empty array.');
		return { ok: false, errors };
	}

	const seenIds = new Set<string>();
	const seenWords = new Set<string>();
	const cleanWords: WordEntry[] = [];

	for (let i = 0; i < rawWords.length; i++) {
		const item = rawWords[i];
		const prefix = `words[${i}]`;
		if (!item || typeof item !== 'object' || Array.isArray(item)) {
			errors.push(`${prefix}: must be an object.`);
			continue;
		}

		const w = item as Record<string, unknown>;
		if ('unit' in w || 'group' in w) {
			errors.push(`${prefix} (${String(w.word || '')}): static "unit"/"group" fields are disallowed.`);
		}

		const wordId = typeof w.id === 'string' ? w.id.trim().toLowerCase() : '';
		const headword = typeof w.word === 'string' ? w.word.trim() : '';
		const phonetic = typeof w.phonetic === 'string' ? w.phonetic.trim() : '';
		const brief = typeof w.brief === 'string' ? w.brief.trim() : '';
		const tip = typeof w.tip === 'string' ? w.tip.trim() : '';
		const freq = Number(w.frequency);

		if (!wordId) errors.push(`${prefix}: missing id.`);
		if (!headword) errors.push(`${prefix}: missing word.`);
		if (wordId && seenIds.has(wordId)) {
			errors.push(`${prefix} (${headword}): duplicate id "${wordId}".`);
		}
		if (headword && seenWords.has(headword.toLowerCase())) {
			errors.push(`${prefix} (${headword}): duplicate word "${headword}".`);
		}
		if (wordId) seenIds.add(wordId);
		if (headword) seenWords.add(headword.toLowerCase());

		if (!phonetic) errors.push(`${prefix} (${headword}): missing phonetic.`);
		if (!brief) errors.push(`${prefix} (${headword}): missing brief.`);
		if (!VALID_FREQS.has(freq)) {
			errors.push(`${prefix} (${headword}): frequency must be 1..5.`);
		}

		const meaningsRaw = Array.isArray(w.meanings) ? w.meanings : [];
		const meanings = meaningsRaw
			.filter((m): m is Record<string, unknown> => Boolean(m && typeof m === 'object'))
			.map((m) => ({
				pos: typeof m.pos === 'string' ? m.pos.trim() : '',
				cn: typeof m.cn === 'string' ? m.cn.trim() : ''
			}))
			.filter((m) => m.pos && m.cn);

		if (meanings.length === 0) {
			errors.push(`${prefix} (${headword}): meanings must contain at least one {pos, cn}.`);
		}

		const tags = Array.isArray(w.tags)
			? w.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).map((t) => t.trim())
			: [];

		const ex = w.example && typeof w.example === 'object' ? (w.example as Record<string, unknown>) : null;
		const exEn = ex && typeof ex.en === 'string' ? ex.en.trim() : '';
		const exCn = ex && typeof ex.cn === 'string' ? ex.cn.trim() : '';
		const exScene = ex && typeof ex.scene === 'string' ? ex.scene.trim() : '';

		if (!exEn || !exCn || !exScene) {
			errors.push(`${prefix} (${headword}): example.{en, cn, scene} are all required.`);
		} else if (headword && !exampleContainsWord(exEn, headword)) {
			errors.push(`${prefix} (${headword}): example.en does not appear to contain "${headword}" -> "${exEn}"`);
		}

		if (errors.length > 80) {
			errors.push('Too many validation errors; stopping early.');
			break;
		}

		cleanWords.push({
			id: wordId,
			word: headword,
			phonetic,
			brief,
			meanings,
			frequency: (VALID_FREQS.has(freq) ? freq : 3) as 1 | 2 | 3 | 4 | 5,
			tags,
			example: {
				en: exEn,
				cn: exCn,
				scene: exScene
			},
			tip
		});
	}

	if (errors.length > 0) {
		return { ok: false, errors };
	}

	return {
		ok: true,
		errors: [],
		deck: {
			id,
			title,
			exam,
			description,
			version,
			wordCount: cleanWords.length
		},
		words: cleanWords
	};
}
