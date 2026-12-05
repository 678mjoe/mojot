<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { fly } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { goto, invalidate } from '$app/navigation';
	import { setCurrentActivity } from '$lib/client/presence';
	import { speakWord } from '$lib/client/speech';
	import { createHorizontalSwipe } from '$lib/client/swipe';
	import SpeakButton from '$lib/components/SpeakButton.svelte';
	import { seededShuffle } from '$lib/shuffle';
	import type { WordEntry, WordProgressRecord } from '$lib/types';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	const BATCH_SIZE = 50;

	let mode = $state<'list' | 'flash'>('list');
	let maskBrief = $state(true);
	let vKeyHeld = $state(false);
	let pointerPeekWordId = $state<string | null>(null);
	let flashSpacePeekWordId = $state<string | null>(null);
	let pointerStart: { x: number; y: number; id: number; type: string } | null = null;
	let swipeX = $state(0);
	let cursor = $state(0);
	let screenRound = $state(1);
	let screenSeed = $state(1);
	let batchPage = $state(0);
	let focusIndex = $state(0);
	let flashIndex = $state(0);
	let progressMap = $state<Record<string, WordProgressRecord>>({});
	let feedbackMsg = $state('');
	let errorMsg = $state('');
	let advancingBatch = $state(false);
	let shufflingRound = $state(false);
	let streamEl = $state<HTMLDivElement | null>(null);
	let historyStack = $state<{ index: number; flagged: boolean; wordId: string }[]>([]);

	const orderedWords = $derived(seededShuffle(data.words, screenSeed));
	const totalWords = $derived(orderedWords.length);
	const totalBatches = $derived(Math.max(1, Math.ceil(totalWords / BATCH_SIZE)));
	const batchStart = $derived(batchPage * BATCH_SIZE);
	const batchEnd = $derived(Math.min(totalWords, batchStart + BATCH_SIZE));
	const batchWords = $derived(orderedWords.slice(batchStart, batchEnd));
	const currentFlashWord = $derived(orderedWords[flashIndex] as WordEntry | undefined);

	const totalFlaggedCount = $derived(Object.keys(progressMap).length);
	const nextStagePath = $derived(
		totalFlaggedCount > 0 ? `/decks/${data.deck.id}/study` : '/'
	);
	const nextStageLabel = $derived(
		totalFlaggedCount > 0 ? '前往 Unit 精学 →' : '返回词库总览 →'
	);
	const screenPct = $derived(totalWords ? Math.min(100, Math.round((cursor / totalWords) * 100)) : 0);

	$effect(() => {
		const map: Record<string, WordProgressRecord> = {};
		for (const p of data.progressList) {
			map[p.wordId] = p;
		}
		progressMap = map;
		cursor = data.deckState.round1Cursor;
		screenRound = data.deckState.screenRound || 1;
		screenSeed = data.deckState.screenSeed || 1;
		const defaultBatch = Math.min(
			Math.max(0, Math.floor(data.deckState.round1Cursor / BATCH_SIZE)),
			Math.max(0, Math.ceil(data.words.length / BATCH_SIZE) - 1)
		);
		batchPage = defaultBatch;
		const syncedCursor =
			data.deckState.round1Cursor >= data.words.length ? 0 : data.deckState.round1Cursor;
		flashIndex = syncedCursor;
		focusIndex = Math.max(0, syncedCursor - defaultBatch * BATCH_SIZE);
	});

	onMount(() => {
		setCurrentActivity({
			activityType: 'screening',
			currentDeckId: data.deck.id,
			currentDetail: `正在初筛 ${data.deck.exam}`
		});

		const onVisibilityChange = () => {
			if (document.hidden) clearAllPeek();
		};
		document.addEventListener('visibilitychange', onVisibilityChange);
		return () => {
			document.removeEventListener('visibilitychange', onVisibilityChange);
		};
	});

	function clearPointerPeek() {
		pointerPeekWordId = null;
		pointerStart = null;
	}

	function clearAllPeek() {
		vKeyHeld = false;
		pointerPeekWordId = null;
		pointerStart = null;
		flashSpacePeekWordId = null;
		flashSwipe.reset();
	}

	async function switchMode(nextMode: 'list' | 'flash') {
		if (mode === nextMode) return;
		clearAllPeek();
		if (nextMode === 'flash') {
			flashIndex = totalWords > 0 ? Math.min(totalWords - 1, Math.max(0, batchStart + focusIndex)) : 0;
			mode = 'flash';
			return;
		}
		const idx = Math.min(Math.max(0, flashIndex), Math.max(0, totalWords - 1));
		batchPage = Math.floor(idx / BATCH_SIZE);
		const nextFocus = Math.max(0, idx - batchPage * BATCH_SIZE);
		focusIndex = nextFocus;
		mode = 'list';
		await tick();
		const row = streamEl?.querySelector<HTMLElement>(`[data-row-idx="${nextFocus}"]`);
		row?.scrollIntoView({ block: 'center', behavior: 'auto' });
	}

	function startPointerPeek(e: PointerEvent, wordId: string) {
		if (e.pointerType === 'mouse' && e.button !== 0) return;
		e.stopPropagation();
		if (!maskBrief) return;
		pointerPeekWordId = wordId;
		pointerStart = { x: e.clientX, y: e.clientY, id: e.pointerId, type: e.pointerType };
		if (e.pointerType === 'mouse') {
			e.preventDefault();
			try {
				(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
			} catch {
				// Ignore capture errors on synthetic or unsupported pointer events
			}
		}
	}

	function movePointerPeek(e: PointerEvent) {
		if (!pointerStart || pointerStart.type === 'mouse' || pointerStart.id !== e.pointerId) return;
		if (Math.hypot(e.clientX - pointerStart.x, e.clientY - pointerStart.y) > 8) {
			pointerPeekWordId = null;
			pointerStart = null;
		}
	}

	function endPointerPeek(e: PointerEvent) {
		e.stopPropagation();
		pointerPeekWordId = null;
		pointerStart = null;
		if (e.pointerType === 'mouse') {
			try {
				const el = e.currentTarget as HTMLElement;
				if (el.hasPointerCapture(e.pointerId)) {
					el.releasePointerCapture(e.pointerId);
				}
			} catch {
				// Ignore capture errors when releasing
			}
		}
	}

	const flashSwipe = createHorizontalSwipe({
		onOffset: (dx) => {
			swipeX = dx;
		},
		onSwipeLeft: () => handleFlashChoice(true),
		onSwipeRight: () => handleFlashChoice(false)
	});

	function getLocalDateYmd(): string {
		const d = new Date();
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	}

	async function postProgress(payload: Record<string, unknown>) {
		const res = await fetch('/api/progress', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ ...payload, deckId: data.deck.id, dateYmd: getLocalDateYmd() })
		});
		const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
		if (!res.ok) {
			throw new Error(typeof json.error === 'string' ? json.error : '同步失败');
		}
		return json;
	}

	async function toggleFlag(word: WordEntry) {
		errorMsg = '';
		feedbackMsg = '';
		const existing = progressMap[word.id];

		if (!existing) {
			const now = Date.now();
			progressMap = {
				...progressMap,
				[word.id]: {
					wordId: word.id,
					status: 'unknown',
					knownStreak: 0,
					lastSweepAt: now,
					unitSeq: Object.keys(progressMap).length + 1,
					note: '',
					wrongCount: 1,
					reviewCount: 0,
					markedAt: now,
					masteredAt: null,
					updatedAt: now
				}
			};
			try {
				await postProgress({ action: 'flag_unknown', wordId: word.id });
			} catch (err) {
				const copy = { ...progressMap };
				delete copy[word.id];
				progressMap = copy;
				errorMsg = err instanceof Error ? err.message : '标红失败';
			}
			return;
		}

		// Undo only if eligible in Round 1 grace window
		try {
			await postProgress({ action: 'unflag_round1', wordId: word.id });
			const copy = { ...progressMap };
			delete copy[word.id];
			progressMap = copy;
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : '不可撤销';
		}
	}

	async function confirmBatchAndAdvance() {
		if (advancingBatch || shufflingRound) return;
		if (cursor >= totalWords && batchPage + 1 >= totalBatches) {
			await goto(nextStagePath);
			return;
		}
		advancingBatch = true;
		errorMsg = '';
		clearAllPeek();
		const nextCursor = Math.max(cursor, batchEnd);
		const didAdvanceCursor = nextCursor > cursor;
		try {
			if (didAdvanceCursor) {
				await postProgress({ action: 'advance_round1', cursor: nextCursor });
				cursor = nextCursor;
			}
			if (batchPage + 1 < totalBatches) {
				batchPage += 1;
				focusIndex = 0;
				window.scrollTo({ top: 0, behavior: 'smooth' });
				feedbackMsg = didAdvanceCursor
					? `已保存至 #${nextCursor}，进入下一批`
					: `已进入下一批 (#${batchPage * BATCH_SIZE + 1} – #${Math.min(totalWords, (batchPage + 1) * BATCH_SIZE)})`;
			} else {
				feedbackMsg = `恭喜！已完成本词库全部 ${totalWords} 词的初筛扫词。`;
			}
			if (didAdvanceCursor) {
				await invalidate('vocab:deck-progress');
			}
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : '推进进度失败';
		} finally {
			advancingBatch = false;
		}
	}

	function goToPrevBatch() {
		if (batchPage === 0) return;
		clearAllPeek();
		batchPage = Math.max(0, batchPage - 1);
		focusIndex = 0;
		feedbackMsg = '';
		errorMsg = '';
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	function toggleMaskBrief() {
		maskBrief = !maskBrief;
		pointerPeekWordId = null;
		flashSpacePeekWordId = null;
	}

	function jumpFlashToCursor() {
		if (cursor < totalWords && flashIndex !== cursor) {
			clearAllPeek();
			flashIndex = cursor;
		}
	}

	async function handleFlashChoice(isUnknown: boolean) {
		const word = currentFlashWord;
		if (!word) return;
		errorMsg = '';
		feedbackMsg = '';

		const prevIndex = flashIndex;
		const alreadyFlagged = Boolean(progressMap[word.id]);
		historyStack = [...historyStack.slice(-29), { index: prevIndex, flagged: isUnknown && !alreadyFlagged, wordId: word.id }];

		if (isUnknown && !alreadyFlagged) {
			await toggleFlag(word);
		}

		const nextIdx = prevIndex + 1;
		const nextCursor = Math.max(cursor, Math.min(totalWords, nextIdx));
		if (nextCursor > cursor) {
			cursor = nextCursor;
			const req = postProgress({ action: 'advance_round1', cursor: nextCursor });
			if (nextCursor >= totalWords) {
				req.then(() => invalidate('vocab:deck-progress')).catch(() => {});
			} else {
				req.catch(() => {});
			}
		}

		if (nextIdx < totalWords) {
			flashIndex = nextIdx;
			pointerPeekWordId = null;
			flashSpacePeekWordId = null;
			flashSwipe.reset();
		} else {
			flashIndex = totalWords;
			pointerPeekWordId = null;
			flashSpacePeekWordId = null;
			flashSwipe.reset();
			feedbackMsg = `已完成第 ${screenRound} 遍全部 ${totalWords} 词的初筛闪卡！`;
		}
	}

	async function undoFlash() {
		const last = historyStack[historyStack.length - 1];
		if (!last) return;
		historyStack = historyStack.slice(0, -1);
		flashIndex = last.index;
		pointerPeekWordId = null;
		flashSpacePeekWordId = null;
		flashSwipe.reset();
		if (last.flagged) {
			const word = orderedWords[last.index];
			if (word) await toggleFlag(word);
		}
	}

	async function startNewScreenRound() {
		clearAllPeek();
		const confirmMsg =
			cursor >= totalWords
				? `第 ${screenRound} 遍已全部扫完，确定要重新洗牌再查漏补缺一遍（第 ${screenRound + 1} 遍）吗？（已标红生词与掌握记录不会丢失）`
				: `当前第 ${screenRound} 遍尚未扫完（已扫 ${cursor}/${totalWords}），确定要重新洗牌并开启第 ${screenRound + 1} 遍吗？（已标红的生词不会丢失）`;
		if (cursor > 0 && !window.confirm(confirmMsg)) {
			return;
		}
		shufflingRound = true;
		errorMsg = '';
		feedbackMsg = '';
		try {
			const res = await postProgress({ action: 'start_new_screen_round' });
			screenRound = Number(res.screenRound ?? screenRound + 1);
			screenSeed = Number(res.screenSeed ?? screenSeed + 1);
			cursor = 0;
			batchPage = 0;
			focusIndex = 0;
			flashIndex = 0;
			clearAllPeek();
			historyStack = [];
			window.scrollTo({ top: 0, behavior: 'smooth' });
			feedbackMsg = `已开启第 ${screenRound} 遍全库随机乱序扫词！`;
			await invalidate('vocab:deck-progress');
		} catch (err) {
			errorMsg = err instanceof Error ? err.message : '开启新一轮失败';
		} finally {
			shufflingRound = false;
		}
	}

	function moveFocus(nextIndex: number, instant = false) {
		if (batchWords.length === 0) return;
		const clamped = Math.max(0, Math.min(batchWords.length - 1, nextIndex));
		focusIndex = clamped;
		pointerPeekWordId = null;

		const row = streamEl?.querySelector<HTMLElement>(`[data-row-idx="${clamped}"]`);
		if (!row) return;
		const rect = row.getBoundingClientRect();
		if (rect.top < 96 || rect.bottom > window.innerHeight - 96) {
			row.scrollIntoView({
				block: 'nearest',
				behavior: instant ? 'auto' : 'smooth'
			});
		}
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.metaKey || e.ctrlKey || e.altKey) return;
		const target = e.target as HTMLElement | null;
		const tag = target?.tagName;
		if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
			return;
		}

		if (!e.repeat && (e.key === 'm' || e.key === 'M')) {
			e.preventDefault();
			toggleMaskBrief();
			return;
		}
		if (!e.repeat && (e.key === 'f' || e.key === 'F')) {
			e.preventDefault();
			switchMode(mode === 'list' ? 'flash' : 'list');
			return;
		}

		if (mode === 'list') {
			if (e.key === 'j' || e.key === 'J' || e.key === 'ArrowDown') {
				e.preventDefault();
				moveFocus(focusIndex + 1, e.repeat);
			} else if (e.key === 'k' || e.key === 'K' || e.key === 'ArrowUp') {
				e.preventDefault();
				moveFocus(focusIndex - 1, e.repeat);
			} else if (e.key === 'Home') {
				e.preventDefault();
				moveFocus(0);
			} else if (e.key === 'End') {
				e.preventDefault();
				moveFocus(batchWords.length - 1);
			} else if (
				!e.repeat &&
				(e.key === 'n' || e.key === 'N' || e.key === ']' || (e.key === 'Enter' && e.shiftKey))
			) {
				e.preventDefault();
				confirmBatchAndAdvance();
			} else if (!e.repeat && e.key === '[') {
				e.preventDefault();
				goToPrevBatch();
			} else if (!e.repeat && (e.key === 'l' || e.key === 'L' || e.key === ' ')) {
				e.preventDefault();
				const w = batchWords[focusIndex];
				if (w) toggleFlag(w);
			} else if (!e.repeat && e.key === 'Enter' && !e.shiftKey) {
				const isExternalControl =
					(tag === 'A' || tag === 'BUTTON') && !streamEl?.contains(target);
				if (isExternalControl) return;
				e.preventDefault();
				const w = batchWords[focusIndex];
				if (w) toggleFlag(w);
			} else if (e.key === 'v' || e.key === 'V') {
				e.preventDefault();
				vKeyHeld = true;
			} else if (!e.repeat && (e.key === 'p' || e.key === 'P')) {
				e.preventDefault();
				const w = batchWords[focusIndex];
				if (w) speakWord(w.word, data.user.speechAccent);
			}
		} else if (mode === 'flash' && currentFlashWord) {
			if (e.key === 'v' || e.key === 'V') {
				e.preventDefault();
				vKeyHeld = true;
				return;
			}
			if (e.repeat) return;
			if (e.key === ' ') {
				e.preventDefault();
				flashSpacePeekWordId =
					flashSpacePeekWordId === currentFlashWord.id ? null : currentFlashWord.id;
			} else if (e.key === 'ArrowRight' || e.key === '2') {
				e.preventDefault();
				handleFlashChoice(false);
			} else if (e.key === 'ArrowLeft' || e.key === '1') {
				e.preventDefault();
				handleFlashChoice(true);
			} else if (e.key === 'z' || e.key === 'Z') {
				e.preventDefault();
				undoFlash();
			} else if (e.key === 'p' || e.key === 'P') {
				e.preventDefault();
				speakWord(currentFlashWord.word, data.user.speechAccent);
			} else if (e.key === 'g' || e.key === 'G') {
				e.preventDefault();
				jumpFlashToCursor();
			}
		} else if (mode === 'flash' && totalWords > 0) {
			if (e.repeat) return;
			if (e.key === 'n' || e.key === 'N') {
				e.preventDefault();
				goto(nextStagePath);
			} else if (e.key === 'Enter') {
				const isInteractive = tag === 'A' || tag === 'BUTTON';
				if (isInteractive) return;
				e.preventDefault();
				goto(nextStagePath);
			} else if (e.key === 'r' || e.key === 'R' || e.key === 'Home') {
				e.preventDefault();
				flashIndex = 0;
			} else if (e.key === 'z' || e.key === 'Z') {
				e.preventDefault();
				undoFlash();
			}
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
	onpointerup={clearPointerPeek}
	onpointercancel={clearPointerPeek}
	onblur={clearAllPeek}
/>

<svelte:head>
	<title>初筛扫词 · {data.deck.title} · Mojot</title>
</svelte:head>

<div class="screen-head card" class:is-flash={mode === 'flash'}>
	<div class="head-top">
		<div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
			<h1 style="margin: 0;">扫词</h1>
			<span class="badge badge-sage tabular">第 {screenRound} 遍</span>
		</div>
		<div class="head-controls">
			<div class="seg-group" title="切换清单 / 闪卡模式 (F)">
				<button
					type="button"
					class="seg-btn"
					class:active={mode === 'list'}
					title="清单模式 (F)"
					onclick={(e) => {
						switchMode('list');
						(e.currentTarget as HTMLButtonElement).blur();
					}}
				>
					清单
				</button>
				<button
					type="button"
					class="seg-btn"
					class:active={mode === 'flash'}
					title="闪卡模式 (F)"
					onclick={(e) => {
						switchMode('flash');
						(e.currentTarget as HTMLButtonElement).blur();
					}}
				>
					闪卡
				</button>
			</div>
			<button
				type="button"
				class="btn btn-sm"
				class:btn-primary={maskBrief}
				title="切换遮挡/显示释义 (M)"
				onclick={(e) => {
					toggleMaskBrief();
					(e.currentTarget as HTMLButtonElement).blur();
				}}
			>
				{maskBrief ? '遮挡释义' : '显示释义'}
			</button>
			<button
				type="button"
				class="btn btn-sm"
				disabled={shufflingRound}
				onclick={(e) => {
					(e.currentTarget as HTMLButtonElement).blur();
					startNewScreenRound();
				}}
				title="考前查漏补缺：重新打乱全库再扫一遍（不丢失已标红生词）"
			>
				{shufflingRound ? '洗牌中…' : '重扫一遍'}
			</button>
		</div>
	</div>

	<div class="progress-bar-wrap">
		<div class="prog-meta">
			<span class="tabular">进度 {cursor} / {totalWords} ({screenPct}%)</span>
			<span class="tabular">生词 <strong>{totalFlaggedCount}</strong></span>
		</div>
		<div class="progress-track">
			<div class="progress-fill" style:width={`${screenPct}%`}></div>
		</div>
	</div>
</div>

{#if errorMsg}
	<div class="alert alert-error" class:is-flash={mode === 'flash'} style="margin-top: 14px;">{errorMsg}</div>
{/if}
{#if feedbackMsg}
	<div class="alert alert-success" class:is-flash={mode === 'flash'} style="margin-top: 14px;">{feedbackMsg}</div>
{/if}

{#if mode === 'list'}
	<div class="batch-bar">
		<div class="batch-info">
			<strong class="tabular">#{batchStart + 1} – #{batchEnd}</strong>
			<span class="shortcut-hints">
				<span class="kbd">J</span>/<span class="kbd">K</span> 移动 ·
				<span class="kbd">Space</span>/<span class="kbd">L</span> 标红 ·
				按住 <span class="kbd">V</span> 偷看 ·
				<span class="kbd">P</span> 发音 ·
				<span class="kbd">N</span> 下一批 ·
				<span class="kbd">[</span> 上一批 ·
				<span class="kbd">M</span> 遮挡 ·
				<span class="kbd">F</span> 闪卡
			</span>
		</div>
		<div class="batch-pager">
			<select
				class="select"
				style="width: auto; padding: 5px 10px; font-size: 13px;"
				value={batchPage}
				onchange={(e) => {
					const sel = e.currentTarget as HTMLSelectElement;
					batchPage = Number(sel.value);
					focusIndex = 0;
					sel.blur();
				}}
			>
				{#each Array.from({ length: totalBatches }) as _, idx}
					{@const s = idx * BATCH_SIZE + 1}
					{@const end = Math.min(totalWords, (idx + 1) * BATCH_SIZE)}
					<option value={idx}>#{s} – #{end}</option>
				{/each}
			</select>
		</div>
	</div>

	<div class="word-stream card" role="listbox" aria-label="初筛词流" bind:this={streamEl}>
		{#each batchWords as word, idx}
			{@const prog = progressMap[word.id]}
			{@const isFlagged = Boolean(prog)}
			{@const isFocused = idx === focusIndex}
			{@const isRevealed = !maskBrief || (isFocused && vKeyHeld) || pointerPeekWordId === word.id}
			<div
				class="stream-row"
				class:focused={isFocused}
				class:flagged={isFlagged}
				data-row-idx={idx}
				onclick={() => (focusIndex = idx)}
				onkeydown={(e) => {
					if (e.key === 'Home') {
						e.preventDefault();
						e.stopPropagation();
						moveFocus(0);
					}
				}}
				role="option"
				aria-selected={isFocused}
				tabindex="0"
			>
				<div class="row-left">
					<span class="idx tabular">#{batchStart + idx + 1}</span>
					<button
						type="button"
						class="flag-btn"
						class:active={isFlagged}
						onclick={(e) => {
							e.stopPropagation();
							(e.currentTarget as HTMLButtonElement).blur();
							toggleFlag(word);
						}}
						title={isFlagged ? '取消标红（仅限5分钟内误点）' : '标红为不会 (Space / L / Enter)'}
					>
						{isFlagged ? '不会' : '认识'}
					</button>
					<div class="word-main">
						<span class="headword">{word.word}</span>
						<span class="mono phonetic">{word.phonetic}</span>
					</div>
				</div>

				<div class="row-right">
					<button
						type="button"
						class="brief-box"
						class:masked={!isRevealed}
						class:hold-peek={maskBrief}
						onpointerdown={(e) => startPointerPeek(e, word.id)}
						onpointermove={movePointerPeek}
						onpointerup={endPointerPeek}
						onpointercancel={endPointerPeek}
						onclick={(e) => e.stopPropagation()}
						oncontextmenu={(e) => {
							if (maskBrief) e.preventDefault();
						}}
					>
						{#if isRevealed}
							{word.brief}
						{:else}
							按住<span class="desktop-only">鼠标或 V{' '}</span>查看简义
						{/if}
					</button>
					<SpeakButton
						word={word.word}
						accent={data.user.speechAccent}
						variant="icon"
						stopPropagation
						title="发音 (P)"
					/>
				</div>
			</div>
		{/each}
	</div>

	<div class="batch-footer">
		<button
			type="button"
			class="btn"
			disabled={batchPage === 0}
			onclick={(e) => {
				(e.currentTarget as HTMLButtonElement).blur();
				goToPrevBatch();
			}}
			title="返回上一批 ([)"
		>
			← 上一批<span class="kbd-hint">{' '}([)</span>
		</button>
		{#if cursor >= totalWords && batchPage + 1 >= totalBatches}
			<a
				href={nextStagePath}
				class="btn btn-primary"
				title={`${nextStageLabel} (N)`}
			>
				{nextStageLabel}<span class="kbd-hint">{' '}(N)</span>
			</a>
		{:else}
			<button
				type="button"
				class="btn btn-primary"
				disabled={advancingBatch || shufflingRound}
				onclick={(e) => {
					(e.currentTarget as HTMLButtonElement).blur();
					confirmBatchAndAdvance();
				}}
				title="完成本批并进入下一批 (N / ] / Shift+Enter)"
			>
				{batchPage + 1 < totalBatches ? '完成本批，下一批 →' : '完成本遍 →'}<span class="kbd-hint">{' '}(N)</span>
			</button>
		{/if}
	</div>
{:else if currentFlashWord}
	{@const isFlagged = Boolean(progressMap[currentFlashWord.id])}
	{@const isRevealed =
		!maskBrief ||
		vKeyHeld ||
		pointerPeekWordId === currentFlashWord.id ||
		flashSpacePeekWordId === currentFlashWord.id}
	<div class="flash-wrap">
		{#key currentFlashWord.id}
			<div
				class="card flash-card"
				role="region"
				aria-label="单词闪卡（可左右滑动切换判定）"
				class:swiping={swipeX !== 0}
				class:swipe-left={swipeX <= -28}
				class:swipe-right={swipeX >= 28}
				style:transform={swipeX !== 0 ? `translateX(${swipeX}px)` : undefined}
				in:fly={{ y: 10, duration: 220, easing: cubicOut }}
				onpointerdown={flashSwipe.onPointerDown}
				onpointermove={flashSwipe.onPointerMove}
				onpointerup={flashSwipe.onPointerEnd}
				onpointercancel={flashSwipe.onPointerEnd}
			>
				<div class="flash-top">
					<div class="flash-top-left">
						<span class="mono muted-sm tabular">#{flashIndex + 1} / {totalWords}</span>
						<button
							type="button"
							class="undo-btn"
							onclick={undoFlash}
							disabled={historyStack.length === 0}
							title="撤销上一个判定 (Z)"
						>
							<svg
								width="13"
								height="13"
								viewBox="0 0 24 24"
								fill="none"
								stroke="currentColor"
								stroke-width="1.9"
								stroke-linecap="round"
								stroke-linejoin="round"
								aria-hidden="true"
							>
								<path d="M3 7v6h6" />
								<path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
							</svg>
							<span>撤销<span class="kbd-hint">{' '}(Z)</span></span>
						</button>
						{#if cursor < totalWords && flashIndex !== cursor}
							<button
								type="button"
								class="cursor-jump-btn tabular"
								onclick={(e) => {
									(e.currentTarget as HTMLButtonElement).blur();
									jumpFlashToCursor();
								}}
								title={`跳转到当前未扫位置 #${cursor + 1} (G)`}
							>
								回到 #{cursor + 1}<span class="kbd-hint">{' '}(G)</span>
							</button>
						{/if}
					</div>
					<div style="display: flex; gap: 8px; align-items: center;">
						{#if isFlagged}
							<span class="badge badge-clay">已标红</span>
						{/if}
						<SpeakButton
							word={currentFlashWord.word}
							accent={data.user.speechAccent}
							variant="pill"
							shortcut="P"
						/>
					</div>
				</div>

				<div class="flash-center">
					<div class="flash-word">{currentFlashWord.word}</div>
					<div class="mono flash-phonetic">{currentFlashWord.phonetic}</div>

					<button
						type="button"
						class="flash-brief"
						class:masked={!isRevealed}
						class:hold-peek={maskBrief}
						onpointerdown={(e) => startPointerPeek(e, currentFlashWord.id)}
						onpointermove={movePointerPeek}
						onpointerup={endPointerPeek}
						onpointercancel={endPointerPeek}
						oncontextmenu={(e) => {
							if (maskBrief) e.preventDefault();
						}}
					>
						{#if isRevealed}
							{currentFlashWord.brief}
						{:else}
							按住<span class="desktop-only">鼠标 / V 或按 Space{' '}</span>查看简义
						{/if}
					</button>
				</div>
			</div>
		{/key}

		<div class="flash-actions">
			<button
				type="button"
				class="btn btn-clay-soft action-pill"
				onclick={() => handleFlashChoice(true)}
			>
				← 不会<span class="kbd-hint">{' '}(1)</span>
			</button>
			<button
				type="button"
				class="btn btn-primary action-pill"
				onclick={() => handleFlashChoice(false)}
			>
				认识 →<span class="kbd-hint">{' '}(2)</span>
			</button>
		</div>
	</div>
{:else if mode === 'flash' && totalWords > 0}
	<div class="flash-wrap">
		<div class="card flash-card" style="text-align: center;">
			<h2 style="margin: 0;">第 {screenRound} 遍已完成</h2>
			<p class="muted" style="margin: 0 auto;">
				已扫 {totalWords} 词 · 标红 {totalFlaggedCount} 词
			</p>
			<div style="display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
				<button type="button" class="btn" onclick={() => (flashIndex = 0)} title="回到第 1 词 (R)">
					回到 #1<span class="kbd-hint">{' '}(R)</span>
				</button>
				{#if totalFlaggedCount > 0}
					<a href={`/decks/${data.deck.id}/sweep`} class="btn">
						去生词复扫
					</a>
				{/if}
				<a
					href={nextStagePath}
					class="btn btn-primary"
					title={`${nextStageLabel} (N / Enter)`}
				>
					{nextStageLabel}<span class="kbd-hint">{' '}(N)</span>
				</a>
			</div>
		</div>
	</div>
{/if}

<style>
	.screen-head {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.screen-head.is-flash,
	.alert.is-flash {
		max-width: var(--stage-max);
		margin-left: auto;
		margin-right: auto;
		width: 100%;
	}

	.head-top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 14px;
		flex-wrap: wrap;
	}

	h1 {
		margin: 0 0 4px;
		font-size: 21px;
	}

	.muted {
		margin: 0;
		font-size: 13px;
		color: var(--ink-secondary);
		max-width: 640px;
	}

	.muted-sm {
		font-size: 12px;
		color: var(--ink-muted);
	}

	.head-controls {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
		align-items: center;
	}

	.progress-bar-wrap {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.prog-meta {
		display: flex;
		justify-content: space-between;
		font-size: 13px;
		color: var(--ink-secondary);
	}

	.batch-bar {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		margin: 16px 0 10px;
		flex-wrap: wrap;
	}

	.batch-info {
		display: flex;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
	}

	.shortcut-hints {
		font-size: 12px;
		color: var(--ink-muted);
	}

	.word-stream {
		padding: 0;
		overflow: hidden;
	}

	.stream-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		padding: 11px 16px;
		border-bottom: 1px solid var(--border-color);
		transition:
			background-color 0.16s var(--ease-smooth),
			box-shadow 0.16s var(--ease-smooth);
		scroll-margin-top: 96px;
		scroll-margin-bottom: 96px;
		outline: none;
	}

	.stream-row:last-child {
		border-bottom: none;
	}

	.stream-row.focused {
		background: var(--bg-subtle);
		box-shadow: inset 3px 0 0 var(--accent-sage);
	}

	.stream-row.flagged {
		background: var(--accent-clay-soft);
	}

	.stream-row.flagged.focused {
		box-shadow: inset 3px 0 0 var(--accent-clay);
	}

	.row-left {
		display: flex;
		align-items: center;
		gap: 12px;
		min-width: 0;
	}

	.idx {
		font-size: 12px;
		color: var(--ink-muted);
		width: 44px;
		flex-shrink: 0;
	}

	.flag-btn {
		padding: 4px 10px;
		border-radius: 999px;
		border: 1px solid var(--border-strong);
		background: var(--bg-surface);
		font-size: 12px;
		font-weight: 500;
		cursor: pointer;
		flex-shrink: 0;
		transition:
			background-color 0.16s var(--ease-smooth),
			border-color 0.16s var(--ease-smooth),
			color 0.16s var(--ease-smooth);
	}

	.flag-btn.active {
		background: var(--accent-clay);
		border-color: var(--accent-clay);
		color: #ffffff;
		animation: popSoft 0.24s var(--ease-spring);
	}

	:global([data-theme='dark']) .flag-btn.active {
		color: #0f1418;
	}

	.word-main {
		display: flex;
		align-items: baseline;
		gap: 10px;
		flex-wrap: wrap;
	}

	.headword {
		font-size: 17px;
		font-weight: 600;
	}

	.phonetic {
		font-size: 13px;
		color: var(--ink-secondary);
	}

	.row-right {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.brief-box {
		border: none;
		background: transparent;
		text-align: right;
		font-size: 14px;
		color: var(--ink-primary);
		cursor: pointer;
		padding: 4px 8px;
		border-radius: var(--radius-sm);
		transition:
			background-color 0.16s var(--ease-smooth),
			color 0.16s var(--ease-smooth);
	}

	.brief-box.masked {
		background: var(--bg-subtle);
		color: var(--ink-muted);
		font-size: 12px;
	}

	.batch-footer {
		display: flex;
		justify-content: space-between;
		margin-top: 16px;
		gap: 12px;
	}

	.flash-wrap {
		margin-top: 22px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 14px;
	}

	.flash-card {
		width: 100%;
		max-width: var(--stage-max);
		padding: 28px;
		display: flex;
		flex-direction: column;
		gap: 24px;
		touch-action: pan-y;
		transition:
			transform 0.18s ease,
			border-color 0.15s ease;
	}

	.flash-card.swiping {
		transition: border-color 0.12s ease;
	}

	.flash-card.swipe-left {
		border-color: var(--accent-clay);
	}

	.flash-card.swipe-right {
		border-color: var(--accent-sage);
	}

	.flash-top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}

	.flash-top-left {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.undo-btn,
	.cursor-jump-btn {
		border: 1px solid transparent;
		background: transparent;
		color: var(--ink-muted);
		font-size: 12.5px;
		font-weight: 500;
		padding: 4px 9px;
		border-radius: 999px;
		display: inline-flex;
		align-items: center;
		gap: 4px;
		cursor: pointer;
		transition:
			background-color 0.16s var(--ease-smooth),
			border-color 0.16s var(--ease-smooth),
			color 0.16s var(--ease-smooth);
	}

	.undo-btn:hover:not(:disabled),
	.cursor-jump-btn:hover {
		background: var(--bg-subtle);
		border-color: var(--border-color);
		color: var(--ink-primary);
	}

	.undo-btn:disabled {
		opacity: 0.38;
		cursor: default;
	}

	.cursor-jump-btn {
		color: var(--accent-sage-ink);
		background: var(--accent-sage-soft);
	}

	.cursor-jump-btn:hover {
		background: color-mix(in srgb, var(--accent-sage-soft) 70%, var(--accent-sage) 14%);
		border-color: var(--accent-sage);
		color: var(--accent-sage-ink);
	}

	.flash-center {
		text-align: center;
		padding: 20px 10px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 10px;
	}

	.flash-word {
		font-size: clamp(28px, 8vw, 38px);
		font-weight: 700;
		letter-spacing: -0.02em;
		overflow-wrap: anywhere;
	}

	.flash-phonetic {
		font-size: 16px;
		color: var(--ink-secondary);
	}

	.flash-brief {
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

	.flash-brief:hover:not(.masked) {
		background: var(--bg-subtle);
	}

	.flash-brief.masked {
		border: 1px dashed var(--border-strong);
		background: var(--bg-subtle);
		font-size: 13px;
		color: var(--ink-muted);
	}

	.flash-brief.masked:hover {
		border-color: var(--accent-sage);
		color: var(--ink-secondary);
	}

	.brief-box.hold-peek,
	.flash-brief.hold-peek {
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		touch-action: pan-y;
	}

	.flash-actions {
		width: 100%;
		max-width: var(--stage-max);
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 14px;
		flex-wrap: wrap;
	}

	.flash-actions .action-pill {
		min-width: 156px;
		min-height: 44px;
		padding: 10px 22px;
		border-radius: 999px;
		font-weight: 600;
	}

	@media (hover: none) and (pointer: coarse), (max-width: 720px) {
		.shortcut-hints {
			display: none;
		}
	}

	@media (max-width: 720px) {
		.batch-bar {
			position: sticky;
			top: 50px;
			z-index: 15;
			margin: 10px -2px 8px;
			padding: 7px 2px;
			background: color-mix(in srgb, var(--bg-canvas) 94%, transparent);
			backdrop-filter: blur(8px);
		}

		.stream-row {
			flex-direction: column;
			align-items: stretch;
			padding: 9px 12px;
			gap: 6px;
		}

		.row-left {
			gap: 8px;
		}

		.idx {
			width: 34px;
			font-size: 11px;
		}

		.headword {
			font-size: 16px;
		}

		.phonetic {
			font-size: 12px;
		}

		.flag-btn {
			min-height: 32px;
			padding: 4px 10px;
		}

		.row-right {
			justify-content: space-between;
			gap: 6px;
		}

		.brief-box {
			flex: 1;
			min-height: 34px;
			padding: 4px 10px;
			font-size: 13px;
			text-align: left;
		}

		.brief-box.masked {
			font-size: 12px;
		}

		.batch-footer {
			flex-direction: column-reverse;
		}

		.batch-footer .btn {
			width: 100%;
			min-height: 44px;
		}

		.screen-head.is-flash {
			padding: 12px 14px;
			gap: 10px;
		}

		.screen-head.is-flash h1 {
			font-size: 17px;
		}

		.screen-head.is-flash .head-top {
			gap: 8px;
		}

		.screen-head.is-flash .head-controls {
			gap: 6px;
		}

		.flash-wrap {
			margin-top: 10px;
			padding-bottom: calc(82px + env(safe-area-inset-bottom));
		}

		.flash-card {
			padding: 16px 14px;
			gap: 12px;
		}

		.flash-center {
			padding: 12px 6px;
			gap: 8px;
		}

		.undo-btn,
		.cursor-jump-btn {
			min-height: 34px;
			padding: 6px 10px;
		}

		.flash-brief {
			width: 100%;
		}

		.flash-actions {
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

		.flash-actions .action-pill {
			min-width: 0;
			min-height: 46px;
			font-size: 14px;
			padding: 8px 12px;
			border-radius: 999px;
		}
	}
</style>
