<script lang="ts">
	import { page } from '$app/state';
	import type { LayoutData } from './$types';

	let { data, children }: { data: LayoutData; children: import('svelte').Snippet } = $props();

	function tabActive(suffix: string): boolean {
		const path = page.url.pathname;
		return path.includes(`/decks/${data.deck.id}/${suffix}`);
	}
</script>

<div class="deck-subnav">
	<div class="deck-meta">
		<a href="/" class="back-link">← 词库</a>
		<span class="sep">/</span>
		<span class="badge badge-sage">{data.deck.exam}</span>
		<strong>{data.deck.title}</strong>
	</div>
	<div class="deck-tabs">
		<a href={`/decks/${data.deck.id}/screen`} class="tab" class:active={tabActive('screen')}>
			扫词
		</a>
		<a
			href={`/decks/${data.deck.id}/sweep`}
			class="tab"
			class:active={tabActive('sweep')}
			class:is-locked={!data.round1Completed}
			title={data.round1Completed ? '生词复扫' : '完成第一遍全库扫词后解锁'}
		>
			<span>复扫</span>
			{#if !data.round1Completed}
				<svg
					class="tab-lock"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
					<path d="M7 11V7a5 5 0 0 1 10 0v4" />
				</svg>
			{/if}
		</a>
		<a
			href={`/decks/${data.deck.id}/study`}
			class="tab"
			class:active={tabActive('study')}
			class:is-locked={!data.round1Completed}
			title={data.round1Completed ? 'Unit 精学' : '完成第一遍全库扫词后划分 Unit'}
		>
			<span>精学</span>
			{#if !data.round1Completed}
				<svg
					class="tab-lock"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
					<path d="M7 11V7a5 5 0 0 1 10 0v4" />
				</svg>
			{/if}
		</a>
		<a href={`/decks/${data.deck.id}/unknowns`} class="tab" class:active={tabActive('unknowns')}>
			生词本
		</a>
	</div>
</div>

{#key page.url.pathname}
	<div class="page-enter">
		{@render children()}
	</div>
{/key}

<style>
	.deck-subnav {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 14px;
		padding-bottom: 14px;
		margin-bottom: 20px;
		border-bottom: 1px solid var(--border-color);
		flex-wrap: wrap;
	}

	.deck-meta {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.back-link {
		font-size: 13px;
		color: var(--ink-secondary);
	}

	.sep {
		color: var(--ink-muted);
	}

	.deck-tabs {
		display: flex;
		gap: 3px;
		padding: 3px;
		border-radius: var(--radius-sm);
		background: var(--bg-subtle);
		border: 1px solid var(--border-color);
		flex-wrap: wrap;
	}

	.tab {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 5px 12px;
		border-radius: calc(var(--radius-sm) - 2px);
		font-size: 13px;
		font-weight: 500;
		color: var(--ink-secondary);
		background: transparent;
		transition:
			background-color 0.16s var(--ease-smooth),
			color 0.16s var(--ease-smooth),
			box-shadow 0.16s var(--ease-smooth);
	}

	.tab.is-locked {
		color: var(--ink-muted);
	}

	.tab-lock {
		width: 11px;
		height: 11px;
		opacity: 0.78;
		flex-shrink: 0;
	}

	.tab:hover {
		text-decoration: none;
		color: var(--ink-primary);
	}

	.tab.active {
		background: var(--bg-surface);
		color: var(--ink-primary);
		box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08);
	}

	:global([data-theme='dark']) .tab.active {
		background: var(--bg-surface);
		color: var(--ink-primary);
		box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
	}

	@media (max-width: 720px) {
		.deck-subnav {
			flex-direction: column;
			align-items: stretch;
			gap: 10px;
			margin-bottom: 14px;
			padding-bottom: 10px;
		}

		.deck-meta {
			flex-wrap: nowrap;
			overflow: hidden;
			gap: 6px;
		}

		.back-link {
			white-space: nowrap;
			flex-shrink: 0;
		}

		.deck-meta strong {
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
			font-size: 14px;
		}

		.deck-tabs {
			flex-wrap: nowrap;
			overflow-x: auto;
			-webkit-overflow-scrolling: touch;
			scrollbar-width: none;
			gap: 6px;
			padding-bottom: 2px;
		}

		.deck-tabs::-webkit-scrollbar {
			display: none;
		}

		.tab {
			white-space: nowrap;
			flex-shrink: 0;
			padding: 7px 12px;
		}
	}
</style>
