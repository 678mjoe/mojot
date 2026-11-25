<script lang="ts">
	import { onDestroy } from 'svelte';
	import { speakWord } from '$lib/client/speech';

	interface Props {
		word: string;
		accent?: 'en-US' | 'en-GB';
		variant?: 'icon' | 'pill';
		label?: string;
		shortcut?: string;
		title?: string;
		stopPropagation?: boolean;
	}

	let {
		word,
		accent = 'en-US',
		variant = 'icon',
		label = '发音',
		shortcut,
		title,
		stopPropagation = false
	}: Props = $props();

	let speaking = $state(false);
	let resetTimer: ReturnType<typeof setTimeout> | null = null;

	const computedTitle = $derived(title ?? (shortcut ? `${label} (${shortcut})` : '朗读发音'));

	function clearResetTimer() {
		if (resetTimer !== null) {
			clearTimeout(resetTimer);
			resetTimer = null;
		}
	}

	function finishSpeaking() {
		clearResetTimer();
		speaking = false;
	}

	function handleClick(e: MouseEvent) {
		if (stopPropagation) {
			e.stopPropagation();
		}
		(e.currentTarget as HTMLButtonElement).blur();
		clearResetTimer();
		speaking = true;
		resetTimer = setTimeout(finishSpeaking, 1400);
		speakWord(word, accent, finishSpeaking);
	}

	onDestroy(clearResetTimer);
</script>

<button
	type="button"
	class="speak-btn {variant}"
	class:speaking
	onclick={handleClick}
	title={computedTitle}
	aria-label={computedTitle}
>
	<svg
		width="15"
		height="15"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="1.75"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
	>
		<path d="M11 5L6 9H3a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h3l5 4V5z" />
		<path class="wave wave-1" d="M15.54 8.46a5 5 0 0 1 0 7.07" />
		<path class="wave wave-2" d="M18.36 5.64a9 9 0 0 1 0 12.72" />
	</svg>
	{#if variant === 'pill'}
		<span class="speak-label">{label}</span>
		{#if shortcut}
			<span class="speak-key">{shortcut}</span>
		{/if}
	{/if}
</button>

<style>
	.speak-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
		cursor: pointer;
		transition:
			background-color 0.15s ease,
			border-color 0.15s ease,
			color 0.15s ease,
			transform 0.08s ease;
	}

	.speak-btn:active {
		transform: translateY(1px);
	}

	.speak-btn.icon {
		width: 34px;
		height: 34px;
		padding: 0;
		border-radius: var(--radius-sm);
		border: 1px solid transparent;
		background: transparent;
		color: var(--ink-muted);
	}

	.speak-btn.icon:hover,
	.speak-btn.icon:focus-visible {
		background: var(--accent-sage-soft);
		color: var(--accent-sage);
		outline: none;
	}

	.speak-btn.icon.speaking {
		background: var(--accent-sage-soft);
		border-color: var(--accent-sage-soft);
		color: var(--accent-sage);
	}

	.speak-btn.pill {
		gap: 6px;
		padding: 5px 11px;
		border-radius: 999px;
		border: 1px solid var(--border-color);
		background: var(--bg-surface);
		color: var(--ink-secondary);
		font-size: 13px;
		font-weight: 500;
		line-height: 1.2;
	}

	.speak-btn.pill:hover,
	.speak-btn.pill:focus-visible {
		border-color: var(--border-strong);
		background: var(--accent-sage-soft);
		color: var(--accent-sage-ink);
		outline: none;
	}

	.speak-btn.pill.speaking {
		border-color: var(--accent-sage);
		background: var(--accent-sage-soft);
		color: var(--accent-sage-ink);
	}

	.speak-key {
		font-family: var(--font-mono);
		font-size: 11px;
		line-height: 1;
		padding: 2px 5px;
		border-radius: 4px;
		background: var(--bg-subtle);
		border: 1px solid var(--border-color);
		color: var(--ink-muted);
		transition:
			border-color 0.15s ease,
			color 0.15s ease;
	}

	.speak-btn.pill:hover .speak-key,
	.speak-btn.pill:focus-visible .speak-key,
	.speak-btn.pill.speaking .speak-key {
		border-color: var(--accent-sage);
		color: var(--accent-sage-ink);
	}

	.speak-btn.speaking .wave-1 {
		animation: wavePulse 0.9s ease-in-out infinite;
	}

	.speak-btn.speaking .wave-2 {
		animation: wavePulse 0.9s ease-in-out 0.18s infinite;
	}

	@keyframes wavePulse {
		0%,
		100% {
			opacity: 1;
		}
		50% {
			opacity: 0.35;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.speak-btn.speaking .wave-1,
		.speak-btn.speaking .wave-2 {
			animation: none;
		}
	}

	@media (hover: none) and (pointer: coarse), (max-width: 720px) {
		.speak-key {
			display: none;
		}
	}

	@media (pointer: coarse), (max-width: 720px) {
		.speak-btn.icon {
			width: 40px;
			height: 40px;
		}

		.speak-btn.pill {
			min-height: 36px;
			padding: 6px 12px;
		}
	}
</style>
