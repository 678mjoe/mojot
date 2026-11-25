<script lang="ts">
	import { onMount } from 'svelte';
	import { fade, fly, slide } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { invalidate } from '$app/navigation';
	import { modalDialog, portal } from '$lib/client/portal';
	import { setCurrentActivity } from '$lib/client/presence';
	import SpeakButton from '$lib/components/SpeakButton.svelte';
	import {
		buildOneNotePerWordFiles,
		buildSingleObsidianMarkdown,
		type ObsidianExportItem
	} from '$lib/obsidian/markdown';
	import { buildObsidianZip } from '$lib/obsidian/zip';
	import type { WordEntry, WordProgressRecord } from '$lib/types';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	let progressList = $state<WordProgressRecord[]>([]);
	let statusTab = $state<'unknown' | 'mastered' | 'all'>('unknown');
	let query = $state('');
	let freqFilter = $state<number>(0);
	let tagFilter = $state('');
	let streakFilter = $state<'all' | '0' | '1' | '2'>('all');
	let expandedId = $state<string | null>(null);
	let noteDrafts = $state<Record<string, string>>({});
	let savingId = $state<string | null>(null);
	let savedNoteId = $state<string | null>(null);
	let actionErr = $state('');
	let confirmingResetId = $state<string | null>(null);
	let resettingId = $state<string | null>(null);

	// Obsidian export modal state
	let showExportModal = $state(false);
	let exportMode = $state<'single' | 'per_word'>('single');
	let exportScope = $state<'unknown' | 'all'>('unknown');
	let exportGroupBy = $state<'unit' | 'alpha' | 'frequency'>('unit');
	let exportIncludeNotes = $state(true);
	let localExportBusy = $state(false);
	let localExportResult = $state('');
	let localExportErr = $state('');

	$effect(() => {
		progressList = data.progressList;
		const drafts: Record<string, string> = {};
		for (const p of data.progressList) {
			drafts[p.wordId] = p.note;
		}
		noteDrafts = drafts;
	});

	onMount(() => {
		setCurrentActivity({
			activityType: 'reviewing',
			currentDeckId: data.deck.id,
			currentDetail: `浏览 ${data.deck.exam} 生词本`
		});
	});

	const wordMap = $derived(new Map(data.words.map((w) => [w.id, w])));

	const joinedItems = $derived.by(() => {
		const out: { word: WordEntry; progress: WordProgressRecord; unitLabel: string }[] = [];
		for (const p of progressList) {
			const w = wordMap.get(p.wordId);
			if (!w) continue;
			const unitLabel =
				p.unitSeq === 0
					? '已掌握归档'
					: !data.round1Completed
						? '待划分 Unit'
						: data.unitByWordId[w.id] || '未分配 Unit';
			out.push({ word: w, progress: p, unitLabel });
		}
		return out;
	});

	const allTags = $derived.by(() => {
		const s = new Set<string>();
		for (const it of joinedItems) {
			for (const t of it.word.tags) s.add(t);
		}
		return Array.from(s);
	});

	const filteredItems = $derived.by(() => {
		const q = query.trim().toLowerCase();
		return joinedItems.filter(({ word, progress }) => {
			if (statusTab !== 'all' && progress.status !== statusTab) return false;
			if (freqFilter > 0 && word.frequency !== freqFilter) return false;
			if (tagFilter && !word.tags.includes(tagFilter)) return false;
			if (streakFilter !== 'all' && String(progress.knownStreak) !== streakFilter) return false;
			if (q) {
				const haystack = [
					word.word,
					word.brief,
					word.example.en,
					word.example.cn,
					progress.note
				]
					.join(' ')
					.toLowerCase();
				if (!haystack.includes(q)) return false;
			}
			return true;
		});
	});

	const unknownTotal = $derived(progressList.filter((p) => p.status === 'unknown').length);
	const masteredTotal = $derived(progressList.filter((p) => p.status === 'mastered').length);

	const exportItems = $derived.by<ObsidianExportItem[]>(() =>
		joinedItems.filter((it) => (exportScope === 'unknown' ? it.progress.status === 'unknown' : true))
	);

	const exportPreview = $derived.by(() => {
		const sample = exportItems.slice(0, 8);
		if (exportMode === 'single') {
			return buildSingleObsidianMarkdown({
				deck: data.deck,
				items: sample,
				scope: exportScope,
				groupBy: exportGroupBy,
				includeNotes: exportIncludeNotes
			});
		}
		const files = buildOneNotePerWordFiles({
			deck: data.deck,
			items: sample,
			scope: exportScope,
			groupBy: exportGroupBy,
			includeNotes: exportIncludeNotes
		});
		const keys = Object.keys(files);
		const firstWordFile = keys.find((k) => k.startsWith('words/')) || keys[0];
		return `// 预览文件: ${firstWordFile}（共 ${Object.keys(files).length} 个预览文件）\n\n${files[firstWordFile] || ''}`;
	});

	function toggleExpand(wordId: string) {
		expandedId = expandedId === wordId ? null : wordId;
		confirmingResetId = null;
	}

	async function saveNote(wordId: string) {
		savingId = wordId;
		actionErr = '';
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
			progressList = progressList.map((p) =>
				p.wordId === wordId ? { ...p, note: noteDrafts[wordId] || '' } : p
			);
			savedNoteId = wordId;
			setTimeout(() => {
				if (savedNoteId === wordId) savedNoteId = null;
			}, 1500);
		} catch (e) {
			actionErr = e instanceof Error ? e.message : '保存笔记失败';
		} finally {
			savingId = null;
		}
	}

	async function resetWordProgress(wordId: string) {
		resettingId = wordId;
		actionErr = '';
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
			if (!res.ok) throw new Error(String(json.error || '重置进度失败'));
			progressList = progressList.map((p) =>
				p.wordId === wordId
					? {
							...p,
							status: 'unknown',
							knownStreak: 0,
							lastSweepAt: Number(json.lastSweepAt ?? Date.now())
						}
					: p
			);
			confirmingResetId = null;
			await invalidate('vocab:deck-progress');
		} catch (e) {
			actionErr = e instanceof Error ? e.message : '重置进度失败';
		} finally {
			resettingId = null;
		}
	}

	function triggerDownload(blob: Blob, filename: string) {
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = filename;
		document.body.appendChild(a);
		a.click();
		a.remove();
		URL.revokeObjectURL(url);
	}

	function downloadObsidianExport() {
		const safeExam = data.deck.exam.replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]+/g, '') || data.deck.id;
		if (exportMode === 'single') {
			const md = buildSingleObsidianMarkdown({
				deck: data.deck,
				items: exportItems,
				scope: exportScope,
				groupBy: exportGroupBy,
				includeNotes: exportIncludeNotes
			});
			triggerDownload(new Blob([md], { type: 'text/markdown;charset=utf-8' }), `${safeExam}-生词本.md`);
			return;
		}

		const files = buildOneNotePerWordFiles({
			deck: data.deck,
			items: exportItems,
			scope: exportScope,
			groupBy: exportGroupBy,
			includeNotes: exportIncludeNotes
		});
		const zipBytes = buildObsidianZip(files);
		const bufferCopy = new Uint8Array(zipBytes).buffer;
		triggerDownload(
			new Blob([bufferCopy], { type: 'application/zip' }),
			`${safeExam}-obsidian-notes.zip`
		);
	}

	async function exportToLocalDir() {
		localExportBusy = true;
		localExportResult = '';
		localExportErr = '';
		try {
			const res = await fetch('/api/export/local', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					deckId: data.deck.id,
					mode: exportMode,
					scope: exportScope,
					groupBy: exportGroupBy,
					includeNotes: exportIncludeNotes
				})
			});
			const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
			if (!res.ok) throw new Error(String(json.error || '本地导出失败'));
			localExportResult = `已直接写入 ${json.wordCount} 个词（${json.fileCount} 个文件）到：${json.exportDir}`;
		} catch (e) {
			localExportErr = e instanceof Error ? e.message : '写入失败';
		} finally {
			localExportBusy = false;
		}
	}
</script>

<svelte:window
	onkeydown={(e) => {
		if (showExportModal && e.key === 'Escape') {
			e.preventDefault();
			showExportModal = false;
		}
	}}
/>

<svelte:head>
	<title>生词总表 & Obsidian 导出 · {data.deck.title} · Mojot</title>
</svelte:head>

<div class="hub-head card">
	<div class="head-top">
		<h1>生词本</h1>
		<button type="button" class="btn btn-primary" onclick={() => (showExportModal = true)}>
			导出 Obsidian
		</button>
	</div>

	<div class="filters">
		<div class="seg-group">
			<button
				type="button"
				class="seg-btn"
				class:active={statusTab === 'unknown'}
				onclick={() => (statusTab = 'unknown')}
			>
				未掌握 {unknownTotal}
			</button>
			<button
				type="button"
				class="seg-btn"
				class:active={statusTab === 'mastered'}
				onclick={() => (statusTab = 'mastered')}
			>
				已掌握 {masteredTotal}
			</button>
			<button
				type="button"
				class="seg-btn"
				class:active={statusTab === 'all'}
				onclick={() => (statusTab = 'all')}
			>
				全部 {unknownTotal + masteredTotal}
			</button>
		</div>

		<div class="filter-inputs">
			<input
				class="input filter-search"
				placeholder="搜索单词、释义或笔记…"
				bind:value={query}
			/>
			<select class="select filter-select" bind:value={freqFilter}>
				<option value={0}>全部考频</option>
				<option value={5}>★★★★★ 高频</option>
				<option value={4}>★★★★</option>
				<option value={3}>★★★</option>
			</select>
			<select class="select filter-select" bind:value={tagFilter}>
				<option value="">全部标签</option>
				{#each allTags as t}
					<option value={t}>{t}</option>
				{/each}
			</select>
			<select class="select filter-select" bind:value={streakFilter}>
				<option value="all">全部连击</option>
				<option value="0">0/3 未复扫</option>
				<option value="1">1/3 复扫中</option>
				<option value="2">2/3 差一步</option>
			</select>
		</div>
	</div>
</div>

{#if actionErr}
	<div class="alert alert-error" style="margin-top: 12px;">{actionErr}</div>
{/if}

{#if filteredItems.length === 0}
	<div class="card empty-box">
		<p class="muted">暂无匹配的生词。</p>
	</div>
{:else}
	<div class="items-list">
		{#each filteredItems as { word, progress, unitLabel }}
			{@const isOpen = expandedId === word.id}
			<article class="card card-hover item-row" class:is-open={isOpen}>
				<div class="item-main">
					<div class="item-left">
						<button
							type="button"
							class="word-btn"
							aria-expanded={isOpen}
							onclick={() => toggleExpand(word.id)}
						>
							<strong>{word.word}</strong>
							<span class="mono muted-sm">{word.phonetic}</span>
						</button>
						<span class="speak-wrap">
							<SpeakButton word={word.word} accent={data.user.speechAccent} variant="icon" title="朗读发音" />
						</span>
						<span class="badge">{unitLabel}</span>
						<span class="badge {progress.status === 'mastered' ? 'badge-moss' : 'badge-sage'} tabular">
							{progress.status === 'mastered' ? '已掌握' : `连击 ${progress.knownStreak}/3`}
						</span>
					</div>

					<div class="item-right">
						<div class="item-brief">{word.brief}</div>
						<svg
							class="expand-chevron"
							class:open={isOpen}
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"
						>
							<polyline points="6 9 12 15 18 9" />
						</svg>
					</div>
				</div>

				{#if isOpen}
					<div class="item-detail" transition:slide={{ duration: 200, easing: cubicOut }}>
						<div class="meanings">
							{#each word.meanings as m}
								<div><span class="mono pos">{m.pos}</span> {m.cn}</div>
							{/each}
						</div>
						<div class="example-box">
							<span class="scene">{word.example.scene}</span>
							<div>{word.example.en}</div>
							<div class="muted-sm">{word.example.cn}</div>
						</div>
						{#if word.tip}
							<div class="tip"><strong>提示：</strong>{word.tip}</div>
						{/if}
						<div class="note-row">
							<textarea
								class="textarea note-textarea"
								rows="2"
								placeholder="添加助记笔记…（⌘/Ctrl + Enter 保存）"
								bind:value={noteDrafts[word.id]}
								onkeydown={(e) => {
									if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
										e.preventDefault();
										saveNote(word.id);
									}
								}}
								onblur={() => {
									if ((noteDrafts[word.id] || '') !== progress.note) {
										saveNote(word.id);
									}
								}}
							></textarea>
							<button
								type="button"
								class="btn btn-sm note-save-btn"
								class:is-saved={savedNoteId === word.id}
								title="保存笔记 (⌘/Ctrl + Enter)"
								disabled={savingId === word.id}
								onclick={() => saveNote(word.id)}
							>
								{savingId === word.id
									? '保存中…'
									: savedNoteId === word.id
										? '已保存 ✓'
										: '保存'}
							</button>
						</div>

						{#if progress.status === 'mastered' || progress.knownStreak > 0}
							<div class="detail-footer">
								{#if confirmingResetId === word.id}
									<div class="reset-confirm">
										<span class="reset-confirm-text">将连击归零并重新加入复扫队列？</span>
										<div class="reset-confirm-actions">
											<button
												type="button"
												class="btn btn-ghost btn-sm"
												disabled={resettingId === word.id}
												onclick={() => (confirmingResetId = null)}
											>
												取消
											</button>
											<button
												type="button"
												class="btn btn-clay-soft btn-sm"
												disabled={resettingId === word.id}
												onclick={() => resetWordProgress(word.id)}
											>
												{resettingId === word.id ? '重置中…' : '确认重置'}
											</button>
										</div>
									</div>
								{:else}
									<button
										type="button"
										class="reset-link-btn"
										onclick={() => (confirmingResetId = word.id)}
									>
										重新学习（重置进度）
									</button>
								{/if}
							</div>
						{/if}
					</div>
				{/if}
			</article>
		{/each}
	</div>
{/if}

{#if showExportModal}
	<div class="portal-host" use:portal>
		<div
			class="modal-backdrop"
			role="presentation"
			transition:fade={{ duration: 160 }}
			onclick={(e) => {
				if (e.target === e.currentTarget) showExportModal = false;
			}}
		>
			<div
				class="modal card"
				role="dialog"
				aria-modal="true"
				aria-label="导出 Obsidian"
				tabindex="-1"
				use:modalDialog
				transition:fly={{ y: 12, duration: 220, easing: cubicOut }}
			>
			<div class="modal-head">
				<h2>导出 Obsidian · {exportItems.length} 词</h2>
				<button type="button" class="btn btn-ghost btn-sm" onclick={() => (showExportModal = false)}>
					关闭
				</button>
			</div>

			<div class="modal-options">
				<div class="opt-group">
					<span class="opt-label">格式</span>
					<div class="seg-group" style="align-self: flex-start;">
						<button
							type="button"
							class="seg-btn"
							class:active={exportMode === 'single'}
							onclick={() => (exportMode = 'single')}
						>
							单文件 (.md)
						</button>
						<button
							type="button"
							class="seg-btn"
							class:active={exportMode === 'per_word'}
							onclick={() => (exportMode = 'per_word')}
						>
							一词一笔记 (.zip)
						</button>
					</div>
				</div>

				<div class="opt-grid">
					<label class="opt-group">
						<span class="opt-label">范围</span>
						<select class="select" bind:value={exportScope}>
							<option value="unknown">仅未掌握 ({unknownTotal})</option>
							<option value="all">全部生词 ({unknownTotal + masteredTotal})</option>
						</select>
					</label>

					<label class="opt-group">
						<span class="opt-label">分组</span>
						<select class="select" bind:value={exportGroupBy} disabled={exportMode === 'per_word'}>
							<option value="unit">按 Unit 分组</option>
							<option value="alpha">按首字母 A–Z</option>
							<option value="frequency">按考频分级</option>
						</select>
					</label>
				</div>

				<label class="toggle-note">
					<input type="checkbox" bind:checked={exportIncludeNotes} />
					<span>包含个人笔记</span>
				</label>
			</div>

			<div class="preview-wrap">
				<div class="opt-label">预览</div>
				<pre class="preview-code">{exportPreview}</pre>
			</div>

			{#if localExportErr}
				<div class="alert alert-error">{localExportErr}</div>
			{/if}
			{#if localExportResult}
				<div class="alert alert-success">{localExportResult}</div>
			{/if}

			<div class="modal-actions">
				{#if data.localExportEnabled}
					<button
						type="button"
						class="btn"
						disabled={localExportBusy || exportItems.length === 0}
						onclick={exportToLocalDir}
					>
						{localExportBusy ? '写入中…' : '写入本地目录'}
					</button>
				{/if}
				<button
					type="button"
					class="btn btn-primary"
					disabled={exportItems.length === 0}
					onclick={downloadObsidianExport}
				>
					{exportMode === 'single' ? '下载 .md' : '下载 .zip'}
				</button>
			</div>
		</div>
	</div>
	</div>
{/if}

<style>
	.hub-head {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.head-top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
	}

	h1 {
		margin: 0;
		font-size: 21px;
	}

	.muted {
		margin: 0;
		font-size: 13px;
		color: var(--ink-secondary);
	}

	.muted-sm {
		font-size: 12px;
		color: var(--ink-secondary);
	}

	.filters {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 10px 12px;
		flex-wrap: wrap;
		padding-top: 10px;
		border-top: 1px solid var(--border-color);
	}

	.filters .seg-group {
		height: 36px;
		align-items: center;
		flex-shrink: 0;
	}

	.filters .seg-btn {
		height: 28px;
		display: inline-flex;
		align-items: center;
		padding: 0 11px;
	}

	.filter-inputs {
		flex: 1 1 460px;
		display: flex;
		gap: 8px;
		flex-wrap: nowrap;
		justify-content: flex-end;
		align-items: center;
		min-width: 0;
	}

	.filter-search {
		flex: 1 1 160px;
		min-width: 150px;
		max-width: 240px;
		width: auto;
		height: 36px;
		padding: 6px 12px;
		font-size: 13px;
	}

	.filter-select {
		width: auto;
		height: 36px;
		padding: 6px 10px;
		font-size: 13px;
		flex-shrink: 0;
	}

	.items-list {
		margin-top: 16px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.item-row {
		padding: 14px 16px;
	}

	.item-main {
		position: relative;
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
		cursor: pointer;
	}

	.item-left {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.word-btn {
		border: none;
		background: transparent;
		cursor: pointer;
		display: inline-flex;
		align-items: baseline;
		gap: 8px;
		padding: 0;
		font-size: 17px;
		color: inherit;
	}

	.word-btn::after {
		content: '';
		position: absolute;
		inset: -14px -16px -12px -16px;
		border-radius: var(--radius-md);
	}

	.speak-wrap {
		position: relative;
		z-index: 2;
		display: inline-flex;
	}

	.item-right {
		display: flex;
		align-items: center;
		gap: 10px;
		min-width: 0;
		margin-left: auto;
	}

	.item-brief {
		font-size: 14px;
		color: var(--ink-secondary);
	}

	.expand-chevron {
		width: 16px;
		height: 16px;
		color: var(--ink-muted);
		flex-shrink: 0;
		transition:
			transform 0.18s var(--ease-smooth),
			color 0.15s ease;
	}

	.expand-chevron.open {
		transform: rotate(180deg);
		color: var(--accent-sage-ink);
	}

	.item-detail {
		position: relative;
		z-index: 2;
		margin-top: 12px;
		padding-top: 12px;
		border-top: 1px solid var(--border-color);
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.pos {
		color: var(--accent-sage-ink);
		font-weight: 600;
		margin-right: 6px;
	}

	.example-box {
		position: relative;
		padding: 10px 12px 10px 18px;
		background: var(--bg-subtle);
		border-radius: var(--radius-sm);
	}

	.example-box::before {
		content: '';
		position: absolute;
		left: 7px;
		top: 9px;
		bottom: 9px;
		width: 3px;
		border-radius: 999px;
		background: var(--accent-sage);
	}

	.scene {
		font-size: 11px;
		font-weight: 600;
		color: var(--accent-sage-ink);
	}

	.tip {
		font-size: 13px;
		color: var(--ink-secondary);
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

	.detail-footer {
		display: flex;
		justify-content: flex-end;
		align-items: center;
		padding-top: 6px;
		border-top: 1px dashed var(--border-color);
	}

	.reset-link-btn {
		border: none;
		background: transparent;
		padding: 4px 6px;
		font-size: 12.5px;
		color: var(--ink-muted);
		cursor: pointer;
		border-radius: var(--radius-xs);
		transition:
			color 0.15s ease,
			background-color 0.15s ease;
	}

	.reset-link-btn:hover {
		color: var(--accent-clay);
		background: var(--accent-clay-soft);
	}

	.reset-confirm {
		width: 100%;
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 10px;
		flex-wrap: wrap;
	}

	.reset-confirm-text {
		font-size: 12.5px;
		color: var(--accent-clay);
	}

	.reset-confirm-actions {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.empty-box {
		margin-top: 18px;
		text-align: center;
		padding: 36px;
	}

	.portal-host {
		display: contents;
	}

	.modal-backdrop {
		position: fixed;
		inset: 0;
		background: rgba(15, 23, 42, 0.48);
		backdrop-filter: blur(4px);
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 16px;
		z-index: 100;
	}

	.modal {
		width: 100%;
		max-width: 720px;
		max-height: calc(100dvh - 32px);
		overflow-y: auto;
		background: var(--bg-surface);
		display: flex;
		flex-direction: column;
		gap: 14px;
		box-shadow: var(--shadow-md);
		outline: none;
	}

	.modal-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}

	.modal-head h2 {
		margin: 0;
		font-size: 18px;
	}

	.modal-options {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}

	.opt-group {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.opt-label {
		font-size: 12px;
		font-weight: 600;
		color: var(--ink-secondary);
	}

	.opt-grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 12px;
	}

	.toggle-note {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-size: 13px;
		cursor: pointer;
	}

	.preview-code {
		margin: 0;
		padding: 12px;
		border-radius: var(--radius-sm);
		background: var(--bg-subtle);
		border: 1px solid var(--border-color);
		font-family: var(--font-mono);
		font-size: 12px;
		max-height: 220px;
		overflow: auto;
		white-space: pre-wrap;
	}

	.modal-actions {
		display: flex;
		justify-content: flex-end;
		gap: 10px;
		flex-wrap: wrap;
	}

	@media (max-width: 860px) {
		.filter-inputs {
			flex: 1 1 100%;
			display: grid;
			grid-template-columns: 1fr repeat(3, minmax(0, auto));
			justify-content: stretch;
		}

		.filter-search {
			max-width: none;
			width: 100%;
		}
	}

	@media (max-width: 640px) {
		.filters .seg-group {
			width: 100%;
			display: grid;
			grid-template-columns: repeat(3, 1fr);
			height: auto;
		}

		.filters .seg-btn {
			height: auto;
			min-height: 36px;
			justify-content: center;
		}

		.filter-inputs {
			grid-template-columns: repeat(3, minmax(0, 1fr));
			gap: 8px;
		}

		.filter-search {
			grid-column: 1 / -1;
			height: 40px;
			font-size: 14px;
		}

		.filter-select {
			width: 100%;
			height: 38px;
			padding: 6px 8px;
			font-size: 13px;
		}

		.opt-grid {
			grid-template-columns: 1fr;
		}

		.modal {
			padding: 16px;
			gap: 12px;
		}

		.preview-code {
			max-height: 160px;
		}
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
</style>
