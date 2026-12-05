<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { fly } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { goto, invalidate } from '$app/navigation';
	import { setCurrentActivity } from '$lib/client/presence';
	import { speakWord } from '$lib/client/speech';
	import { createHorizontalSwipe } from '$lib/client/swipe';
	import SpeakButton from '$lib/components/SpeakButton.svelte';
	import { randomShuffle } from '$lib/shuffle';
	import type { WordEntry, WordProgressRecord } from '$lib/types';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	let now = $state(Date.now());
	let peekBrief = $state(false);
	let vKeyHeld = $state(false);
	let maskBrief = $state(true);
	let noticeMsg = $state('');
	let errorMsg = $state('');
	let submitting = $state(false);
	let progressList = $state<WordProgressRecord[]>([]);
	let sessionOrder = $state<string[]>([]);
	let swipeX = $state(0);

	const sweepSwipe = createHorizontalSwipe({
		onOffset: (dx) => {
			swipeX = dx;
		},
		onSwipeLeft: () => {
			if (currentItem) submitSweep(currentItem.word.id, false);
		},
		onSwipeRight: () => {
			if (currentItem) submitSweep(currentItem.word.id, true);
		}
	});

	$effect(() => {
		progressList = data.progressList;
		now = data.serverNow;
	});

	onMount(() => {
		setCurrentActivity({
			activityType: 'sweeping',
			currentDeckId: data.deck.id,
			currentDetail: `生词复扫 ${data.deck.exam}`
		});
		const timer = window.setInterval(() => {
			now = Date.now();
		}, 15_000);
		return () => window.clearInterval(timer);
	});

	const wordMap = $derived(new Map(data.words.map((w) => [w.id, w])));
	const round1Completed = $derived(Boolean(data.deckState.round1CompletedAt));
	const screenPct = $derived(
		data.deck.wordCount
			? Math.min(100, Math.round((data.deckState.round1Cursor / data.deck.wordCount) * 100))
			: 0
	);

	const unknownItems = $derived(
		progressList
			.filter((p) => p.status === 'unknown')
			.map((p) => ({ progress: p, word: wordMap.get(p.wordId) }))
			.filter((x): x is { progress: WordProgressRecord; word: WordEntry } => Boolean(x.word))
	);

	const readyItemsMap = $derived(
		new Map(
			unknownItems
				.filter((item) => now - item.progress.lastSweepAt >= data.minSweepIntervalMs)
				.map((item) => [item.word.id, item])
		)
	);

	$effect(() => {
		const readyIds = Array.from(readyItemsMap.keys());
		untrack(() => {
			const kept = sessionOrder.filter((id) => readyItemsMap.has(id));
			const keptSet = new Set(kept);
			const newIds = readyIds.filter((id) => !keptSet.has(id));
			if (newIds.length > 0 || kept.length !== sessionOrder.length) {
				sessionOrder = newIds.length > 0 ? [...kept, ...randomShuffle(newIds)] : kept;
			}
		});
	});

	const readyQueue = $derived(
		sessionOrder
			.map((id) => readyItemsMap.get(id))
			.filter((x): x is { progress: WordProgressRecord; word: WordEntry } => Boolean(x))
	);

	function reshuffleReadyQueue() {
		sessionOrder = randomShuffle(Array.from(readyItemsMap.keys()));
		peekBrief = false;
		vKeyHeld = false;
		noticeMsg = '已重新随机打乱当前可复扫队列。';
	}

	const cooldownItems = $derived(
		unknownItems
			.filter((item) => now - item.progress.lastSweepAt < data.minSweepIntervalMs)
			.sort((a, b) => a.progress.lastSweepAt - b.progress.lastSweepAt)
	);

	const masteredCount = $derived(progressList.filter((p) => p.status === 'mastered').length);
	const currentItem = $derived(readyQueue[0] ?? null);

	function formatRemaining(lastSweepAt: number): string {
		const remain = Math.max(0, lastSweepAt + data.minSweepIntervalMs - now);
		const totalMins = Math.ceil(remain / 60_000);
		const h = Math.floor(totalMins / 60);
		const m = totalMins % 60;
		if (h > 0) return `${h} 小时 ${m} 分钟后可扫`;
		return `${m} 分钟后可扫`;
	}

	function getLocalDateYmd(): string {
		const d = new Date();
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	}

	async function submitSweep(wordId: string, pass: boolean) {
		if (submitting) return;
		submitting = true;
		noticeMsg = '';
		errorMsg = '';

		try {
			const res = await fetch('/api/progress', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					action: pass ? 'sweep_pass' : 'sweep_fail',
					deckId: data.deck.id,
					wordId,
					dateYmd: getLocalDateYmd()
				})
			});
			const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
			if (!res.ok) {
				if (res.status === 409 && json.error === 'round1_incomplete') {
					errorMsg = '请先完成第一遍全库扫词后再开启复扫。';
				} else if (res.status === 409) {
					errorMsg = '该词尚在扫词冷却期内，请等待冷却结束后再复扫。';
				} else {
					errorMsg = String(json.error || '提交失败');
				}
				await invalidate('vocab:deck-progress');
				return;
			}

			const wordText = wordMap.get(wordId)?.word || wordId;
			const nextStatus = json.status === 'mastered' ? 'mastered' : 'unknown';
			const nextStreak = Number(json.knownStreak ?? 0);
			const nextSweepAt = Number(json.lastSweepAt ?? Date.now());

			progressList = progressList.map((p) =>
				p.wordId === wordId
					? {
							...p,
							status: nextStatus,
							knownStreak: nextStreak,
							lastSweepAt: nextSweepAt,
							masteredAt: nextStatus === 'mastered' ? nextSweepAt : null
						}
					: p
			);
			peekBrief = false;
			vKeyHeld = false;

			if (json.masteredNow) {
				noticeMsg = `「${wordText}」已连续 3 次间隔复扫认识，正式晋升为「已掌握」！`;
			} else if (pass) {
				noticeMsg = `「${wordText}」复扫认识（连击 ${nextStreak}/3），进入 ${data.minSweepIntervalHours} 小时冷却。`;
			} else {
				noticeMsg = `「${wordText}」已重置连击为 0/3，建议稍后在动态 Unit 中结合例句精学。`;
			}
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : '网络请求失败';
		} finally {
			submitting = false;
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.metaKey || e.ctrlKey || e.altKey) return;
		const target = e.target as HTMLElement | null;
		const tag = target?.tagName;
		if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
			return;
		}

		if (!round1Completed) {
			if (!e.repeat && e.key === 'Enter' && tag !== 'A' && tag !== 'BUTTON') {
				e.preventDefault();
				goto(`/decks/${data.deck.id}/screen`);
			}
			return;
		}

		if (!e.repeat && (e.key === 'm' || e.key === 'M')) {
			e.preventDefault();
			maskBrief = !maskBrief;
			peekBrief = false;
			vKeyHeld = false;
			return;
		}

		if (!e.repeat && (e.key === 'r' || e.key === 'R') && readyQueue.length >= 2) {
			e.preventDefault();
			reshuffleReadyQueue();
			return;
		}

		if (!currentItem) {
			if (!e.repeat && e.key === 'Enter' && tag !== 'A' && tag !== 'BUTTON') {
				e.preventDefault();
				goto(
					cooldownItems.length > 0
						? `/decks/${data.deck.id}/study`
						: `/decks/${data.deck.id}/screen`
				);
			}
			return;
		}

		if (e.key === 'v' || e.key === 'V') {
			e.preventDefault();
			vKeyHeld = true;
			return;
		}
		if (e.repeat) return;

		if (e.key === ' ') {
			e.preventDefault();
			peekBrief = !peekBrief;
		} else if (e.key === 'ArrowRight' || e.key === '2') {
			e.preventDefault();
			submitSweep(currentItem.word.id, true);
		} else if (e.key === 'ArrowLeft' || e.key === '1') {
			e.preventDefault();
			submitSweep(currentItem.word.id, false);
		} else if (e.key === 'p' || e.key === 'P') {
			e.preventDefault();
			speakWord(currentItem.word.word, data.user.speechAccent);
		}
	}

	function handleKeyup(e: KeyboardEvent) {
		if (e.key === 'v' || e.key === 'V' || e.code === 'KeyV') {
			vKeyHeld = false;
		}
	}
</script>

<svelte:window
	onkeydown={handleKeydown}
	onkeyup={handleKeyup}
	onblur={() => {
		vKeyHeld = false;
		sweepSwipe.reset();
	}}
/>

<svelte:head>
	<title>纯净生词复扫 · {data.deck.title} · Mojot</title>
</svelte:head>

<div class="sweep-shell">

{#if !round1Completed}
	<div class="card locked-stage">
		<div class="locked-pill">
			<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
				<path d="M7 11V7a5 5 0 0 1 10 0v4" />
			</svg>
			<span>第一遍全扫完成后解锁</span>
		</div>
		<h1>完成第一遍全库扫词后开启复扫</h1>
		<p class="locked-desc">
			先扫完「{data.deck.title}」全部 {data.deck.wordCount} 词（当前已标红 {data.unknownCount} 个生词），再统一进入无干扰的间隔复扫巩固长期记忆。
		</p>
		<div class="locked-prog">
			<div class="locked-prog-head tabular">
				<span>第一遍扫词进度</span>
				<span>{data.deckState.round1Cursor} / {data.deck.wordCount} ({screenPct}%)</span>
			</div>
			<div class="progress-track">
				<div class="progress-fill" style:width={`${screenPct}%`}></div>
			</div>
		</div>
		<div class="locked-actions">
			<a href={`/decks/${data.deck.id}/screen`} class="btn btn-primary">
				{data.deckState.round1Cursor > 0 ? '继续第一遍扫词 →' : '开始第一遍扫词 →'}<span class="kbd-hint">{' '}(Enter)</span>
			</a>
			{#if data.unknownCount > 0}
				<a href={`/decks/${data.deck.id}/unknowns`} class="btn btn-sm">
					查看已标红生词 ({data.unknownCount})
				</a>
			{/if}
		</div>
	</div>
{:else}

<div class="head-card card">
	<div class="head-top">
		<div>
			<h1>生词复扫</h1>
			<p class="muted">
				冷却 {data.minSweepIntervalHours} 小时 · 连续 3 次认识即掌握
			</p>
		</div>
		<div style="display: flex; gap: 8px; flex-wrap: wrap;">
			<button
				type="button"
				class="btn btn-sm"
				disabled={readyQueue.length < 2}
				title="重新打乱队列 (R)"
				onclick={(e) => {
					(e.currentTarget as HTMLButtonElement).blur();
					reshuffleReadyQueue();
				}}
			>
				打乱<span class="kbd-hint">{' '}(R)</span>
			</button>
			<button
				type="button"
				class="btn btn-sm"
				class:btn-primary={maskBrief}
				title="切换遮挡/显示释义 (M)"
				onclick={(e) => {
					(e.currentTarget as HTMLButtonElement).blur();
					maskBrief = !maskBrief;
					peekBrief = false;
					vKeyHeld = false;
				}}
			>
				{maskBrief ? '遮挡释义' : '显示释义'}
			</button>
		</div>
	</div>

	<div class="stats-strip">
		<span class="badge badge-sage tabular">可复扫 {readyQueue.length}</span>
		<span class="badge badge-ochre tabular">冷却中 {cooldownItems.length}</span>
		<span class="badge badge-moss tabular">已掌握 {masteredCount}</span>
	</div>
</div>

{#if errorMsg}
	<div class="alert alert-error" style="margin-top: 14px;">{errorMsg}</div>
{/if}
{#if noticeMsg}
	<div class="alert alert-success" style="margin-top: 14px;">{noticeMsg}</div>
{/if}

{#if currentItem}
	{@const showBrief = !maskBrief || peekBrief || vKeyHeld}
	<div class="sweep-stage" class:has-cooldown={cooldownItems.length > 0}>
		{#key currentItem.word.id}
			<div
				class="card sweep-card"
				role="region"
				aria-label="生词复扫卡片（可左右滑动判定）"
				class:swiping={swipeX !== 0}
				class:swipe-left={swipeX <= -28}
				class:swipe-right={swipeX >= 28}
				style:transform={swipeX !== 0 ? `translateX(${swipeX}px)` : undefined}
				in:fly={{ y: 10, duration: 220, easing: cubicOut }}
				onpointerdown={sweepSwipe.onPointerDown}
				onpointermove={sweepSwipe.onPointerMove}
				onpointerup={sweepSwipe.onPointerEnd}
				onpointercancel={sweepSwipe.onPointerEnd}
			>
				<div class="sweep-meta">
					<div class="streak-dots" title={`连击 ${currentItem.progress.knownStreak}/3`}>
						{#each [0, 1, 2] as step}
							<span class="streak-dot" class:filled={step < currentItem.progress.knownStreak}></span>
						{/each}
						<span class="tabular streak-label">连击 {currentItem.progress.knownStreak}/3</span>
					</div>

					<SpeakButton word={currentItem.word.word} accent={data.user.speechAccent} variant="pill" shortcut="P" />
				</div>

				<div class="sweep-center">
					<div class="sweep-word">{currentItem.word.word}</div>
					<div class="mono sweep-phonetic">{currentItem.word.phonetic}</div>

					<button
						type="button"
						class="brief-reveal"
						class:masked={!showBrief}
						onclick={() => (peekBrief = !peekBrief)}
					>
						{#if showBrief}
							{currentItem.word.brief}
						{:else}
							<span class="kbd-hint">Space /{' '}</span>点击查看释义
						{/if}
					</button>
				</div>
			</div>
		{/key}

		<div class="sweep-actions">
			<button
				type="button"
				class="btn btn-clay-soft action-pill"
				disabled={submitting}
				onclick={() => submitSweep(currentItem.word.id, false)}
			>
				← 不会<span class="kbd-hint">{' '}(1)</span>
			</button>
			<button
				type="button"
				class="btn btn-primary action-pill"
				disabled={submitting}
				onclick={() => submitSweep(currentItem.word.id, true)}
			>
				认识 →<span class="kbd-hint">{' '}(2)</span>
			</button>
		</div>
	</div>
{:else}
	<div class="card empty-sweep">
		<h3>暂无可复扫生词</h3>
		<p class="muted">
			{#if cooldownItems.length > 0}
				还有 <strong>{cooldownItems.length}</strong> 词冷却中，可先前往
				<a href={`/decks/${data.deck.id}/study`}>Unit 精学</a> 复习。
			{:else if unknownItems.length === 0}
				暂无待复习生词，可前往 <a href={`/decks/${data.deck.id}/screen`}>扫词</a> 筛选或查看 <a href={`/decks/${data.deck.id}/unknowns`}>生词本</a>。
			{/if}
		</p>
	</div>
{/if}

{#if cooldownItems.length > 0}
	<section class="card cooldown-box" class:has-dock={Boolean(currentItem)}>
		<div class="cooldown-head">
			<h2>冷却中（{cooldownItems.length} 词）</h2>
			<span class="muted-sm">满 {data.minSweepIntervalHours} 小时后自动加入复扫</span>
		</div>
		<div class="cooldown-list">
			{#each cooldownItems as item}
				<div class="cooldown-row">
					<div class="cd-left">
						<strong>{item.word.word}</strong>
						<span class="mono muted-sm">{item.word.phonetic}</span>
						<span class="badge tabular">连击 {item.progress.knownStreak}/3</span>
					</div>
					<div class="cd-right">
						<span class="badge badge-ochre tabular">{formatRemaining(item.progress.lastSweepAt)}</span>
					</div>
				</div>
			{/each}
		</div>
	</section>
{/if}
{/if}
</div>

<style>
	.sweep-shell {
		max-width: var(--stage-max);
		margin: 0 auto;
		width: 100%;
	}
	.head-card {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.head-top {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
		gap: 14px;
		flex-wrap: wrap;
	}

	h1 {
		margin: 0 0 4px;
		font-size: 21px;
	}

	h2 {
		margin: 0;
		font-size: 16px;
	}

	.muted {
		margin: 0;
		font-size: 13px;
		color: var(--ink-secondary);
		max-width: 720px;
	}

	.muted-sm {
		font-size: 12px;
		color: var(--ink-muted);
	}

	.stats-strip {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
	}

	.sweep-stage {
		margin-top: 20px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 14px;
	}

	.sweep-card {
		width: 100%;
		max-width: 100%;
		padding: 28px;
		display: flex;
		flex-direction: column;
		gap: 24px;
		touch-action: pan-y;
		transition:
			transform 0.18s ease,
			border-color 0.15s ease;
	}

	.sweep-card.swiping {
		transition: border-color 0.12s ease;
	}

	.sweep-card.swipe-left {
		border-color: var(--accent-clay);
	}

	.sweep-card.swipe-right {
		border-color: var(--accent-sage);
	}

	.sweep-meta {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}

	.streak-dots {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.streak-dot {
		width: 10px;
		height: 10px;
		border-radius: 999px;
		border: 1.5px solid var(--accent-sage);
		background: transparent;
		transition: background-color 0.2s var(--ease-smooth);
	}

	.streak-dot.filled {
		background: var(--accent-sage);
		animation: popSoft 0.26s var(--ease-spring);
	}

	.streak-label {
		font-size: 12px;
		color: var(--ink-secondary);
		margin-left: 4px;
	}

	.sweep-center {
		text-align: center;
		padding: 16px 8px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 10px;
	}

	.sweep-word {
		font-size: clamp(30px, 8.5vw, 40px);
		font-weight: 700;
		letter-spacing: -0.02em;
		overflow-wrap: anywhere;
	}

	.sweep-phonetic {
		font-size: 16px;
		color: var(--ink-secondary);
	}

	.brief-reveal {
		margin-top: 14px;
		padding: 12px 20px;
		border-radius: var(--radius-md);
		border: 1px solid transparent;
		background: transparent;
		color: var(--ink-primary);
		font-size: 16.5px;
		line-height: 1.5;
		cursor: pointer;
		min-width: min(260px, 100%);
		max-width: 100%;
		transition:
			background-color 0.16s var(--ease-smooth),
			border-color 0.16s var(--ease-smooth),
			color 0.16s var(--ease-smooth);
	}

	.brief-reveal:hover:not(.masked) {
		background: var(--bg-subtle);
	}

	.brief-reveal.masked {
		border: 1px dashed var(--border-strong);
		background: var(--bg-subtle);
		font-size: 13px;
		color: var(--ink-muted);
	}

	.brief-reveal.masked:hover {
		border-color: var(--accent-sage);
		color: var(--ink-secondary);
	}

	.sweep-actions {
		width: 100%;
		max-width: 100%;
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 14px;
		flex-wrap: wrap;
	}

	.sweep-actions .action-pill {
		min-width: 156px;
		min-height: 44px;
		padding: 10px 22px;
		border-radius: 999px;
		font-weight: 600;
	}

	.empty-sweep {
		margin-top: 20px;
		text-align: center;
		padding: 36px 20px;
	}

	.empty-sweep h3 {
		margin: 0 0 8px;
	}

	.locked-stage {
		padding: 28px 26px;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 14px;
	}

	.locked-pill {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 4px 10px;
		border-radius: 999px;
		font-size: 12px;
		font-weight: 500;
		background: var(--bg-subtle);
		border: 1px solid var(--border-color);
		color: var(--ink-secondary);
	}

	.locked-stage h1 {
		margin: 0;
		font-size: 21px;
	}

	.locked-desc {
		margin: 0;
		font-size: 14px;
		line-height: 1.6;
		color: var(--ink-secondary);
	}

	.locked-prog {
		width: 100%;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.locked-prog-head {
		display: flex;
		justify-content: space-between;
		font-size: 12.5px;
		color: var(--ink-secondary);
	}

	.locked-actions {
		margin-top: 4px;
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}

	.cooldown-box {
		margin-top: 22px;
	}

	.cooldown-head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		margin-bottom: 12px;
		flex-wrap: wrap;
		gap: 8px;
	}

	.cooldown-list {
		display: flex;
		flex-direction: column;
	}

	.cooldown-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 9px 4px;
		border-top: 1px solid var(--border-color);
		gap: 10px;
		flex-wrap: wrap;
	}

	.cd-left,
	.cd-right {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}

	@media (max-width: 720px) {
		.sweep-stage {
			margin-top: 14px;
		}

		.sweep-stage:not(.has-cooldown) {
			padding-bottom: calc(84px + env(safe-area-inset-bottom));
		}

		.sweep-card {
			padding: 20px 16px;
			gap: 18px;
		}

		.brief-reveal {
			width: 100%;
		}

		.sweep-actions {
			position: fixed;
			bottom: 0;
			left: 0;
			right: 0;
			max-width: none;
			z-index: 35;
			display: grid;
			grid-template-columns: 1fr 1fr;
			gap: 10px;
			padding: 10px 14px calc(10px + env(safe-area-inset-bottom));
			background: color-mix(in srgb, var(--bg-surface) 95%, transparent);
			backdrop-filter: blur(12px);
			border-top: 1px solid var(--border-color);
		}

		.sweep-actions .action-pill {
			min-width: 0;
			min-height: 46px;
			font-size: 14px;
			padding: 8px 12px;
			border-radius: 999px;
		}

		.cooldown-box.has-dock {
			margin-bottom: calc(84px + env(safe-area-inset-bottom));
		}
	}
</style>
