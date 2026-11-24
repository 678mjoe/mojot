export interface BeforeInstallPromptEvent extends Event {
	readonly platforms: string[];
	readonly userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
	prompt(): Promise<void>;
}

export interface PwaState {
	canInstall: boolean;
	installed: boolean;
	iosSafari: boolean;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let state: PwaState = {
	canInstall: false,
	installed: false,
	iosSafari: false
};
const listeners = new Set<(next: PwaState) => void>();

function notify() {
	const snapshot = { ...state };
	for (const listener of listeners) {
		listener(snapshot);
	}
}

function detectStandalone(): boolean {
	if (typeof window === 'undefined') return false;
	const nav = navigator as Navigator & { standalone?: boolean };
	return (
		window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true
	);
}

function detectIosSafari(isInstalled: boolean): boolean {
	if (typeof window === 'undefined' || isInstalled) return false;
	const ua = navigator.userAgent;
	const isIos =
		/iPad|iPhone|iPod/.test(ua) ||
		(navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
	const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(ua);
	return isIos && isSafari;
}

export function subscribePwaState(cb: (next: PwaState) => void): () => void {
	listeners.add(cb);
	cb({ ...state });
	return () => {
		listeners.delete(cb);
	};
}

export function initPwa(): () => void {
	if (typeof window === 'undefined') return () => {};

	const installed = detectStandalone();
	state = {
		canInstall: Boolean(deferredPrompt) && !installed,
		installed,
		iosSafari: detectIosSafari(installed)
	};
	notify();

	if (
		'serviceWorker' in navigator &&
		(window.isSecureContext ||
			window.location.hostname === 'localhost' ||
			window.location.hostname === '127.0.0.1')
	) {
		navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
			// Ignore unsupported or blocked Service Worker registration
		});
	}

	const onBeforeInstallPrompt = (e: Event) => {
		e.preventDefault();
		deferredPrompt = e as BeforeInstallPromptEvent;
		state = {
			...state,
			canInstall: !state.installed
		};
		notify();
	};

	const onAppInstalled = () => {
		deferredPrompt = null;
		state = {
			canInstall: false,
			installed: true,
			iosSafari: false
		};
		notify();
	};

	const media = window.matchMedia('(display-mode: standalone)');
	const onDisplayModeChange = (e: MediaQueryListEvent) => {
		if (e.matches) {
			onAppInstalled();
		}
	};

	window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
	window.addEventListener('appinstalled', onAppInstalled);
	media.addEventListener?.('change', onDisplayModeChange);

	return () => {
		window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
		window.removeEventListener('appinstalled', onAppInstalled);
		media.removeEventListener?.('change', onDisplayModeChange);
	};
}

export async function promptPwaInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
	if (!deferredPrompt) return 'unavailable';
	const promptEvent = deferredPrompt;
	deferredPrompt = null;
	await promptEvent.prompt();
	const result = await promptEvent.userChoice;
	if (result.outcome === 'accepted') {
		state = { canInstall: false, installed: true, iosSafari: false };
	} else {
		state = { ...state, canInstall: false };
	}
	notify();
	return result.outcome;
}
