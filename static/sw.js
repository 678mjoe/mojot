const CACHE_VERSION = 'vocab-studio-v1';

const PRECACHE_URLS = [
	'/favicon.svg',
	'/apple-touch-icon.png',
	'/manifest.webmanifest',
	'/icons/icon-192.png',
	'/icons/icon-512.png'
];

const IMMUTABLE_OR_ICON_PATHS = new Set([
	'/favicon.svg',
	'/apple-touch-icon.png',
	'/manifest.webmanifest'
]);

const NO_CACHE_PREFIXES = [
	'/api/auth/',
	'/api/progress',
	'/api/presence/',
	'/api/peers',
	'/api/admin/',
	'/api/export/'
];

const OFFLINE_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
	<meta charset="utf-8" />
	<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
	<title>离线模式 · Vocab Studio</title>
	<style>
		:root { color-scheme: light; }
		body {
			margin: 0;
			min-height: 100vh;
			display: flex;
			align-items: center;
			justify-content: center;
			padding: 24px 16px;
			background: #ffffff;
			color: #1e293b;
			font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', sans-serif;
		}
		.box {
			width: 100%;
			max-width: 380px;
			padding: 28px 22px;
			border-radius: 14px;
			border: 1px solid #e5eaee;
			background: #ffffff;
			text-align: center;
		}
		h1 { margin: 0 0 8px; font-size: 19px; }
		p { margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #5a6a7a; }
		button {
			border: none;
			border-radius: 8px;
			padding: 10px 20px;
			font-size: 14px;
			font-weight: 500;
			color: #ffffff;
			background: #4a7c89;
			cursor: pointer;
		}
	</style>
</head>
<body>
	<main class="box">
		<h1>当前处于离线状态</h1>
		<p>Vocab Studio 需要连接网络以实时同步你的刷词状态、冷却计时与同学动态。恢复网络后即可继续。</p>
		<button type="button" onclick="location.reload()">重新加载</button>
	</main>
</body>
</html>`;

self.addEventListener('install', (event) => {
	event.waitUntil(
		caches
			.open(CACHE_VERSION)
			.then((cache) => cache.addAll(PRECACHE_URLS))
			.then(() => self.skipWaiting())
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key)))
			)
			.then(() => self.clients.claim())
	);
});

self.addEventListener('fetch', (event) => {
	const { request } = event;
	if (request.method !== 'GET') return;

	const url = new URL(request.url);
	if (url.origin !== self.location.origin) return;

	const { pathname } = url;
	if (NO_CACHE_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
		return;
	}

	// Cache-First for hashed immutable assets and PWA icons/manifest
	if (
		pathname.startsWith('/_app/immutable/') ||
		pathname.startsWith('/icons/') ||
		IMMUTABLE_OR_ICON_PATHS.has(pathname)
	) {
		event.respondWith(
			caches.open(CACHE_VERSION).then(async (cache) => {
				const cached = await cache.match(request);
				if (cached) return cached;
				const response = await fetch(request);
				if (response.ok) {
					cache.put(request, response.clone());
				}
				return response;
			})
		);
		return;
	}

	// Network-First with cache fallback for GET /api/decks/*
	if (pathname.startsWith('/api/decks/')) {
		event.respondWith(
			caches.open(CACHE_VERSION).then(async (cache) => {
				try {
					const response = await fetch(request);
					if (response.ok && response.status === 200) {
						cache.put(request, response.clone());
					}
					return response;
				} catch (err) {
					const cached = await cache.match(request);
					if (cached) return cached;
					throw err;
				}
			})
		);
		return;
	}

	// Network-First for navigations; never persist authenticated HTML pages in cache
	if (request.mode === 'navigate') {
		event.respondWith(
			fetch(request).catch(
				() =>
					new Response(OFFLINE_HTML, {
						status: 503,
						headers: { 'Content-Type': 'text/html; charset=utf-8' }
					})
			)
		);
	}
});
