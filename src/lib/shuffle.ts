export function generateRandomSeed(): number {
	const buf = new Uint32Array(1);
	crypto.getRandomValues(buf);
	return buf[0] || 1;
}

function createMulberry32(seed: number): () => number {
	let a = seed >>> 0;
	if (a === 0) a = 1;
	return () => {
		a = (a + 0x6d2b79f5) | 0;
		let t = Math.imul(a ^ (a >>> 15), 1 | a);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
	const copy = items.slice();
	if (copy.length <= 1) return copy;

	const rand = createMulberry32(seed);
	for (let i = copy.length - 1; i > 0; i--) {
		const j = Math.floor(rand() * (i + 1));
		const tmp = copy[i];
		copy[i] = copy[j];
		copy[j] = tmp;
	}
	return copy;
}

export function randomShuffle<T>(items: readonly T[]): T[] {
	return seededShuffle(items, generateRandomSeed());
}
