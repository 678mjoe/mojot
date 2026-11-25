<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { fly } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { setCurrentActivity } from '$lib/client/presence';
	import OnboardingTour from '$lib/components/OnboardingTour.svelte';
	import { formatDuration } from '$lib/format';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	let showTour = $state(false);
	let greetingPrefix = $state('你好');
	let dateLabel = $state('');
	let selectedDeckId = $state<string | null>(null);
	let hoveredRing = $state<'screen' | 'master' | null>(null);
	let ringMounted = $state(false);
	let reducedMotion = false;
	let displayPctAnimated = $state(0);

	const R_OUT = 54;
	const C_OUT = 2 * Math.PI * R_OUT;
	const R_IN = 42;
	const C_IN = 2 * Math.PI * R_IN;

	function pct(part: number, total: number): number {
		if (!total) return 0;
		return Math.min(100, Math.round((part / total) * 100));
	}

	const activeItem = $derived.by(() => {
		if (data.deckCards.length === 0) return null;
		if (selectedDeckId) {
			const found = data.deckCards.find((d) => d.deck.id === selectedDeckId);
			if (found) return found;
		}
		const ready = data.deckCards.find(
			(d) => Boolean(d.state.round1CompletedAt) && d.sweepReadyCount > 0
		);
		if (ready) return ready;
		return [...data.deckCards].sort((a, b) => b.state.updatedAt - a.state.updatedAt)[0];
	});

	const otherDecks = $derived(
		activeItem ? data.deckCards.filter((d) => d.deck.id !== activeItem.deck.id) : []
	);

	const activeStats = $derived.by(() => {
		if (!activeItem) {
			return {
				totalWords: 0,
				screenPct: 0,
				masterPct: 0,
				round1Done: false,
				missionKey: 'screen' as 'sweep' | 'screen' | 'study',
				badge: '',
				headline: '',
				subline: '',
				cta: '',
				href: '/',
				accent: 'sage' as 'sage' | 'moss',
				ringFocus: 'screen' as 'screen' | 'master'
			};
		}

		const totalWords = activeItem.deck.wordCount ?? 0;
		const cursor = activeItem.state.round1Cursor;
		const round1Done = Boolean(activeItem.state.round1CompletedAt);
		const screenPct = pct(cursor, totalWords);
		const masterPct = pct(activeItem.masteredCount, activeItem.totalFlagged);
		const baseHref = `/decks/${activeItem.deck.id}`;

		if (round1Done && activeItem.sweepReadyCount > 0) {
			return {
				totalWords,
				screenPct,
				masterPct,
				round1Done,
				missionKey: 'sweep' as const,
				badge: '复扫就绪',
				headline: `${activeItem.sweepReadyCount} 词已可复扫`,
				subline: `${activeItem.deck.title} · 冷却已结束，趁热检验长期记忆`,
				cta: '开始复扫',
				href: `${baseHref}/sweep`,
				accent: 'moss' as const,
				ringFocus: 'master' as const
			};
		}

		if (!round1Done || cursor < totalWords) {
			return {
				totalWords,
				screenPct,
				masterPct,
				round1Done,
				missionKey: 'screen' as const,
				badge: `第 ${activeItem.state.screenRound} 遍扫词`,
				headline: activeItem.deck.title,
				subline: `已扫 ${cursor} / ${totalWords} 词 · 剩余 ${totalWords - cursor} 词待筛选`,
				cta: cursor > 0 ? '继续扫词' : '开始扫词',
				href: `${baseHref}/screen`,
				accent: 'sage' as const,
				ringFocus: 'screen' as const
			};
		}

		if (activeItem.unknownCount > 0) {
			return {
				totalWords,
				screenPct,
				masterPct,
				round1Done,
				missionKey: 'study' as const,
				badge: '精学巩固',
				headline: `${activeItem.unknownCount} 个生词待巩固`,
				subline: `${activeItem.deck.title} · 结合情景例句与自测加深记忆`,
				cta: '进入精学',
				href: `${baseHref}/study`,
				accent: 'sage' as const,
				ringFocus: 'master' as const
			};
		}

		return {
			totalWords,
			screenPct,
			masterPct,
			round1Done,
			missionKey: 'screen' as const,
			badge: '本遍已完成',
			headline: activeItem.deck.title,
			subline: `已扫完 ${totalWords} 词 · 可打乱开启下一遍`,
			cta: '再扫一遍',
			href: `${baseHref}/screen`,
			accent: 'sage' as const,
			ringFocus: 'screen' as const
		};
	});

	const activeRingMode = $derived(hoveredRing ?? activeStats.ringFocus);
	const targetRingPct = $derived(
		activeRingMode === 'master' ? activeStats.masterPct : activeStats.screenPct
	);
	const activeRingLabel = $derived(activeRingMode === 'master' ? '掌握' : '扫词');

	$effect(() => {
		const target = targetRingPct;
		if (typeof window === 'undefined' || reducedMotion) {
			displayPctAnimated = target;
			return;
		}
		const startVal = untrack(() => displayPctAnimated);
		if (startVal === target) return;
		const startTime = performance.now();
		const duration = 560;
		let rafId = 0;

		const tick = (now: number) => {
			const t = Math.min(1, (now - startTime) / duration);
			const eased = 1 - Math.pow(1 - t, 3);
			displayPctAnimated = Math.round(startVal + (target - startVal) * eased);
			if (t < 1) {
				rafId = requestAnimationFrame(tick);
			}
		};

		rafId = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(rafId);
	});

	function selectDeck(deckId: string) {
		selectedDeckId = deckId;
		hoveredRing = null;
		try {
			localStorage.setItem(`vocab-active-deck:${data.user.id}`, deckId);
		} catch {}
	}

	function closeTour() {
		showTour = false;
		try {
			localStorage.setItem(`vocab-onboarded:${data.user.id}`, '1');
		} catch {}
	}

	onMount(() => {
		setCurrentActivity({
			activityType: 'browsing',
			currentDeckId: null,
			currentDetail: '查看学习总览'
		});

		reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

		const now = new Date();
		const hour = now.getHours();
		greetingPrefix = hour < 12 ? '早上好' : hour < 18 ? '下午好' : '晚上好';
		const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
		dateLabel = `${now.getMonth() + 1}月${now.getDate()}日 周${weekdays[now.getDay()]}`;

		try {
			const savedDeckId = localStorage.getItem(`vocab-active-deck:${data.user.id}`);
			if (savedDeckId && data.deckCards.some((d) => d.deck.id === savedDeckId)) {
				selectedDeckId = savedDeckId;
			}
		} catch {}

		const ringTimer = window.setTimeout(() => {
			ringMounted = true;
		}, reducedMotion ? 0 : 90);

		const storageKey = `vocab-onboarded:${data.user.id}`;
		const isWelcome = page.url.searchParams.get('welcome') === '1';
		let hasSeen = false;
		try {
			hasSeen = localStorage.getItem(storageKey) === '1';
		} catch {}

		const hasNoProgress =
			data.todayStats.activeSeconds === 0 &&
			data.deckCards.every((d) => d.state.round1Cursor === 0 && d.totalFlagged === 0);

		if (isWelcome) {
			showTour = true;
			try {
				replaceState('/', {});
			} catch {
				window.history.replaceState(window.history.state, '', '/');
			}
		} else if (!hasSeen && hasNoProgress) {
			showTour = true;
		}

		return () => window.clearTimeout(ringTimer);
	});
</script>

<svelte:head>
	<title>词库总览 · Mojot</title>
</svelte:head>

<div class="home-canvas">
	<div class="top-meta-bar">
		<div class="meta-left">
			<span class="greeting-text">{greetingPrefix}，{data.user.displayName}</span>
			{#if dateLabel}
				<span class="sep-dot" aria-hidden="true"></span>
				<span class="meta-muted">{dateLabel}</span>
			{/if}
			{#if data.myStreakDays > 0}
				<span class="streak-chip tabular">连续 {data.myStreakDays} 天</span>
			{/if}
		</div>

		<div class="meta-right">
			<span class="telemetry tabular">
				专注 {formatDuration(data.todayStats.activeSeconds)} · 扫词 {data.todayStats.screenedDelta} · 掌握 {data.todayStats.masteredDelta}
			</span>
			<button type="button" class="tour-link" onclick={() => (showTour = true)}>
				<svg
					width="13"
					height="13"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.8"
					stroke-linecap="round"
					stroke-linejoin="round"
					aria-hidden="true"
				>
					<circle cx="12" cy="12" r="10" />
					<path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
					<path d="M12 17h.01" />
				</svg>
				<span>导览</span>
			</button>
		</div>
	</div>

	{#if activeItem}
		{@const outOffset = ringMounted ? C_OUT * (1 - activeStats.screenPct / 100) : C_OUT}
		{@const inOffset = ringMounted ? C_IN * (1 - activeStats.masterPct / 100) : C_IN}

		<section class="focus-stage-wrap">
			{#key activeItem.deck.id}
				<article
					class="focus-stage"
					class:accent-moss={activeStats.accent === 'moss'}
					in:fly={{ y: 12, duration: 260, easing: cubicOut }}
				>
					<div class="hero-body">
						<div class="hero-copy">
							<div class="mission-eyebrow">
								<span
									class="mission-pill"
									class:moss={activeStats.accent === 'moss'}
								>
									{#if activeItem.sweepReadyCount > 0}
										<span class="live-dot" aria-hidden="true"></span>
									{/if}
									<span>{activeStats.badge}</span>
								</span>
								<span class="exam-label">{activeItem.deck.exam}</span>
								<span class="sep-dot" aria-hidden="true"></span>
								<span class="exam-label tabular">{activeStats.totalWords} 词</span>
							</div>

							<h1 class="hero-headline">{activeStats.headline}</h1>
							<p class="hero-sub">{activeStats.subline}</p>

							<div class="hero-cta-row">
								<a
									href={activeStats.href}
									class="hero-cta"
									class:moss={activeStats.accent === 'moss'}
								>
									<span>{activeStats.cta}</span>
									<svg
										class="hero-arrow"
										width="16"
										height="16"
										viewBox="0 0 24 24"
										fill="none"
										stroke="currentColor"
										stroke-width="2.1"
										stroke-linecap="round"
										stroke-linejoin="round"
										aria-hidden="true"
									>
										<path d="M5 12h14" />
										<path d="m12 5 7 7-7 7" />
									</svg>
								</a>
							</div>
						</div>

						<div
							class="ring-stage"
							title={`扫词进度 ${activeStats.screenPct}% · 生词掌握 ${activeStats.masterPct}%`}
							aria-label={`扫词进度 ${activeStats.screenPct}%，掌握进度 ${activeStats.masterPct}%`}
						>
							<svg width="132" height="132" viewBox="0 0 132 132" class="dual-ring">
								<circle cx="66" cy="66" r={R_OUT} class="ring-track" stroke-width="6.5" />
								<circle
									cx="66"
									cy="66"
									r={R_OUT}
									class="ring-arc ring-sage"
									class:dimmed={hoveredRing === 'master'}
									class:focused={hoveredRing === 'screen'}
									stroke-width="6.5"
									stroke-dasharray={C_OUT}
									stroke-dashoffset={outOffset}
								/>
								<circle cx="66" cy="66" r={R_IN} class="ring-track" stroke-width="6.5" />
								<circle
									cx="66"
									cy="66"
									r={R_IN}
									class="ring-arc ring-moss"
									class:dimmed={hoveredRing === 'screen'}
									class:focused={hoveredRing === 'master'}
									stroke-width="6.5"
									stroke-dasharray={C_IN}
									stroke-dashoffset={inOffset}
								/>
							</svg>
							<div class="ring-readout">
								<strong class="tabular">{displayPctAnimated}%</strong>
								<span>{activeRingLabel}</span>
							</div>
						</div>
					</div>

					<nav class="hero-footer" aria-label="学习模块快捷入口">
						<a
							href={`/decks/${activeItem.deck.id}/screen`}
							class="dock-item"
							class:is-primary={activeStats.missionKey === 'screen'}
							onmouseenter={() => (hoveredRing = 'screen')}
							onmouseleave={() => (hoveredRing = null)}
						>
							<div class="dock-top">
								<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
									<path d="M3 7h18" />
									<path d="M3 12h12" />
									<path d="M3 17h15" />
								</svg>
								<span>扫词</span>
							</div>
							<small class="tabular">{activeItem.state.round1Cursor}/{activeStats.totalWords}</small>
						</a>

						<a
							href={`/decks/${activeItem.deck.id}/sweep`}
							class="dock-item"
							class:is-primary={activeStats.missionKey === 'sweep'}
							class:is-locked={!activeStats.round1Done}
							onmouseenter={() => (hoveredRing = 'master')}
							onmouseleave={() => (hoveredRing = null)}
						>
							<div class="dock-top">
								{#if activeStats.round1Done}
									<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
										<path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
										<path d="M3 3v5h5" />
									</svg>
								{:else}
									<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
										<rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
										<path d="M7 11V7a5 5 0 0 1 10 0v4" />
									</svg>
								{/if}
								<span>复扫</span>
							</div>
							{#if !activeStats.round1Done}
								<small>初筛后解锁</small>
							{:else}
								<small class="tabular" class:highlight={activeItem.sweepReadyCount > 0}>
									{activeItem.sweepReadyCount > 0
										? `${activeItem.sweepReadyCount} 可扫`
										: activeItem.sweepCooldownCount > 0
											? `${activeItem.sweepCooldownCount} 冷却`
											: '已清零'}
								</small>
							{/if}
						</a>

						<a
							href={`/decks/${activeItem.deck.id}/study`}
							class="dock-item"
							class:is-primary={activeStats.missionKey === 'study'}
							class:is-locked={!activeStats.round1Done}
							onmouseenter={() => (hoveredRing = 'master')}
							onmouseleave={() => (hoveredRing = null)}
						>
							<div class="dock-top">
								{#if activeStats.round1Done}
									<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
										<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
										<path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
									</svg>
								{:else}
									<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
										<rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
										<path d="M7 11V7a5 5 0 0 1 10 0v4" />
									</svg>
								{/if}
								<span>精学</span>
							</div>
							{#if !activeStats.round1Done}
								<small>初筛后分 Unit</small>
							{:else}
								<small class="tabular">{activeItem.unknownCount} 待学</small>
							{/if}
						</a>

						<a href={`/decks/${activeItem.deck.id}/unknowns`} class="dock-item">
							<div class="dock-top">
								<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
									<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
								</svg>
								<span>生词本</span>
							</div>
							<small class="tabular">{activeItem.totalFlagged} 词</small>
						</a>
					</nav>
				</article>
			{/key}
		</section>
	{:else}
		<section class="focus-stage-wrap">
			<div class="focus-stage empty-focus">
				<h1>暂无词库</h1>
				<p class="hero-sub">请先在管理后台或通过命令行导入词库。</p>
			</div>
		</section>
	{/if}

	<div class="lower-shelf" class:two-col={otherDecks.length > 0}>
		{#if otherDecks.length > 0}
			<section class="switcher-section" aria-label="切换词库">
				<div class="shelf-head">
					<span class="shelf-title">切换词库</span>
				</div>
				<div class="switcher-list" class:single-deck={otherDecks.length === 1}>
					{#each otherDecks as deckItem}
						{@const dTotal = deckItem.deck.wordCount ?? 0}
						{@const dScreenPct = pct(deckItem.state.round1Cursor, dTotal)}
						<button
							type="button"
							class="switcher-card"
							onclick={() => selectDeck(deckItem.deck.id)}
						>
							<div class="sw-top">
								<div class="sw-ident">
									<span class="badge badge-sage">{deckItem.deck.exam}</span>
									<strong class="sw-title">{deckItem.deck.title}</strong>
								</div>
								<div class="sw-meta">
									{#if deckItem.sweepReadyCount > 0}
										<span class="sw-ready tabular">{deckItem.sweepReadyCount} 可扫</span>
									{/if}
									<span class="sw-pct tabular">{dScreenPct}%</span>
									<span class="sw-arrow" aria-hidden="true">→</span>
								</div>
							</div>
							<div class="sw-sub tabular">
								已扫 {deckItem.state.round1Cursor} / {dTotal} 词 · 生词 {deckItem.totalFlagged} · 已掌握 {deckItem.masteredCount}
							</div>
							<div class="sw-bar">
								<div class="sw-bar-fill" style:width={`${dScreenPct}%`}></div>
							</div>
						</button>
					{/each}
				</div>
			</section>
		{/if}

		<section class="peers-section" aria-label="一起学习">
			<div class="shelf-head">
				<div class="peers-title">
					<span class="shelf-title">一起学习</span>
					{#if data.onlinePeersCount > 0}
						<span class="online-pill tabular">
							<span class="live-dot" aria-hidden="true"></span>
							{data.onlinePeersCount} 在线
						</span>
					{/if}
				</div>
				<a href="/peers" class="peers-all">全部 ({data.totalPeers}) →</a>
			</div>

			<div class="peers-card">
				{#if data.peersPreview.length > 0}
					<div class="peers-list" class:wide-list={otherDecks.length === 0}>
						{#each data.peersPreview.slice(0, 4) as p}
							<div class="peer-item">
								<div class="peer-left">
									<div class="chip-avatar-wrap">
										<span class="chip-avatar" style:background={p.avatarColor}>
											{p.displayName.slice(0, 1).toUpperCase()}
										</span>
										<span class={`chip-dot dot-${p.status}`} aria-hidden="true"></span>
									</div>
									<div class="peer-meta">
										<div class="chip-name">{p.displayName}</div>
										<div class="peer-status">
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
								<div class="chip-time tabular">{formatDuration(p.todaySeconds)}</div>
							</div>
						{/each}
					</div>
				{:else}
					<div class="meta-muted" style="padding: 10px 8px; font-size: 13px;">暂无其他成员</div>
				{/if}
			</div>
		</section>
	</div>
</div>

<OnboardingTour
	open={showTour}
	userName={data.user.displayName}
	minSweepHours={data.settings.minSweepIntervalHours}
	firstDeckId={activeItem?.deck.id ?? null}
	onClose={closeTour}
/>

<style>
	.home-canvas {
		max-width: 100%;
		margin: 0 auto;
	}

	/* Tier 1 — Whisper-Quiet Header Bar */
	.top-meta-bar {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
		margin-bottom: 18px;
		animation: tierFadeIn 0.24s var(--ease-out-expo) backwards;
	}

	.meta-left,
	.meta-right {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.greeting-text {
		font-size: 15px;
		font-weight: 600;
		color: var(--ink-primary);
		letter-spacing: -0.01em;
	}

	.meta-muted,
	.telemetry {
		font-size: 13px;
		color: var(--ink-muted);
	}

	.sep-dot {
		width: 3px;
		height: 3px;
		border-radius: 999px;
		background: var(--border-strong);
		display: inline-block;
	}

	.streak-chip {
		padding: 2px 8px;
		border-radius: 999px;
		font-size: 12px;
		font-weight: 500;
		background: var(--accent-ochre-soft);
		color: var(--accent-ochre-ink);
	}

	.tour-link {
		border: none;
		background: transparent;
		padding: 3px 8px;
		border-radius: 999px;
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-size: 12.5px;
		color: var(--ink-secondary);
		cursor: pointer;
		transition:
			background-color 0.16s var(--ease-smooth),
			color 0.16s var(--ease-smooth);
	}

	.tour-link:hover {
		background: var(--bg-subtle);
		color: var(--accent-sage);
	}

	/* Tier 2 — THE Hero Focus Stage */
	.focus-stage-wrap {
		animation: heroStageIn 0.44s var(--ease-out-expo) 60ms backwards;
	}

	.focus-stage {
		position: relative;
		overflow: hidden;
		border-radius: 22px;
		background: var(--bg-surface);
		border: 1px solid var(--border-color);
		box-shadow:
			0 14px 40px -16px rgba(15, 23, 42, 0.09),
			0 2px 6px -2px rgba(15, 23, 42, 0.04);
		padding: 34px 36px 24px;
		display: flex;
		flex-direction: column;
		gap: 28px;
	}

	:global([data-theme='dark']) .focus-stage {
		box-shadow: 0 16px 40px -16px rgba(0, 0, 0, 0.55);
	}

	.focus-stage::before {
		content: '';
		position: absolute;
		top: -90px;
		right: -60px;
		width: 340px;
		height: 340px;
		border-radius: 999px;
		background: radial-gradient(circle, rgba(74, 124, 137, 0.09) 0%, transparent 68%);
		pointer-events: none;
	}

	.focus-stage.accent-moss::before {
		background: radial-gradient(circle, rgba(75, 140, 112, 0.11) 0%, transparent 68%);
	}

	.empty-focus {
		text-align: center;
		padding: 52px 24px;
		gap: 8px;
	}

	.empty-focus h1 {
		margin: 0;
		font-size: 24px;
	}

	.hero-body {
		position: relative;
		z-index: 1;
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 28px;
	}

	.hero-copy {
		min-width: 0;
		flex: 1;
	}

	.mission-eyebrow {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 14px;
		flex-wrap: wrap;
	}

	.mission-pill {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 4px 11px;
		border-radius: 999px;
		font-size: 12px;
		font-weight: 600;
		background: var(--accent-sage-soft);
		color: var(--accent-sage-ink);
	}

	.mission-pill.moss {
		background: var(--accent-moss-soft);
		color: var(--accent-moss-ink);
	}

	.live-dot {
		width: 6.5px;
		height: 6.5px;
		border-radius: 999px;
		background: var(--accent-moss);
		display: inline-block;
		animation: livePulse 2.4s ease-out infinite;
	}

	.exam-label {
		font-size: 12.5px;
		color: var(--ink-muted);
	}

	.hero-headline {
		margin: 0 0 8px;
		font-size: clamp(28px, 4.2vw, 38px);
		font-weight: 700;
		letter-spacing: -0.035em;
		line-height: 1.15;
		color: var(--ink-primary);
	}

	.hero-sub {
		margin: 0;
		font-size: 14.5px;
		color: var(--ink-secondary);
		line-height: 1.55;
	}

	.hero-cta-row {
		margin-top: 24px;
		display: flex;
		align-items: center;
	}

	.hero-cta {
		position: relative;
		overflow: hidden;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding: 13px 26px;
		border-radius: 999px;
		background: var(--accent-sage);
		color: #ffffff;
		font-size: 15px;
		font-weight: 600;
		text-decoration: none;
		box-shadow: 0 6px 16px -6px rgba(74, 124, 137, 0.34);
		transition:
			background-color 0.18s var(--ease-smooth),
			transform 0.18s var(--ease-smooth),
			box-shadow 0.18s var(--ease-smooth);
	}

	.hero-cta.moss {
		background: var(--accent-moss);
		box-shadow: 0 6px 16px -6px rgba(75, 140, 112, 0.34);
	}

	:global([data-theme='dark']) .hero-cta {
		color: #0f1418;
	}

	:global([data-theme='dark']) .hero-cta,
	:global([data-theme='dark']) .hero-cta.moss {
		box-shadow: 0 6px 18px -6px rgba(0, 0, 0, 0.55);
	}

	.hero-cta::after {
		content: '';
		position: absolute;
		inset: 0;
		background: linear-gradient(
			110deg,
			transparent 20%,
			rgba(255, 255, 255, 0.28) 50%,
			transparent 80%
		);
		transform: translateX(-120%);
		transition: transform 0.6s var(--ease-out-expo);
		pointer-events: none;
	}

	.hero-cta:hover {
		text-decoration: none;
		background: var(--accent-sage-hover);
		transform: translateY(-1px);
		box-shadow: 0 10px 20px -6px rgba(74, 124, 137, 0.42);
	}

	.hero-cta.moss:hover {
		background: var(--accent-moss-hover);
		box-shadow: 0 10px 20px -6px rgba(75, 140, 112, 0.42);
	}

	:global([data-theme='dark']) .hero-cta:hover,
	:global([data-theme='dark']) .hero-cta.moss:hover {
		box-shadow: 0 10px 24px -6px rgba(0, 0, 0, 0.65);
	}

	.hero-cta:hover::after {
		transform: translateX(120%);
	}

	.hero-cta:active {
		transform: scale(0.985) translateY(0);
	}

	.hero-arrow {
		transition: transform 0.2s var(--ease-smooth);
	}

	.hero-cta:hover .hero-arrow {
		transform: translateX(4px);
	}

	/* Sculptural Dual Concentric Progress Ring */
	.ring-stage {
		position: relative;
		width: 132px;
		height: 132px;
		flex-shrink: 0;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.dual-ring {
		transform: rotate(-90deg);
		overflow: visible;
	}

	.ring-track {
		fill: none;
		stroke: var(--ring-track);
	}

	.ring-arc {
		fill: none;
		stroke-linecap: round;
		transition:
			stroke-dashoffset 0.9s var(--ease-out-expo),
			opacity 0.2s var(--ease-smooth),
			filter 0.2s var(--ease-smooth);
	}

	.ring-sage {
		stroke: var(--accent-sage);
	}

	.ring-moss {
		stroke: var(--accent-moss);
	}

	.ring-arc.dimmed {
		opacity: 0.28;
	}

	.ring-arc.focused {
		filter: drop-shadow(0 0 6px rgba(74, 124, 137, 0.25));
	}

	.ring-readout {
		position: absolute;
		display: flex;
		flex-direction: column;
		align-items: center;
		line-height: 1.1;
		text-align: center;
	}

	.ring-readout strong {
		font-size: 22px;
		font-weight: 700;
		color: var(--ink-primary);
		letter-spacing: -0.02em;
	}

	.ring-readout span {
		margin-top: 2px;
		font-size: 11px;
		color: var(--ink-muted);
	}

	/* Quiet Footer Action Strip */
	.hero-footer {
		position: relative;
		z-index: 1;
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 8px;
		padding-top: 18px;
		border-top: 1px solid var(--border-color);
	}

	.dock-item {
		display: flex;
		flex-direction: column;
		gap: 3px;
		padding: 8px 12px;
		border-radius: 10px;
		border: 1px solid transparent;
		color: var(--ink-secondary);
		text-decoration: none;
		transition:
			background-color 0.16s var(--ease-smooth),
			border-color 0.16s var(--ease-smooth),
			color 0.16s var(--ease-smooth);
	}

	.dock-item:hover {
		text-decoration: none;
		background: var(--bg-subtle);
		border-color: var(--border-color);
		color: var(--ink-primary);
	}

	.dock-item.is-primary {
		background: color-mix(in srgb, var(--accent-sage-soft) 55%, var(--bg-surface));
		border-color: color-mix(in srgb, var(--accent-sage) 26%, transparent);
		color: var(--ink-primary);
	}

	.dock-item.is-locked {
		opacity: 0.65;
	}

	.dock-item.is-locked:hover {
		opacity: 0.9;
	}

	.focus-stage.accent-moss .dock-item.is-primary {
		background: color-mix(in srgb, var(--accent-moss-soft) 55%, var(--bg-surface));
		border-color: color-mix(in srgb, var(--accent-moss) 26%, transparent);
	}

	.dock-top {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-size: 13px;
		font-weight: 550;
	}

	.dock-item.is-primary .dock-top::after {
		content: '';
		width: 5px;
		height: 5px;
		border-radius: 999px;
		background: var(--accent-sage);
		margin-left: auto;
	}

	.focus-stage.accent-moss .dock-item.is-primary .dock-top::after {
		background: var(--accent-moss);
	}

	.dock-item small {
		font-size: 11.5px;
		color: var(--ink-muted);
		padding-left: 20px;
	}

	.dock-item small.highlight {
		color: var(--accent-moss-ink);
		font-weight: 550;
	}

	/* Tier 3 — Quiet Supporting Shelf */
	.lower-shelf {
		margin-top: 38px;
		display: flex;
		flex-direction: column;
		gap: 28px;
		animation: tierFadeIn 0.36s var(--ease-out-expo) 200ms backwards;
	}

	.lower-shelf.two-col {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 28px;
		align-items: stretch;
	}

	.switcher-section,
	.peers-section {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}

	.shelf-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 10px;
		margin-bottom: 12px;
		min-height: 22px;
		padding: 0 2px;
	}

	.shelf-title {
		font-size: 13px;
		font-weight: 600;
		color: var(--ink-secondary);
		letter-spacing: -0.01em;
	}

	.switcher-list {
		display: flex;
		flex-direction: column;
		gap: 12px;
		min-width: 0;
		flex: 1;
	}

	.switcher-card {
		width: 100%;
		min-width: 0;
		text-align: left;
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 16px 18px;
		border-radius: 16px;
		border: 1px solid var(--border-color);
		background: var(--bg-surface);
		cursor: pointer;
		transition:
			border-color 0.16s var(--ease-smooth),
			box-shadow 0.16s var(--ease-smooth),
			transform 0.16s var(--ease-smooth);
	}

	.switcher-list.single-deck .switcher-card {
		flex: 1;
		justify-content: space-between;
	}

	.sw-sub {
		font-size: 12.5px;
		color: var(--ink-muted);
		line-height: 1.35;
	}

	.switcher-card:hover {
		border-color: var(--border-strong);
		box-shadow: var(--shadow-sm);
		transform: translateY(-1px);
	}

	.sw-top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		min-width: 0;
	}

	.sw-ident,
	.sw-meta {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}

	.sw-meta {
		flex-shrink: 0;
	}

	.sw-title {
		font-size: 14.5px;
		font-weight: 600;
		color: var(--ink-primary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.sw-ready {
		font-size: 11px;
		font-weight: 550;
		padding: 2px 8px;
		border-radius: 999px;
		background: var(--accent-moss-soft);
		color: var(--accent-moss-ink);
		flex-shrink: 0;
	}

	.sw-pct {
		font-size: 12.5px;
		font-weight: 500;
		color: var(--ink-muted);
	}

	.sw-arrow {
		font-size: 13px;
		color: var(--accent-sage);
		transition: transform 0.18s var(--ease-smooth);
	}

	.switcher-card:hover .sw-arrow {
		transform: translateX(3px);
	}

	.sw-bar {
		width: 100%;
		height: 3px;
		border-radius: 999px;
		background: var(--bg-subtle);
		overflow: hidden;
	}

	.sw-bar-fill {
		height: 100%;
		border-radius: 999px;
		background: var(--accent-sage);
		transition: width 0.55s var(--ease-out-expo);
	}

	/* Roomy Peers Presence Card */
	.peers-title {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.online-pill {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		padding: 2px 8px;
		border-radius: 999px;
		font-size: 11px;
		font-weight: 500;
		background: var(--accent-moss-soft);
		color: var(--accent-moss-ink);
	}

	.peers-all {
		font-size: 12.5px;
		color: var(--ink-muted);
	}

	.peers-all:hover {
		color: var(--accent-sage);
	}

	.peers-card {
		padding: 12px 14px;
		border-radius: 16px;
		border: 1px solid var(--border-color);
		background: var(--bg-surface);
		min-width: 0;
		flex: 1;
	}

	.peers-list {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 4px;
		min-width: 0;
	}

	.peers-list.wide-list {
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 6px;
	}

	.peer-item {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		padding: 9px 10px;
		border-radius: 12px;
		min-width: 0;
		transition: background-color 0.16s var(--ease-smooth);
	}

	.peer-item:hover {
		background: var(--bg-subtle);
	}

	.peer-left {
		display: flex;
		align-items: center;
		gap: 10px;
		min-width: 0;
	}

	.chip-avatar-wrap {
		position: relative;
		width: 30px;
		height: 30px;
		flex-shrink: 0;
	}

	.chip-avatar {
		width: 30px;
		height: 30px;
		border-radius: 999px;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		color: #ffffff;
		font-size: 12px;
		font-weight: 600;
	}

	.chip-dot {
		position: absolute;
		right: -1px;
		bottom: -1px;
		width: 9px;
		height: 9px;
		border-radius: 999px;
		border: 2px solid var(--bg-surface);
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

	.peer-meta {
		min-width: 0;
	}

	.chip-name {
		font-size: 13.5px;
		font-weight: 600;
		color: var(--ink-primary);
		line-height: 1.25;
	}

	.peer-status {
		font-size: 11.5px;
		color: var(--ink-muted);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		max-width: 100%;
	}

	.chip-time {
		font-size: 12px;
		font-weight: 500;
		color: var(--ink-secondary);
		flex-shrink: 0;
	}

	@keyframes tierFadeIn {
		from {
			opacity: 0;
			transform: translateY(6px);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	@keyframes heroStageIn {
		from {
			opacity: 0;
			transform: translateY(14px) scale(0.988);
		}
		to {
			opacity: 1;
			transform: none;
		}
	}

	@media (max-width: 720px) {
		.lower-shelf,
		.lower-shelf.two-col {
			margin-top: 30px;
			display: grid;
			grid-template-columns: minmax(0, 1fr);
			gap: 28px;
		}

		.peers-list.wide-list {
			grid-template-columns: minmax(0, 1fr);
		}
	}

	@media (pointer: coarse), (max-width: 720px) {
		.tour-link {
			min-height: 36px;
			padding: 6px 10px;
		}
	}

	@media (max-width: 640px) {
		.focus-stage {
			padding: 20px 18px 18px;
			border-radius: 18px;
			gap: 18px;
		}

		.hero-body {
			display: grid;
			grid-template-columns: minmax(0, 1fr) auto;
			column-gap: 14px;
			row-gap: 0;
			align-items: center;
		}

		.hero-copy {
			display: contents;
		}

		.mission-eyebrow {
			grid-column: 1;
			grid-row: 1;
			margin-bottom: 8px;
		}

		.hero-headline {
			grid-column: 1;
			grid-row: 2;
			font-size: 26px;
			margin-bottom: 4px;
			min-width: 0;
			overflow-wrap: anywhere;
		}

		.ring-stage {
			grid-column: 2;
			grid-row: 1 / span 2;
			width: 84px;
			height: 84px;
			align-self: center;
		}

		.dual-ring {
			width: 84px;
			height: 84px;
		}

		.ring-readout strong {
			font-size: 17px;
		}

		.hero-sub {
			grid-column: 1 / -1;
			grid-row: 3;
			margin-top: 8px;
		}

		.hero-cta-row {
			grid-column: 1 / -1;
			grid-row: 4;
			margin-top: 16px;
		}

		.hero-cta {
			width: 100%;
		}

		.hero-footer {
			grid-template-columns: repeat(2, 1fr);
			gap: 6px;
			padding-top: 14px;
		}

		.dock-item {
			padding: 8px 10px;
		}
	}
</style>
