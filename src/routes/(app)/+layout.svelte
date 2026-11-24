<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { startPresenceTracker } from '$lib/client/presence';
	import type { LayoutData } from './$types';

	let { data, children }: { data: LayoutData; children: import('svelte').Snippet } = $props();
	let theme = $state<'light' | 'dark'>('light');
	const isDeckDetail = $derived(page.url.pathname.startsWith('/decks/'));
	const topSection = $derived(page.url.pathname.startsWith('/decks/') ? 'decks' : page.url.pathname);

	function syncThemeColor(nextTheme: 'light' | 'dark') {
		document
			.querySelector('meta[name="theme-color"]')
			?.setAttribute('content', nextTheme === 'dark' ? '#13171b' : '#ffffff');
	}

	onMount(() => {
		const isDark = document.documentElement.dataset.theme === 'dark';
		theme = isDark ? 'dark' : 'light';
		syncThemeColor(theme);
		return startPresenceTracker();
	});

	function toggleTheme() {
		theme = theme === 'dark' ? 'light' : 'dark';
		document.documentElement.dataset.theme = theme;
		syncThemeColor(theme);
		try {
			localStorage.setItem('vocab-theme', theme);
		} catch {}
	}

	function isActive(href: string): boolean {
		const path = page.url.pathname;
		if (href === '/') return path === '/' || path.startsWith('/decks');
		return path.startsWith(href);
	}
</script>

<div class="app-shell" class:has-bottom-nav={!isDeckDetail}>
	<header class="topbar">
		<div class="container topbar-inner">
			<a href="/" class="brand">
				<img src="/favicon.svg" alt="Vocab Studio" width="30" height="30" />
				<span>Vocab Studio</span>
			</a>

			<nav class="nav">
				<a href="/" class:active={isActive('/')}>词库</a>
				<a href="/peers" class:active={isActive('/peers')}>同学</a>
				<a href="/settings" class:active={isActive('/settings')}>设置</a>
				{#if data.user.role === 'admin'}
					<a href="/admin" class:active={isActive('/admin')}>管理</a>
				{/if}
			</nav>

			<div class="topbar-right">
				<button
					type="button"
					class="theme-btn"
					onclick={toggleTheme}
					title={theme === 'dark' ? '切换浅色模式' : '切换深色模式'}
					aria-label={theme === 'dark' ? '切换浅色模式' : '切换深色模式'}
				>
					{#if theme === 'dark'}
						<svg
							width="16"
							height="16"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="1.75"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
						>
							<circle cx="12" cy="12" r="4" />
							<path d="M12 2v2" />
							<path d="M12 20v2" />
							<path d="m4.93 4.93 1.41 1.41" />
							<path d="m17.66 17.66 1.41 1.41" />
							<path d="M2 12h2" />
							<path d="M20 12h2" />
							<path d="m6.34 17.66-1.41 1.41" />
							<path d="m19.07 4.93-1.41 1.41" />
						</svg>
					{:else}
						<svg
							width="16"
							height="16"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="1.75"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
						>
							<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
						</svg>
					{/if}
				</button>

				<a href="/settings" class="user-pill">
					<span class="avatar" style:background={data.user.avatarColor}>
						{data.user.displayName.slice(0, 1).toUpperCase()}
					</span>
					<span class="user-name">{data.user.displayName}</span>
				</a>

				<form method="POST" action="/api/auth/logout">
					<button type="submit" class="btn btn-ghost btn-sm">退出</button>
				</form>
			</div>
		</div>
	</header>

	<main class="main-body container">
		{#key topSection}
			<div class="page-enter">
				{@render children()}
			</div>
		{/key}
	</main>

	{#if !isDeckDetail}
		<nav class="mobile-tabbar" aria-label="主导航">
			<a href="/" class="m-tab" class:active={isActive('/')}>
				<svg
					width="18"
					height="18"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.75"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
				</svg>
				<span>词库</span>
			</a>
			<a href="/peers" class="m-tab" class:active={isActive('/peers')}>
				<svg
					width="18"
					height="18"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.75"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
					<circle cx="9" cy="7" r="4" />
					<path d="M22 21v-2a4 4 0 0 0-3-3.87" />
					<path d="M16 3.13a4 4 0 0 1 0 7.75" />
				</svg>
				<span>同学</span>
			</a>
			<a href="/settings" class="m-tab" class:active={isActive('/settings')}>
				<svg
					width="18"
					height="18"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.75"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<circle cx="12" cy="12" r="3" />
					<path
						d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
					/>
				</svg>
				<span>设置</span>
			</a>
			{#if data.user.role === 'admin'}
				<a href="/admin" class="m-tab" class:active={isActive('/admin')}>
					<svg
						width="18"
						height="18"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="1.75"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
					>
						<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
					</svg>
					<span>管理</span>
				</a>
			{/if}
		</nav>
	{/if}
</div>

<style>
	.app-shell {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
	}

	.topbar {
		position: sticky;
		top: 0;
		z-index: 30;
		background: color-mix(in srgb, var(--bg-surface) 90%, transparent);
		backdrop-filter: blur(8px);
		border-bottom: 1px solid var(--border-color);
	}

	.topbar-inner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		min-height: 58px;
		flex-wrap: wrap;
		padding-top: 6px;
		padding-bottom: 6px;
	}

	.brand {
		display: flex;
		align-items: center;
		gap: 10px;
		color: var(--ink-primary);
		font-weight: 700;
		font-size: 16px;
		letter-spacing: -0.01em;
	}

	.brand:hover {
		text-decoration: none;
	}

	.nav {
		display: flex;
		align-items: center;
		gap: 4px;
	}

	.nav a {
		padding: 6px 12px;
		border-radius: var(--radius-sm);
		font-size: 14px;
		font-weight: 500;
		color: var(--ink-secondary);
		transition: background-color 0.15s ease, color 0.15s ease;
	}

	.nav a:hover {
		background: var(--bg-subtle);
		color: var(--ink-primary);
		text-decoration: none;
	}

	.nav a.active {
		background: var(--accent-sage-soft);
		color: var(--accent-sage-ink);
	}

	.topbar-right {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.theme-btn {
		width: 32px;
		height: 32px;
		padding: 0;
		border: 1px solid transparent;
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--ink-secondary);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		transition:
			background-color 0.16s var(--ease-smooth),
			color 0.16s var(--ease-smooth),
			transform 0.25s var(--ease-out-expo);
	}

	.theme-btn:hover {
		background: var(--bg-subtle);
		color: var(--ink-primary);
		transform: rotate(-12deg);
	}

	.theme-btn:active {
		transform: scale(0.92);
	}

	.user-pill {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 3px 10px 3px 4px;
		border-radius: 999px;
		background: var(--bg-subtle);
		color: var(--ink-primary);
		font-size: 13px;
		font-weight: 500;
	}

	.user-pill:hover {
		text-decoration: none;
		background: var(--bg-hover);
	}

	.avatar {
		width: 24px;
		height: 24px;
		border-radius: 999px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		color: #ffffff;
		font-size: 12px;
		font-weight: 600;
	}

	.main-body {
		flex: 1;
		width: 100%;
		padding-top: 24px;
		padding-bottom: 56px;
	}

	.mobile-tabbar {
		display: none;
	}

	@media (max-width: 720px) {
		.nav,
		.user-name {
			display: none;
		}

		.topbar-inner {
			flex-wrap: nowrap;
			min-height: 50px;
			gap: 8px;
			padding-top: 4px;
			padding-bottom: 4px;
		}

		.brand {
			gap: 8px;
			font-size: 15px;
		}

		.brand span {
			white-space: nowrap;
		}

		.topbar-right {
			gap: 4px;
			flex-shrink: 0;
		}

		.topbar-right .btn-sm {
			padding: 5px 8px;
			font-size: 12px;
			min-height: 32px;
		}

		.user-pill {
			padding: 3px;
		}

		.main-body {
			padding-top: 16px;
			padding-bottom: 32px;
		}

		.has-bottom-nav .main-body {
			padding-bottom: calc(78px + env(safe-area-inset-bottom));
		}

		.mobile-tabbar {
			display: grid;
			grid-auto-flow: column;
			grid-auto-columns: 1fr;
			position: fixed;
			bottom: 0;
			left: 0;
			right: 0;
			z-index: 40;
			padding: 6px 8px calc(6px + env(safe-area-inset-bottom));
			background: color-mix(in srgb, var(--bg-surface) 94%, transparent);
			backdrop-filter: blur(12px);
			border-top: 1px solid var(--border-color);
		}

		.m-tab {
			display: flex;
			flex-direction: column;
			align-items: center;
			justify-content: center;
			gap: 2px;
			padding: 4px 6px;
			min-height: 44px;
			border-radius: var(--radius-sm);
			font-size: 11px;
			font-weight: 500;
			color: var(--ink-muted);
			text-decoration: none;
			transition:
				color 0.15s ease,
				background-color 0.15s ease;
		}

		.m-tab:hover {
			text-decoration: none;
			color: var(--ink-primary);
		}

		.m-tab.active {
			color: var(--accent-sage);
			background: var(--accent-sage-soft);
		}
	}
</style>
