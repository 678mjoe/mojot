<script lang="ts">
	import { onMount } from 'svelte';
	import { setCurrentActivity } from '$lib/client/presence';
	import { formatDuration } from '$lib/format';
	import type { PeerSummary } from '$lib/server/presence';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	let peers = $state<PeerSummary[]>([]);
	let lastRefreshText = $state('刚刚更新');
	let refreshing = $state(false);
	let refreshErr = $state('');

	$effect(() => {
		peers = data.peers;
	});

	function getLocalYmd(): string {
		const d = new Date();
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	}

	async function refreshPeers(manual = false) {
		if (refreshing) return;
		refreshing = true;
		if (manual) refreshErr = '';
		try {
			const res = await fetch(`/api/peers?dateYmd=${encodeURIComponent(getLocalYmd())}`);
			if (!res.ok) {
				throw new Error('刷新同学动态失败，请稍后重试');
			}
			const json = (await res.json()) as { peers: PeerSummary[] };
			peers = json.peers;
			lastRefreshText = '已更新 ' + new Date().toLocaleTimeString('zh-CN', { hour12: false });
			refreshErr = '';
		} catch (e) {
			if (manual) {
				refreshErr = e instanceof Error ? e.message : '刷新失败，请检查网络连接';
			}
		} finally {
			refreshing = false;
		}
	}

	onMount(() => {
		setCurrentActivity({
			activityType: 'browsing',
			currentDeckId: null,
			currentDetail: '查看同学学习动态'
		});
		const timer = window.setInterval(() => refreshPeers(false), 30_000);
		return () => window.clearInterval(timer);
	});

	function fmtRelative(ts: number | null): string {
		if (!ts) return '尚未上线';
		const mins = Math.max(1, Math.floor((Date.now() - ts) / 60_000));
		if (mins < 60) return `${mins} 分钟前`;
		const hours = Math.floor(mins / 60);
		if (hours < 24) return `${hours} 小时前`;
		return `${Math.floor(hours / 24)} 天前`;
	}

	function pct(a: number, b: number): number {
		if (!b) return 0;
		return Math.min(100, Math.round((a / b) * 100));
	}
</script>

<svelte:head>
	<title>同学动态 · Mojot</title>
</svelte:head>

<div class="page-head">
	<h1>同学</h1>
	<div class="refresh-box">
		<span class="muted-sm">{lastRefreshText}</span>
		<button type="button" class="btn btn-sm" disabled={refreshing} onclick={() => refreshPeers(true)}>
			{refreshing ? '刷新中…' : '刷新'}
		</button>
	</div>
</div>

{#if refreshErr}
	<div class="alert alert-error" style="margin-bottom: 16px;">{refreshErr}</div>
{/if}

<div class="peers-grid">
	{#each peers as peer, idx}
		<article class="card card-hover stagger-item peer-card" class:is-me={peer.userId === data.user.id} style:--i={idx}>
			<div class="peer-header">
				<div class="identity">
					<span class="avatar" style:background={peer.avatarColor}>
						{peer.displayName.slice(0, 1).toUpperCase()}
					</span>
					<div>
						<div class="name-line">
							<strong>{peer.displayName}</strong>
							<span class="mono username">@{peer.username}</span>
							{#if peer.userId === data.user.id}
								<span class="badge badge-sage">我</span>
							{/if}
						</div>
						<div class="status-line">
							<span class={`dot dot-${peer.status}`}></span>
							{#if peer.status === 'online'}
								<span class="status-online">在线 · {peer.currentDetail || '学习中'}</span>
							{:else if peer.status === 'recent'}
								<span>刚刚活跃（{fmtRelative(peer.lastSeenAt)}）</span>
							{:else}
								<span class="muted-sm">离线 · {fmtRelative(peer.lastSeenAt)}</span>
							{/if}
						</div>
					</div>
				</div>
			</div>

			<div class="time-row">
				<div class="time-metric">
					<span>今日学习</span>
					<strong class="tabular">{formatDuration(peer.todaySeconds)}</strong>
				</div>
				<div class="time-metric">
					<span>累计学习</span>
					<strong class="tabular">{formatDuration(peer.totalSeconds)}</strong>
				</div>
				<div class="time-metric">
					<span>连续打卡</span>
					<strong class="tabular">{peer.streakDays} 天</strong>
				</div>
			</div>

			<div class="decks-progress">
				{#each peer.decks as d}
					{@const sPct = pct(d.round1Cursor, d.wordCount)}
					{@const totalMarked = d.unknownCount + d.masteredCount}
					{@const mPct = pct(d.masteredCount, totalMarked)}
					<div class="deck-item">
						<div class="deck-title-row">
							<span>{d.exam} · {d.deckTitle}</span>
						</div>
						<div class="mini-prog">
							<div class="mini-head">
								<span>初筛</span>
								<span class="tabular">{d.round1Cursor}/{d.wordCount} ({sPct}%)</span>
							</div>
							<div class="progress-track">
								<div class="progress-fill" style:width={`${sPct}%`}></div>
							</div>
						</div>
						<div class="mini-prog">
							<div class="mini-head">
								<span>生词掌握</span>
								<span class="tabular">已掌握 {d.masteredCount} / 标红 {totalMarked} ({mPct}%)</span>
							</div>
							<div class="progress-track">
								<div class="progress-fill progress-fill-moss" style:width={`${mPct}%`}></div>
							</div>
						</div>
					</div>
				{/each}
			</div>
		</article>
	{/each}
</div>

<style>
	.page-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 16px;
		margin-bottom: 20px;
		flex-wrap: wrap;
	}

	h1 {
		margin: 0;
		font-size: 24px;
	}

	.muted-sm {
		font-size: 12px;
		color: var(--ink-muted);
	}

	.refresh-box {
		display: flex;
		align-items: center;
		gap: 10px;
	}

	.peers-grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(340px, 100%), 1fr));
		gap: 16px;
	}

	.peer-card {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.peer-card.is-me {
		border-color: var(--accent-sage);
	}

	.identity {
		display: flex;
		align-items: center;
		gap: 12px;
	}

	.avatar {
		width: 40px;
		height: 40px;
		border-radius: 999px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		color: #ffffff;
		font-size: 16px;
		font-weight: 600;
		flex-shrink: 0;
	}

	.name-line {
		display: flex;
		align-items: center;
		gap: 6px;
		flex-wrap: wrap;
	}

	.username {
		font-size: 12px;
		color: var(--ink-muted);
	}

	.status-line {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 12px;
		color: var(--ink-secondary);
		margin-top: 2px;
	}

	.status-online {
		color: var(--accent-moss-ink);
		font-weight: 500;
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

	.time-row {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 8px;
		padding: 10px;
		border-radius: var(--radius-sm);
		background: var(--bg-subtle);
	}

	.time-metric {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.time-metric span {
		font-size: 11px;
		color: var(--ink-secondary);
	}

	.time-metric strong {
		font-size: 14px;
	}

	.decks-progress {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.deck-item {
		display: flex;
		flex-direction: column;
		gap: 6px;
		padding-top: 10px;
		border-top: 1px solid var(--border-color);
	}

	.deck-title-row {
		font-size: 13px;
		font-weight: 600;
	}

	.mini-prog {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.mini-head {
		display: flex;
		justify-content: space-between;
		font-size: 12px;
		color: var(--ink-secondary);
	}
</style>
