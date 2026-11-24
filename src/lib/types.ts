export interface WordMeaning {
	pos: string;
	cn: string;
}

export interface WordExample {
	en: string;
	cn: string;
	scene: string;
}

export interface WordEntry {
	id: string;
	word: string;
	phonetic: string;
	brief: string;
	meanings: WordMeaning[];
	frequency: 1 | 2 | 3 | 4 | 5;
	tags: string[];
	example: WordExample;
	tip: string;
}

export interface DeckMeta {
	id: string;
	title: string;
	exam: string;
	description: string;
	version: string;
	wordCount?: number;
	updatedAt?: number;
}

export type WordStatus = 'unknown' | 'mastered';

export interface WordProgressRecord {
	wordId: string;
	status: WordStatus;
	knownStreak: number;
	lastSweepAt: number;
	unitSeq: number;
	note: string;
	wrongCount: number;
	reviewCount: number;
	markedAt: number;
	masteredAt: number | null;
	updatedAt: number;
}

export interface DeckStateDto {
	deckId: string;
	round1Cursor: number;
	round1CompletedAt: number | null;
	screenRound: number;
	screenSeed: number;
	unitSize: number;
	rebalancedAt: number | null;
	updatedAt: number;
}

export interface AppSettingsDto {
	registrationMode: 'invite_only' | 'open' | 'closed';
	minSweepIntervalHours: number;
}

export type RegistrationMode = AppSettingsDto['registrationMode'];
