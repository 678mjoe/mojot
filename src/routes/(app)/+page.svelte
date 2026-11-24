<script lang="ts">
	import { onMount } from 'svelte';
	import { setCurrentActivity } from '$lib/client/presence';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	onMount(() => {
		setCurrentActivity({
			activityType: 'browsing',
			currentDeckId: null,
			currentDetail: '查看学习总览'
		});
	});

	function fmtMinutes(sec: number): string {
		if (sec < 60) return `${sec} 秒`;
		const h = Math.floor(sec / 3600);
		const m = Math.floor((sec % 3600) / 60);
		return h > 0 ? `${h} 小时 ${m} 分钟` : `${m} 分钟`;
	}

	function pct(part: number, total: number): number {
		if (!total) return 0;
		return Math.min(100, Math.round((part / total) * 100));
	}
</script>

<svelte:head>
	<title>词库总览 · Vocab Studio</title>
</svelte:head>

<div class="hero-row">
	<div>
		<h1>你好，{data.user.displayName}</h1>
	</div>
	<div class="today-pill card">
		<div class="today-stat">
			<span class="label">今日专注</span>
			<strong class="tabular">{fmtMinutes(data.todayStats.activeSeconds)}</strong>
		</div>
		<div class="today-stat">
			<span class="label">今日扫词</span>
			<strong class="tabular">{data.todayStats.screenedDelta} 词</strong>
		</div>
		<div class="today-stat">
			<span class="label">今日掌握</span>
			<strong class="tabular">{data.todayStats.masteredDelta} 词</strong>
		</div>
	</div>
</div>

<div class="layout-grid">
	<section class="decks-col">
		{#if data.deckCards.length === 0}
			<div class="card empty-box">
				<h3>暂无词库</h3>
				<p class="muted">请先在管理后台或通过命令行导入词库。</p>
			</div>
		{:else}
			{#each data.deckCards as item, idx}
				{@const totalWords = item.deck.wordCount ?? 0}
				{@const screenPct = pct(item.state.round1Cursor, totalWords)}
				{@const masterPct = pct(item.masteredCount, item.totalFlagged)}
				<article class="card card-hover stagger-item deck-card" style:--i={idx}>
					<div class="deck-top">
						<div>
							<div class="deck-badges">
								<span class="badge badge-sage">{item.deck.exam}</span>
								<span class="badge tabular">{totalWords} 词</span>
							</div>
							<h2>{item.deck.title}</h2>
							<p class="muted">{item.deck.description}</p>
						</div>
					</div>

					<div class="progress-grid">
						<div class="prog-block">
							<div class="prog-head">
								<span>扫词进度</span>
								<span class="tabular">{item.state.round1Cursor} / {totalWords} ({screenPct}%)</span>
							</div>
							<div class="progress-track">
								<div class="progress-fill" style:width={`${screenPct}%`}></div>
							</div>
						</div>

						<div class="prog-block">
							<div class="prog-head">
								<span>掌握进度</span>
								<span class="tabular">{item.masteredCount} / {item.totalFlagged} ({masterPct}%)</span>
							</div>
							<div class="progress-track">
								<div class="progress-fill progress-fill-moss" style:width={`${masterPct}%`}></div>
							</div>
							<div class="status-pills">
								<span class="badge badge-clay tabular">待掌握 {item.unknownCount}</span>
								<span class="badge badge-sage tabular">可复扫 {item.sweepReadyCount}</span>
								<span class="badge badge-ochre tabular">冷却中 {item.sweepCooldownCount}</span>
							</div>
						</div>
					</div>

					<div class="deck-actions">
						<a href={`/decks/${item.deck.id}/screen`} class="btn btn-primary">
							{item.state.round1Cursor > 0 && item.state.round1Cursor < totalWords
								? '继续扫词'
								: item.state.round1Cursor >= totalWords
									? '再扫一遍'
									: '开始扫词'}
						</a>
						<a href={`/decks/${item.deck.id}/sweep`} class="btn">
							复扫
							{#if item.sweepReadyCount > 0}
								<span class="badge badge-sage tabular">{item.sweepReadyCount}</span>
							{/if}
						</a>
						<a href={`/decks/${item.deck.id}/study`} class="btn">精学</a>
						<a href={`/decks/${item.deck.id}/unknowns`} class="btn btn-ghost">生词本</a>
					</div>
				</article>
			{/each}
		{/if}
	</section>

	<aside class="peers-col">
		<div class="card">
			<div class="peers-head">
				<h3>同学 · {data.totalPeers}</h3>
				<a href="/peers" class="muted-link">全部 →</a>
			</div>
			<div class="peers-list">
				{#each data.peersPreview as p}
					<div class="peer-row">
						<div class="peer-left">
							<span class="avatar" style:background={p.avatarColor}>
								{p.displayName.slice(0, 1).toUpperCase()}
							</span>
							<div>
								<div class="peer-name">
									<span class={`dot dot-${p.status}`}></span>
									<strong>{p.displayName}</strong>
								</div>
								<div class="peer-detail">
									{#if p.status === 'online'}
										{p.currentDetail || '学习中'}
									{:else if p.status === 'recent'}
										刚刚活跃
									{:else}
										离线
									{/if}
								</div>
							</div>
						</div>
						<div class="peer-right tabular">
							<div>{fmtMinutes(p.todaySeconds)}</div>
							<small>{p.streakDays} 天连续</small>
						</div>
					</div>
				{/each}
				{#if data.peersPreview.length === 0}
					<p class="muted" style="font-size: 13px;">暂无其他成员</p>
				{/if}
			</div>
		</div>
	</aside>
</div>

<style>
	.hero-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 18px;
		margin-bottom: 22px;
		flex-wrap: wrap;
	}

	h1 {
		margin: 0 0 6px;
		font-size: 25px;
	}

	.muted {
		margin: 0;
		color: var(--ink-secondary);
		font-size: 14px;
		max-width: 660px;
	}

	.today-pill {
		display: flex;
		gap: 18px;
		padding: 12px 18px;
	}

	.today-stat {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.today-stat .label {
		font-size: 12px;
		color: var(--ink-secondary);
	}

	.today-stat strong {
		font-size: 15px;
	}

	.layout-grid {
		display: grid;
		grid-template-columns: 1.65fr 1fr;
		gap: 20px;
		align-items: start;
	}

	.decks-col {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.deck-card {
		display: flex;
		flex-direction: column;
		gap: 18px;
	}

	.deck-badges {
		display: flex;
		gap: 6px;
		margin-bottom: 8px;
		flex-wrap: wrap;
	}

	.deck-card h2 {
		margin: 0 0 4px;
		font-size: 20px;
	}

	.progress-grid {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.prog-block {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.prog-head {
		display: flex;
		justify-content: space-between;
		font-size: 13px;
		color: var(--ink-secondary);
		gap: 10px;
		flex-wrap: wrap;
	}

	.status-pills {
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
		margin-top: 2px;
	}

	.deck-actions {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
		padding-top: 6px;
		border-top: 1px solid var(--border-color);
	}

	.peers-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 12px;
	}

	.peers-head h3 {
		margin: 0;
		font-size: 16px;
	}

	.muted-link {
		font-size: 13px;
		color: var(--ink-secondary);
	}

	.peers-list {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.peer-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 10px;
	}

	.peer-left {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.avatar {
		width: 32px;
		height: 32px;
		border-radius: 999px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		color: #ffffff;
		font-size: 13px;
		font-weight: 600;
		flex-shrink: 0;
	}

	.peer-name {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 14px;
	}

	.peer-detail {
		font-size: 12px;
		color: var(--ink-secondary);
	}

	.peer-right {
		text-align: right;
		font-size: 13px;
	}

	.peer-right small {
		color: var(--ink-muted);
		font-size: 11px;
	}

	.dot {
		width: 8px;
		height: 8px;
		border-radius: 999px;
		display: inline-block;
	}

	.dot-online {
		background: var(--accent-moss);
		animation: livePulse 2.4s ease-out infinite;
	}

	.dot-recent {
		background: var(--accent-ochre);
	}

	.dot-offline {
		background: var(--ink-muted);
	}

	@media (max-width: 900px) {
		.layout-grid {
			grid-template-columns: 1fr;
		}
	}

	@media (max-width: 600px) {
		.today-pill {
			width: 100%;
			justify-content: space-between;
			gap: 12px;
			padding: 12px 14px;
		}

		.deck-actions {
			display: grid;
			grid-template-columns: 1fr 1fr;
		}
	}
</style>
