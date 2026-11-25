export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';

export interface ThemeState {
	preference: ThemePreference;
	resolved: ResolvedTheme;
}

const STORAGE_KEY = 'vocab-theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';
const listeners = new Set<(state: ThemeState) => void>();

export function getStoredThemePreference(): ThemePreference {
	if (typeof window === 'undefined') return 'system';
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
	} catch {}
	return 'system';
}

export function resolveTheme(pref: ThemePreference): ResolvedTheme {
	if (pref === 'light' || pref === 'dark') return pref;
	if (typeof window === 'undefined') return 'light';
	return window.matchMedia(DARK_QUERY).matches ? 'dark' : 'light';
}

export function getThemeState(): ThemeState {
	const preference = getStoredThemePreference();
	return { preference, resolved: resolveTheme(preference) };
}

function syncDocumentTheme(resolved: ResolvedTheme): void {
	if (typeof document === 'undefined') return;
	document.documentElement.dataset.theme = resolved;
	document
		.querySelector('meta[name="theme-color"]')
		?.setAttribute('content', resolved === 'dark' ? '#13171b' : '#ffffff');
}

function notifyAll(): void {
	const state = getThemeState();
	syncDocumentTheme(state.resolved);
	for (const listener of listeners) {
		listener(state);
	}
}

export function applyTheme(preference: ThemePreference): ThemeState {
	try {
		localStorage.setItem(STORAGE_KEY, preference);
	} catch {}
	const state: ThemeState = {
		preference,
		resolved: resolveTheme(preference)
	};
	syncDocumentTheme(state.resolved);
	for (const listener of listeners) {
		listener(state);
	}
	return state;
}

export function toggleResolvedTheme(): ThemeState {
	const current = getThemeState();
	return applyTheme(current.resolved === 'dark' ? 'light' : 'dark');
}

export function subscribeTheme(listener: (state: ThemeState) => void): () => void {
	listeners.add(listener);
	const initial = getThemeState();
	syncDocumentTheme(initial.resolved);
	listener(initial);

	if (typeof window === 'undefined') {
		return () => listeners.delete(listener);
	}

	const mq = window.matchMedia(DARK_QUERY);
	const onMediaChange = () => {
		if (getStoredThemePreference() === 'system') notifyAll();
	};
	const onStorage = (e: StorageEvent) => {
		if (e.key === STORAGE_KEY || e.key === null) notifyAll();
	};

	mq.addEventListener('change', onMediaChange);
	window.addEventListener('storage', onStorage);

	return () => {
		listeners.delete(listener);
		mq.removeEventListener('change', onMediaChange);
		window.removeEventListener('storage', onStorage);
	};
}
