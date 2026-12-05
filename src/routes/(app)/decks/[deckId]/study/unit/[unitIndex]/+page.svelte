<script lang="ts">
	import { onMount } from 'svelte';
	import { fly, slide } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { goto } from '$app/navigation';
	import { setCurrentActivity } from '$lib/client/presence';
	import { speakWord } from '$lib/client/speech';
	import { createHorizontalSwipe } from '$lib/client/swipe';
	import SpeakButton from '$lib/components/SpeakButton.svelte';
	import { randomShuffle } from '$lib/shuffle';
	import type { PersonalUnitItem } from '$lib/server/progress';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	let viewMode = $state<'study' | 'selfcheck'>('study');
	let items = $state<PersonalUnitItem[]>([]);
	let noteDrafts = $state<Record<string, string>>({});
	let savingNoteId = $state<string | null>(null);
	let savedNoteId = $state<string | null>(null);
	let errorMsg = $state('');
	let focusCardIdx = $state(0);
	let studyListEl = $state<HTMLDivElement | null>(null);
	let serverClockOffset = 0;
	let now = $state(Date.now());

	function syncNow() {
		now = Date.now() + serverClockOffset;
	}

	// Practice queue for Unit Flash Self-Check (NO mastery mutation allowed here!)
	let onlyUnmastered = $state(true);
	let practiceQueue = $state<PersonalUnitItem[]>([]);
	let practicedCount = $state(0);
	let initialQueueSize = $state(0);
	let revealed = $state(false);
	let swipeX = $state(0);

	const selfcheckSwipe = createHorizontalSwipe({
		onOffset: (dx) => {
			swipeX = dx;
		},
		onSwipeLeft: () => {
			if (revealed) requeueThisRound();
		},
		onSwipeRight: () => {
			if (revealed) markRecalledThisRound();
		}
	});

	$effect(() => {
		serverClockOffset = data.serverNow - Date.now();
		now = data.serverNow;
		items = data.unit.items;
		focusCardIdx = 0;
		const drafts: Record<string, string> = {};
		for (const it of data.unit.items) {
			drafts[it.word.id] = it.progress.note;
		}
		noteDrafts = drafts;
		resetPracticeQueue(data.unit.items, onlyUnmastered);
	});

	onMount(() => {
		setCurrentActivity({
			activityType: 'unit_study',
			currentDeckId: data.deck.id,
			currentDetail: `精学 ${data.deck.exam} Unit ${data.unit.unitIndex}`
		});
		const timer = window.setInterval(syncNow, 30_000);
		const onVisibilityChange = () => {
			if (document.visibilityState === 'visible') syncNow();
		};
		document.addEventListener('visibilitychange', onVisibilityChange);
		return () => {
			window.clearInterval(timer);
			document.removeEventListener('visibilitychange', onVisibilityChange);
		};
	});

	function resetPracticeQueue(sourceItems: PersonalUnitItem[], filterUnknown: boolean) {
		const filtered = filterUnknown
			? sourceItems.filter((i) => i.progress.status === 'unknown')
			: [...sourceItems];
		practiceQueue = randomShuffle(filtered);
		initialQueueSize = filtered.length;
		practicedCount = 0;
		revealed = false;
		selfcheckSwipe.reset();
	}

	async function saveNote(wordId: string) {
		savingNoteId = wordId;
		errorMsg = '';
		try {
			const res = await fetch('/api/progress', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					action: 'update_note',
					deckId: data.deck.id,
					wordId,
					note: noteDrafts[wordId] || ''
				})
			});
			if (!res.ok) throw new Error('保存笔记失败');
			items = items.map((it) =>
				it.word.id === wordId
					? { ...it, progress: { ...it.progress, note: noteDrafts[wordId] || '' } }
					: it
			);
			savedNoteId = wordId;
			setTimeout(() => {
				if (savedNoteId === wordId) savedNoteId = null;
			}, 1500);
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : '保存失败';
		} finally {
			savingNoteId = null;
		}
	}

	function markRecalledThisRound() {
		if (practiceQueue.length === 0) return;
		practiceQueue = practiceQueue.slice(1);
		practicedCount += 1;
		revealed = false;
		selfcheckSwipe.reset();
	}

	function requeueThisRound() {
		if (practiceQueue.length === 0) return;
		const [first, ...rest] = practiceQueue;
		practiceQueue = [...rest, first];
		revealed = false;
		selfcheckSwipe.reset();
	}

	function isCooldownReady(lastSweepAt: number): boolean {
		return lastSweepAt + data.minSweepIntervalMs - now <= 0;
	}

	function cooldownText(lastSweepAt: number, status: string): string {
		if (status === 'mastered') return '已掌握';
		const remain = lastSweepAt + data.minSweepIntervalMs - now;
		if (remain <= 0) return '可前往复扫';
		const mins = Math.ceil(remain / 60_000);
		const h = Math.floor(mins / 60);
		const m = mins % 60;
		return h > 0 ? `冷却 ${h}h${m}m` : `冷却 ${m}m`;
	}

	function goToAdjacentUnit(delta: -1 | 1) {
		const nextUnit = data.unit.unitIndex + delta;
		if (nextUnit >= 1 && nextUnit <= data.totalUnits) {
			goto(`/decks/${data.deck.id}/study/unit/${nextUnit}`);
		}
	}

	function moveStudyFocus(nextIdx: number, instant = false) {
		if (items.length === 0) return;
		const clamped = Math.max(0, Math.min(items.length - 1, nextIdx));
		focusCardIdx = clamped;
		const card = studyListEl?.querySelector<HTMLElement>(`[data-study-idx="${clamped}"]`);
		card?.scrollIntoView({
			block: 'nearest',
			behavior: instant ? 'auto' : 'smooth'
		});
	}

	function focusCurrentNote() {
		const textarea = studyListEl?.querySelector<HTMLTextAreaElement>(
			`[data-study-idx="${focusCardIdx}"] textarea`
		);
		textarea?.focus();
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.metaKey || e.ctrlKey || e.altKey) return;
		const target = e.target as HTMLElement | null;
		const tag = target?.tagName;
		if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
			return;
		}

		if (!e.repeat && (e.key === 'f' || e.key === 'F')) {
			e.preventDefault();
			viewMode = viewMode === 'study' ? 'selfcheck' : 'study';
			selfcheckSwipe.reset();
			return;
		}
		if (!e.repeat && e.key === '[') {
			e.preventDefault();
			goToAdjacentUnit(-1);
			return;
		}
		if (!e.repeat && e.key === ']') {
			e.preventDefault();
			goToAdjacentUnit(1);
			return;
		}

		if (viewMode === 'study') {
			if (e.key === 'j' || e.key === 'J' || e.key === 'ArrowDown') {
				e.preventDefault();
				moveStudyFocus(focusCardIdx + 1, e.repeat);
			} else if (e.key === 'k' || e.key === 'K' || e.key === 'ArrowUp') {
				e.preventDefault();
				moveStudyFocus(focusCardIdx - 1, e.repeat);
			} else if (e.key === 'Home') {
				e.preventDefault();
				moveStudyFocus(0);
			} else if (e.key === 'End') {
				e.preventDefault();
				moveStudyFocus(items.length - 1);
			} else if (!e.repeat && (e.key === 'p' || e.key === 'P')) {
				e.preventDefault();
				const cur = items[focusCardIdx];
				if (cur) speakWord(cur.word.word, data.user.speechAccent);
			} else if (!e.repeat && (e.key === 'e' || e.key === 'E')) {
				e.preventDefault();
				focusCurrentNote();
			}
			return;
		}

		if (e.repeat) return;
		const current = practiceQueue[0];
		if (!current) {
			if (e.key === 'r' || e.key === 'R') {
				e.preventDefault();
				resetPracticeQueue(items, onlyUnmastered);
			} else if (e.key === 'Enter' && tag !== 'A' && tag !== 'BUTTON') {
				e.preventDefault();
				resetPracticeQueue(items, onlyUnmastered);
			}
			return;
		}

		if (e.key === ' ') {
			e.preventDefault();
			revealed = !revealed;
		} else if (e.key === 'Enter' && !revealed && tag !== 'A' && tag !== 'BUTTON') {
			e.preventDefault();
			revealed = true;
		} else if ((e.key === 'ArrowRight' || e.key === '2') && revealed) {
			e.preventDefault();
			markRecalledThisRound();
		} else if ((e.key === 'ArrowLeft' || e.key === '1') && revealed) {
			e.preventDefault();
			requeueThisRound();
		} else if (e.key === 'p' || e.key === 'P') {
			e.preventDefault();
			speakWord(current.word.word, data.user.speechAccent);
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} onblur={() => selfcheckSwipe.reset()} />

<svelte:head>
	<title>Unit {data.unit.unitIndex} · {data.deck.title} · Mojot</title>
</svelte:head>

<div class="unit-header card" class:is-selfcheck={viewMode === 'selfcheck'}>
	<div class="head-top">
		<div>
			<div class="crumb">
				<a href={`/decks/${data.deck.id}/study`}>← 全部 Unit</a>
				<span>·</span>
				<span class="tabular">Unit {data.unit.unitIndex} / {data.totalUnits}</span>
			</div>
			<div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
				<h1>Unit {data.unit.unitIndex}</h1>
				<span class="badge tabular">{items.length} 词</span>
			</div>
		</div>
		<div class="seg-group" title="切换精学 / 自测模式 (F)">
			<button
				type="button"
				class="seg-btn"
				class:active={viewMode === 'study'}
				title="精学模式 (F)"
				onclick={(e) => {
					viewMode = 'study';
					selfcheckSwipe.reset();
					(e.currentTarget as HTMLButtonElement).blur();
				}}
			>
				精学
			</button>
			<button
				type="button"
				class="seg-btn"
				class:active={viewMode === 'selfcheck'}
				title="自测模式 (F)"
				onclick={(e) => {
					viewMode = 'selfcheck';
					selfcheckSwipe.reset();
					(e.currentTarget as HTMLButtonElement).blur();
				}}
			>
				自测
			</button>
		</div>
	</div>
</div>

{#if errorMsg}
	<div class="alert alert-error" class:is-selfcheck={viewMode === 'selfcheck'} style="margin-top: 12px;">
		{errorMsg}
	</div>
{/if}

{#if viewMode === 'study'}
	<div class="study-hints">
		<span class="kbd">J</span>/<span class="kbd">K</span> 切换词卡 ·
		<span class="kbd">P</span> 发音 ·
		<span class="kbd">E</span> 记笔记（<span class="kbd">Esc</span> 退出） ·
		<span class="kbd">F</span> 自测 ·
		<span class="kbd">[</span>/<span class="kbd">]</span> 切换 Unit
	</div>

	<div class="study-list" bind:this={studyListEl}>
		{#each items as item, idx}
			<article
				class="card stagger-item word-card"
				class:mastered={item.progress.status === 'mastered'}
				class:focused={idx === focusCardIdx}
				data-study-idx={idx}
				style:--i={Math.min(idx, 6)}
				onpointerdown={() => (focusCardIdx = idx)}
				onfocusin={() => (focusCardIdx = idx)}
			>
				<div class="wc-head">
					<div class="wc-word-group">
						<strong class="wc-word">{item.word.word}</strong>
						<span class="mono wc-phonetic">{item.word.phonetic}</span>
						<SpeakButton word={item.word.word} accent={data.user.speechAccent} variant="icon" title="朗读发音" />
					</div>

					<div class="wc-status">
						{#if item.progress.status === 'mastered'}
							<span class="badge badge-moss">已掌握 (3/3)</span>
						{:else}
							{@const ready = isCooldownReady(item.progress.lastSweepAt)}
							<span class="badge badge-sage tabular">
								连击 {item.progress.knownStreak}/3
							</span>
							<span class={`badge tabular ${ready ? 'badge-moss' : 'badge-ochre'}`}>
								{cooldownText(item.progress.lastSweepAt, item.progress.status)}
							</span>
						{/if}
					</div>
				</div>

				{#if item.word.frequency || item.word.tags.length > 0}
					<div class="wc-meta tabular">
						{#if item.word.frequency}
							<span>考频 ★{item.word.frequency}</span>
						{/if}
						{#each item.word.tags as tag, tagIdx}
							{#if item.word.frequency || tagIdx > 0}
								<span class="meta-dot" aria-hidden="true">·</span>
							{/if}
							<span>{tag}</span>
						{/each}
					</div>
				{/if}

				<div class="meanings">
					{#each item.word.meanings as m}
						<div class="meaning-row">
							<span class="pos mono">{m.pos}</span>
							<span>{m.cn}</span>
						</div>
					{/each}
				</div>

				<div class="example-box">
					<div class="scene-tag">{item.word.example.scene}</div>
					<div class="ex-en">{item.word.example.en}</div>
					<div class="ex-cn">{item.word.example.cn}</div>
				</div>

				{#if item.word.tip}
					<div class="tip-box">
						<strong>考点提示：</strong>{item.word.tip}
					</div>
				{/if}

				<div class="note-row">
					<textarea
						class="textarea note-textarea"
						rows="2"
						placeholder="添加助记笔记…（⌘/Ctrl + Enter 保存）"
						bind:value={noteDrafts[item.word.id]}
						onkeydown={(e) => {
							if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
								e.preventDefault();
								saveNote(item.word.id);
							} else if (e.key === 'Escape') {
								e.preventDefault();
								(e.currentTarget as HTMLTextAreaElement).blur();
							}
						}}
						onblur={() => {
							if ((noteDrafts[item.word.id] || '') !== item.progress.note) {
								saveNote(item.word.id);
							}
						}}
					></textarea>
					<button
						type="button"
						class="btn btn-sm note-save-btn"
						class:is-saved={savedNoteId === item.word.id}
						title="保存笔记 (⌘/Ctrl + Enter)"
						disabled={savingNoteId === item.word.id}
						onclick={() => saveNote(item.word.id)}
					>
						{savingNoteId === item.word.id
							? '保存中…'
							: savedNoteId === item.word.id
								? '已保存 ✓'
								: '保存'}
					</button>
				</div>
			</article>
		{/each}
	</div>

	{#if data.totalUnits > 1}
		<div class="unit-footer">
			<button
				type="button"
				class="btn"
				disabled={data.unit.unitIndex <= 1}
				onclick={(e) => {
					(e.currentTarget as HTMLButtonElement).blur();
					goToAdjacentUnit(-1);
				}}
				title="上一 Unit ([)"
			>
				← 上一 Unit<span class="kbd-hint">{' '}([)</span>
			</button>
			<button
				type="button"
				class="btn btn-primary"
				disabled={data.unit.unitIndex >= data.totalUnits}
				onclick={(e) => {
					(e.currentTarget as HTMLButtonElement).blur();
					goToAdjacentUnit(1);
				}}
				title="下一 Unit (])"
			>
				下一 Unit →<span class="kbd-hint">{' '}(])</span>
			</button>
		</div>
	{/if}
{:else}
	<div class="selfcheck-controls is-selfcheck">
		<label class="toggle-label">
			<input
				type="checkbox"
				checked={onlyUnmastered}
				onchange={(e) => {
					const input = e.currentTarget as HTMLInputElement;
					onlyUnmastered = input.checked;
					resetPracticeQueue(items, onlyUnmastered);
					input.blur();
				}}
			/>
			<span>仅未掌握</span>
		</label>
		<div class="tabular muted-sm">
			已过 {practicedCount} / {initialQueueSize} · 剩余 {practiceQueue.length}
		</div>
		<button
			type="button"
			class="btn btn-sm"
			onclick={(e) => {
				(e.currentTarget as HTMLButtonElement).blur();
				resetPracticeQueue(items, onlyUnmastered);
			}}
		>
			重新开始
		</button>
	</div>

	{#if practiceQueue.length > 0}
		{@const current = practiceQueue[0]}
		<div class="selfcheck-stage is-selfcheck">
			<div
				class="card selfcheck-card"
				role="region"
				aria-label="Unit 自测卡片（展开后可左右滑动切换）"
				class:is-revealed={revealed}
				class:swiping={swipeX !== 0}
				class:swipe-left={swipeX <= -28}
				class:swipe-right={swipeX >= 28}
				style:transform={swipeX !== 0 ? `translateX(${swipeX}px)` : undefined}
				onpointerdown={(e) => {
					if (revealed) selfcheckSwipe.onPointerDown(e);
				}}
				onpointermove={selfcheckSwipe.onPointerMove}
				onpointerup={selfcheckSwipe.onPointerEnd}
				onpointercancel={selfcheckSwipe.onPointerEnd}
			>
				<div class="sc-top">
					<span class="badge tabular">
						{current.progress.status === 'mastered'
							? '已掌握'
							: `连击 ${current.progress.knownStreak}/3`}
					</span>
					<SpeakButton word={current.word.word} accent={data.user.speechAccent} variant="pill" shortcut="P" />
				</div>

				{#key current.word.id}
					<div class="sc-word-area" in:fly={{ y: 8, duration: 200, easing: cubicOut }}>
						<div class="sc-word">{current.word.word}</div>
						<div class="mono sc-phonetic">{current.word.phonetic}</div>
					</div>
				{/key}

				{#if revealed}
					<div class="sc-revealed" transition:slide={{ duration: 220, easing: cubicOut }}>
						<div class="meanings">
							{#each current.word.meanings as m}
								<div class="meaning-row">
									<span class="pos mono">{m.pos}</span>
									<span>{m.cn}</span>
								</div>
							{/each}
						</div>

						<div class="example-box">
							<div class="scene-tag">{current.word.example.scene}</div>
							<div class="ex-en">{current.word.example.en}</div>
							<div class="ex-cn">{current.word.example.cn}</div>
						</div>

						{#if current.word.tip}
							<div class="tip-box"><strong>考点提示：</strong>{current.word.tip}</div>
						{/if}
						{#if current.progress.note}
							<div class="tip-box"><strong>我的笔记：</strong>{current.progress.note}</div>
						{/if}
					</div>
				{/if}

				<div class="sc-dock">
					{#if !revealed}
						<button type="button" class="btn reveal-btn" onclick={() => (revealed = true)}>
							查看释义与例句<span class="kbd-hint">{' '}(Space)</span>
						</button>
					{:else}
						<div class="sc-actions">
							<button type="button" class="btn btn-clay-soft action-pill" onclick={requeueThisRound}>
								← 再练一次<span class="kbd-hint">{' '}(1)</span>
							</button>
							<button type="button" class="btn btn-primary action-pill" onclick={markRecalledThisRound}>
								想起来了 →<span class="kbd-hint">{' '}(2)</span>
							</button>
						</div>
					{/if}
				</div>
			</div>
		</div>
	{:else}
		<div class="card empty-practice is-selfcheck">
			<h3>本轮自测已完成</h3>
			<p class="muted">
				需要巩固掌握可在冷却期满后前往 <a href={`/decks/${data.deck.id}/sweep`}>复扫</a>。
			</p>
			<div class="empty-actions">
				<button
					type="button"
					class="btn btn-primary"
					onclick={(e) => {
						(e.currentTarget as HTMLButtonElement).blur();
						resetPracticeQueue(items, onlyUnmastered);
					}}
					title="再来一轮 (Enter / R)"
				>
					再来一轮<span class="kbd-hint">{' '}(Enter)</span>
				</button>
				{#if data.unit.unitIndex < data.totalUnits}
					<button
						type="button"
						class="btn"
						onclick={(e) => {
							(e.currentTarget as HTMLButtonElement).blur();
							goToAdjacentUnit(1);
						}}
						title="前往下一 Unit (])"
					>
						下一 Unit →<span class="kbd-hint">{' '}(])</span>
					</button>
				{/if}
			</div>
		</div>
	{/if}
{/if}

<style>
	.unit-header {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.is-selfcheck {
		max-width: var(--stage-max);
		margin-left: auto;
		margin-right: auto;
		width: 100%;
	}

	.head-top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
	}

	.crumb {
		display: flex;
		gap: 8px;
		font-size: 13px;
		color: var(--ink-secondary);
		margin-bottom: 4px;
	}

	h1 {
		margin: 0;
		font-size: 21px;
	}

	.study-hints {
		margin-top: 14px;
		font-size: 12px;
		color: var(--ink-muted);
	}

	.study-list {
		margin-top: 10px;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.word-card {
		display: flex;
		flex-direction: column;
		gap: 12px;
		scroll-margin-top: 96px;
		scroll-margin-bottom: 96px;
		transition:
			border-color 0.16s var(--ease-smooth),
			box-shadow 0.16s var(--ease-smooth);
	}

	.word-card.focused {
		border-color: var(--accent-sage);
		box-shadow: inset 3px 0 0 var(--accent-sage);
	}

	.unit-footer {
		display: flex;
		justify-content: space-between;
		gap: 12px;
		margin-top: 18px;
	}

	.empty-actions {
		margin-top: 14px;
		display: flex;
		justify-content: center;
		gap: 10px;
		flex-wrap: wrap;
	}

	@media (hover: none) and (pointer: coarse), (max-width: 720px) {
		.study-hints {
			display: none;
		}
	}

	.word-card.mastered {
		opacity: 0.8;
	}

	.wc-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}

	.wc-word-group,
	.wc-status {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.wc-word {
		font-size: 21px;
	}

	.wc-phonetic {
		font-size: 14px;
		color: var(--ink-secondary);
	}

	.wc-meta {
		font-size: 12px;
		color: var(--ink-muted);
		display: flex;
		align-items: center;
		gap: 6px;
		flex-wrap: wrap;
		margin-top: -6px;
	}

	.meta-dot {
		opacity: 0.6;
	}

	.meanings {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.meaning-row {
		display: flex;
		gap: 8px;
		align-items: baseline;
	}

	.pos {
		font-size: 13px;
		color: var(--accent-sage-ink);
		font-weight: 600;
		min-width: 34px;
	}

	.example-box {
		position: relative;
		padding: 12px 14px 12px 20px;
		border-radius: var(--radius-sm);
		background: var(--bg-subtle);
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.example-box::before {
		content: '';
		position: absolute;
		left: 8px;
		top: 10px;
		bottom: 10px;
		width: 3px;
		border-radius: 999px;
		background: var(--accent-sage);
	}

	.scene-tag {
		font-size: 11px;
		font-weight: 600;
		color: var(--accent-sage-ink);
	}

	.ex-en {
		font-size: 15px;
		line-height: 1.5;
	}

	.ex-cn {
		font-size: 13px;
		color: var(--ink-secondary);
	}

	.tip-box {
		font-size: 13px;
		color: var(--ink-secondary);
		padding: 8px 12px;
		border-radius: var(--radius-sm);
		background: var(--accent-ochre-soft);
	}

	.note-row {
		display: grid;
		grid-template-columns: 1fr auto;
		gap: 8px;
		align-items: end;
	}

	.note-textarea {
		resize: vertical;
		min-height: 52px;
		max-height: 220px;
		line-height: 1.5;
		field-sizing: content;
	}

	.note-save-btn.is-saved {
		background: var(--accent-moss-soft);
		border-color: color-mix(in srgb, var(--accent-moss) 45%, transparent);
		color: var(--accent-moss);
	}

	.selfcheck-controls {
		margin-top: 12px;
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
	}

	.toggle-label {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-size: 14px;
		cursor: pointer;
	}

	.muted-sm {
		font-size: 13px;
		color: var(--ink-secondary);
	}

	.selfcheck-stage {
		margin-top: 12px;
		display: flex;
		justify-content: center;
	}

	.selfcheck-card {
		width: 100%;
		max-width: 100%;
		padding: 20px 24px;
		display: flex;
		flex-direction: column;
		gap: 14px;
		touch-action: pan-y;
		transition:
			transform 0.18s ease,
			border-color 0.15s ease;
	}

	.selfcheck-card.swiping {
		transition: border-color 0.12s ease;
	}

	.selfcheck-card.swipe-left {
		border-color: var(--accent-clay);
	}

	.selfcheck-card.swipe-right {
		border-color: var(--accent-sage);
	}

	.sc-top {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}

	.sc-word-area {
		text-align: center;
		padding: 8px 8px;
		transition: padding 0.18s ease;
	}

	.selfcheck-card.is-revealed .sc-word-area {
		padding: 2px 8px;
	}

	.sc-word {
		font-size: clamp(28px, 8vw, 36px);
		font-weight: 700;
		overflow-wrap: anywhere;
	}

	.selfcheck-card.is-revealed .sc-word {
		font-size: clamp(24px, 6.5vw, 30px);
	}

	.sc-phonetic {
		font-size: 16px;
		color: var(--ink-secondary);
		margin-top: 4px;
	}

	.sc-dock {
		width: 100%;
	}

	.reveal-btn {
		width: min(326px, 100%);
		margin: 0 auto;
		display: flex;
		min-height: 44px;
		padding: 10px 20px;
		border-radius: 999px;
		background: var(--accent-sage-soft);
		color: var(--accent-sage-ink);
		border: 1px dashed color-mix(in srgb, var(--accent-sage) 45%, transparent);
	}

	.reveal-btn:hover:not(:disabled) {
		background: color-mix(in srgb, var(--accent-sage-soft) 72%, var(--accent-sage) 14%);
		border-color: var(--accent-sage);
	}

	.sc-revealed {
		display: flex;
		flex-direction: column;
		gap: 10px;
		border-top: 1px solid var(--border-color);
		padding-top: 12px;
	}

	.sc-revealed .example-box {
		padding: 9px 12px 9px 18px;
		gap: 2px;
	}

	.sc-revealed .ex-en {
		font-size: 14px;
		line-height: 1.45;
	}

	.sc-revealed .ex-cn {
		font-size: 12.5px;
	}

	.sc-revealed .tip-box {
		padding: 6px 10px;
		font-size: 12.5px;
		line-height: 1.45;
	}

	.sc-actions {
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 14px;
		margin-top: 2px;
		flex-wrap: wrap;
	}

	.sc-actions .action-pill {
		min-width: 156px;
		min-height: 44px;
		padding: 10px 22px;
		border-radius: 999px;
		font-weight: 600;
	}

	.empty-practice {
		margin-top: 18px;
		text-align: center;
		padding: 36px 20px;
	}

	.empty-practice h3 {
		margin: 0 0 8px;
	}

	@media (max-width: 520px) {
		.note-row {
			grid-template-columns: 1fr;
		}

		.note-save-btn {
			justify-self: end;
			min-width: 88px;
		}
	}

	@media (max-width: 720px) {
		.selfcheck-stage {
			margin-top: 14px;
			padding-bottom: calc(88px + env(safe-area-inset-bottom));
		}

		.selfcheck-card {
			padding: 20px 16px;
			gap: 16px;
		}

		.sc-dock {
			position: fixed;
			bottom: 0;
			left: 0;
			right: 0;
			z-index: 35;
			padding: 10px 14px calc(10px + env(safe-area-inset-bottom));
			background: color-mix(in srgb, var(--bg-surface) 95%, transparent);
			backdrop-filter: blur(12px);
			border-top: 1px solid var(--border-color);
		}

		.sc-dock .reveal-btn {
			width: 100%;
			max-width: none;
			min-height: 46px;
		}

		.sc-dock .sc-actions {
			display: grid;
			grid-template-columns: 1fr 1fr;
			gap: 10px;
			margin-top: 0;
		}

		.sc-dock .sc-actions .action-pill {
			min-width: 0;
			min-height: 46px;
			font-size: 14px;
			padding: 8px 12px;
			border-radius: 999px;
		}
	}
</style>
