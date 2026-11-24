<script lang="ts">
	import { onMount } from 'svelte';
	import { fly, slide } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { setCurrentActivity } from '$lib/client/presence';
	import { speakWord } from '$lib/client/speech';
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

	// Practice queue for Unit Flash Self-Check (NO mastery mutation allowed here!)
	let onlyUnmastered = $state(true);
	let practiceQueue = $state<PersonalUnitItem[]>([]);
	let practicedCount = $state(0);
	let initialQueueSize = $state(0);
	let revealed = $state(false);

	$effect(() => {
		items = data.unit.items;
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
	});

	function resetPracticeQueue(sourceItems: PersonalUnitItem[], filterUnknown: boolean) {
		const filtered = filterUnknown
			? sourceItems.filter((i) => i.progress.status === 'unknown')
			: [...sourceItems];
		practiceQueue = randomShuffle(filtered);
		initialQueueSize = filtered.length;
		practicedCount = 0;
		revealed = false;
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

	async function resetStreak(wordId: string) {
		errorMsg = '';
		try {
			const res = await fetch('/api/progress', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					action: 'sweep_fail',
					deckId: data.deck.id,
					wordId
				})
			});
			const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
			if (!res.ok) throw new Error(String(json.error || '操作失败'));
			items = items.map((it) =>
				it.word.id === wordId
					? {
							...it,
							progress: {
								...it.progress,
								status: 'unknown',
								knownStreak: 0,
								lastSweepAt: Number(json.lastSweepAt ?? Date.now())
							}
						}
					: it
			);
		} catch (e) {
			errorMsg = e instanceof Error ? e.message : '重置失败';
		}
	}

	function markRecalledThisRound() {
		if (practiceQueue.length === 0) return;
		practiceQueue = practiceQueue.slice(1);
		practicedCount += 1;
		revealed = false;
	}

	function requeueThisRound() {
		if (practiceQueue.length === 0) return;
		const [first, ...rest] = practiceQueue;
		practiceQueue = [...rest, first];
		revealed = false;
	}

	function cooldownText(lastSweepAt: number, status: string): string {
		if (status === 'mastered') return '已掌握';
		const remain = lastSweepAt + data.minSweepIntervalMs - data.serverNow;
		if (remain <= 0) return '可前往复扫';
		const mins = Math.ceil(remain / 60_000);
		const h = Math.floor(mins / 60);
		const m = mins % 60;
		return h > 0 ? `冷却 ${h}h${m}m` : `冷却 ${m}m`;
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.metaKey || e.ctrlKey || e.altKey) return;
		if (viewMode !== 'selfcheck') return;
		const tag = (e.target as HTMLElement | null)?.tagName;
		if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
		const current = practiceQueue[0];
		if (!current) return;

		if (e.key === ' ') {
			e.preventDefault();
			revealed = !revealed;
		} else if (e.key === 'ArrowRight' && revealed) {
			e.preventDefault();
			markRecalledThisRound();
		} else if (e.key === 'ArrowLeft' && revealed) {
			e.preventDefault();
			requeueThisRound();
		} else if (e.key === 'p' || e.key === 'P') {
			e.preventDefault();
			speakWord(current.word.word, data.user.speechAccent);
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<svelte:head>
	<title>Unit {data.unit.unitIndex} · {data.deck.title}</title>
</svelte:head>

<div class="unit-header card">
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
		<div class="seg-group">
			<button
				type="button"
				class="seg-btn"
				class:active={viewMode === 'study'}
				onclick={() => (viewMode = 'study')}
			>
				精学
			</button>
			<button
				type="button"
				class="seg-btn"
				class:active={viewMode === 'selfcheck'}
				onclick={() => (viewMode = 'selfcheck')}
			>
				自测
			</button>
		</div>
	</div>
</div>

{#if errorMsg}
	<div class="alert alert-error" style="margin-top: 12px;">{errorMsg}</div>
{/if}

{#if viewMode === 'study'}
	<div class="study-list">
		{#each items as item, idx}
			<article
				class="card stagger-item word-card"
				class:mastered={item.progress.status === 'mastered'}
				style:--i={Math.min(idx, 6)}
			>
				<div class="wc-head">
					<div class="wc-word-group">
						<strong class="wc-word">{item.word.word}</strong>
						<span class="mono wc-phonetic">{item.word.phonetic}</span>
						<SpeakButton word={item.word.word} accent={data.user.speechAccent} variant="icon" title="朗读发音" />
						<span class="badge tabular">★{item.word.frequency}</span>
						{#each item.word.tags as tag}
							<span class="badge">{tag}</span>
						{/each}
					</div>

					<div class="wc-status">
						{#if item.progress.status === 'mastered'}
							<span class="badge badge-moss">已掌握 (3/3)</span>
						{:else}
							<span class="badge badge-sage tabular">
								连击 {item.progress.knownStreak}/3
							</span>
							<span class="badge badge-ochre tabular">
								{cooldownText(item.progress.lastSweepAt, item.progress.status)}
							</span>
							{#if item.progress.knownStreak > 0}
								<button
									type="button"
									class="btn btn-ghost btn-sm"
									onclick={() => resetStreak(item.word.id)}
								>
									重置连击
								</button>
							{/if}
						{/if}
					</div>
				</div>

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
						class="textarea"
						rows="2"
						placeholder="添加助记笔记…"
						bind:value={noteDrafts[item.word.id]}
						onblur={() => {
							if ((noteDrafts[item.word.id] || '') !== item.progress.note) {
								saveNote(item.word.id);
							}
						}}
					></textarea>
					<button
						type="button"
						class="btn btn-sm"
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
{:else}
	<div class="selfcheck-controls">
		<label class="toggle-label">
			<input
				type="checkbox"
				checked={onlyUnmastered}
				onchange={(e) => {
					onlyUnmastered = (e.currentTarget as HTMLInputElement).checked;
					resetPracticeQueue(items, onlyUnmastered);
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
			onclick={() => resetPracticeQueue(items, onlyUnmastered)}
		>
			重新开始
		</button>
	</div>

	{#if practiceQueue.length > 0}
		{@const current = practiceQueue[0]}
		<div class="selfcheck-stage">
			<div class="card selfcheck-card">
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

				{#if !revealed}
					<div class="sc-dock">
						<button type="button" class="btn btn-primary reveal-btn" onclick={() => (revealed = true)}>
							查看释义与例句 <span class="kbd-hint">(Space)</span>
						</button>
					</div>
				{:else}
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

						<div class="sc-dock">
							<div class="sc-actions">
								<button type="button" class="btn btn-clay" onclick={requeueThisRound}>
									← 还没记住
								</button>
								<button type="button" class="btn btn-primary" onclick={markRecalledThisRound}>
									想起来了 →
								</button>
							</div>
						</div>
					</div>
				{/if}
			</div>
		</div>
	{:else}
		<div class="card empty-practice">
			<h3>本轮自测已完成</h3>
			<p class="muted">
				需要巩固掌握可在冷却期满后前往 <a href={`/decks/${data.deck.id}/sweep`}>复扫</a>。
			</p>
			<button
				type="button"
				class="btn btn-primary"
				style="margin-top: 12px;"
				onclick={() => resetPracticeQueue(items, onlyUnmastered)}
			>
				再来一轮
			</button>
		</div>
	{/if}
{/if}

<style>
	.unit-header {
		display: flex;
		flex-direction: column;
		gap: 12px;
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

	.study-list {
		margin-top: 18px;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.word-card {
		display: flex;
		flex-direction: column;
		gap: 12px;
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
		padding: 12px 14px;
		border-radius: var(--radius-sm);
		background: var(--bg-subtle);
		border-left: 3px solid var(--accent-sage);
		display: flex;
		flex-direction: column;
		gap: 4px;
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
		align-items: start;
	}

	.selfcheck-controls {
		margin-top: 16px;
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
		margin-top: 18px;
		display: flex;
		justify-content: center;
	}

	.selfcheck-card {
		width: 100%;
		max-width: 640px;
		padding: 26px;
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.sc-top {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}

	.sc-word-area {
		text-align: center;
		padding: 14px 8px;
	}

	.sc-word {
		font-size: clamp(28px, 8vw, 36px);
		font-weight: 700;
		overflow-wrap: anywhere;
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
		padding: 12px;
		width: 100%;
	}

	.sc-revealed {
		display: flex;
		flex-direction: column;
		gap: 14px;
		border-top: 1px solid var(--border-color);
		padding-top: 16px;
	}

	.sc-actions {
		display: flex;
		justify-content: space-between;
		gap: 10px;
		margin-top: 6px;
		flex-wrap: wrap;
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
	}

	@media (max-width: 720px) {
		.selfcheck-stage {
			margin-top: 14px;
			padding-bottom: calc(84px + env(safe-area-inset-bottom));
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
			min-height: 46px;
		}

		.sc-dock .sc-actions {
			display: grid;
			grid-template-columns: 1fr 1fr;
			gap: 10px;
			margin-top: 0;
		}

		.sc-dock .sc-actions .btn {
			min-height: 46px;
			font-size: 14px;
			padding: 8px 10px;
		}
	}
</style>
