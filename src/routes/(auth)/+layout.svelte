<script lang="ts">
	import { onMount } from 'svelte';
	import { subscribeTheme, toggleResolvedTheme } from '$lib/client/theme';
	import BrandMark from '$lib/components/BrandMark.svelte';

	let { children } = $props();
	let theme = $state<'light' | 'dark'>('light');

	onMount(() => {
		return subscribeTheme((state) => {
			theme = state.resolved;
		});
	});

	function toggleTheme() {
		toggleResolvedTheme();
	}
</script>

<div class="auth-shell">
	<div class="auth-card card">
		<div class="auth-brand">
			<div class="auth-brand-left">
				<BrandMark size={36} />
				<div>
					<div class="brand-title">Mojot</div>
					<div class="brand-sub">清爽速筛背词</div>
				</div>
			</div>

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
		</div>
		{@render children()}
	</div>
</div>

<style>
	.auth-shell {
		min-height: 100vh;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 24px 16px;
		background:
			radial-gradient(
				640px circle at 50% 16%,
				color-mix(in srgb, var(--accent-sage) 7%, transparent),
				transparent 68%
			),
			var(--bg-canvas);
	}

	.auth-card {
		width: 100%;
		max-width: 440px;
		padding: 30px 32px 26px;
		border-radius: 20px;
		border: 1px solid var(--border-color);
		box-shadow:
			0 12px 36px -18px rgba(15, 23, 42, 0.1),
			0 2px 6px -2px rgba(15, 23, 42, 0.04);
		animation: cardReveal 0.34s var(--ease-out-expo) backwards;
	}

	:global([data-theme='dark']) .auth-card {
		box-shadow: 0 16px 40px -16px rgba(0, 0, 0, 0.55);
	}

	.auth-brand {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 24px;
	}

	.auth-brand-left {
		display: flex;
		align-items: center;
		gap: 12px;
	}

	.brand-title {
		font-size: 18px;
		font-weight: 700;
		letter-spacing: -0.01em;
	}

	.brand-sub {
		font-size: 12px;
		color: var(--ink-secondary);
	}

	.theme-btn {
		width: 34px;
		height: 34px;
		padding: 0;
		border: 1px solid transparent;
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--ink-secondary);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		flex-shrink: 0;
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

	@media (max-width: 480px) {
		.auth-card {
			padding: 24px 20px 22px;
			border-radius: 18px;
		}
	}
</style>
