let currentActivity = {
	activityType: 'browsing',
	currentDeckId: null as string | null,
	currentDetail: '浏览仪表盘'
};

export function setCurrentActivity(next: {
	activityType: string;
	currentDeckId?: string | null;
	currentDetail: string;
}): void {
	currentActivity = {
		activityType: next.activityType,
		currentDeckId: next.currentDeckId ?? null,
		currentDetail: next.currentDetail
	};
}

function getLocalDateYmd(): string {
	const d = new Date();
	const y = d.getFullYear();
	const m = String(d.getMonth() + 1).padStart(2, '0');
	const day = String(d.getDate()).padStart(2, '0');
	return `${y}-${m}-${day}`;
}

export function startPresenceTracker(): () => void {
	if (typeof window === 'undefined' || typeof document === 'undefined') {
		return () => {};
	}

	let lastInteractionAt = Date.now();
	let accumulatedMs = 0;
	let lastTickAt = Date.now();

	const markActive = () => {
		lastInteractionAt = Date.now();
	};

	const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
	for (const ev of events) {
		window.addEventListener(ev, markActive, { passive: true });
	}

	const collectElapsed = () => {
		const now = Date.now();
		const diff = now - lastTickAt;
		lastTickAt = now;
		if (document.visibilityState === 'visible' && now - lastInteractionAt <= 120_000) {
			accumulatedMs += Math.min(diff, 65_000);
		}
	};

	const flush = (useBeacon = false) => {
		collectElapsed();
		const deltaSeconds = Math.floor(accumulatedMs / 1000);
		accumulatedMs -= deltaSeconds * 1000;

		const payload = JSON.stringify({
			deltaSeconds: Math.min(180, Math.max(0, deltaSeconds)),
			dateYmd: getLocalDateYmd(),
			...currentActivity
		});

		if (useBeacon && typeof navigator.sendBeacon === 'function') {
			const blob = new Blob([payload], { type: 'application/json' });
			navigator.sendBeacon('/api/presence/heartbeat', blob);
			return;
		}

		fetch('/api/presence/heartbeat', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: payload,
			keepalive: true
		}).catch(() => {
			// Ignore transient offline errors
		});
	};

	const tickTimer = window.setInterval(collectElapsed, 5_000);
	const flushTimer = window.setInterval(() => flush(false), 60_000);

	const onVisibility = () => {
		if (document.visibilityState === 'hidden') {
			flush(true);
		} else {
			lastTickAt = Date.now();
			lastInteractionAt = Date.now();
		}
	};

	const onPageHide = () => flush(true);

	document.addEventListener('visibilitychange', onVisibility);
	window.addEventListener('pagehide', onPageHide);

	// Initial heartbeat when entering app
	flush(false);

	return () => {
		window.clearInterval(tickTimer);
		window.clearInterval(flushTimer);
		document.removeEventListener('visibilitychange', onVisibility);
		window.removeEventListener('pagehide', onPageHide);
		for (const ev of events) {
			window.removeEventListener(ev, markActive);
		}
	};
}
