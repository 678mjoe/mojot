<script lang="ts">
	import { onMount } from 'svelte';
	import { goto, invalidate } from '$app/navigation';
	import { setCurrentActivity } from '$lib/client/presence';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	let unitSize = $state(25);
	let busy = $state(false);
	let msg = $state('');
	let err = $state('');
	let focusedUnitIdx = $state(0);
	let unitsGridEl = $state<HTMLDivElement | null>(null);
	const screenPct = $derived(
		data.deck.wordCount
			? Math.min(100, Math.round((data.deckState.round1Cursor / data.deck.wordCount) * 100))
			: 0
	);

	$effect(() => {
		unitSize = data.deckState.unitSize;
		if (focusedUnitIdx >= data.units.length) {
			focusedUnitIdx = 0;
		}
	});

	function moveUnitFocus(nextIdx: number) {
		if (data.units.length === 0) return;
		const clamped = Math.max(0, Math.min(data.units.length - 1, nextIdx));
		focusedUnitIdx = clamped;
		const card = unitsGridEl?.querySelector<HTMLElement>(`[data-unit-idx="${clamped}"]`);
		card?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
	}

	function handleKeydown(e: KeyboardEvent) {
		if (e.metaKey || e.ctrlKey || e.altKey) return;
		const target = e.target as HTMLElement | null;
		const tag = target?.tagName;
		if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
			return;
		}

		if (!data.round1Completed) {
			if (!e.repeat && e.key === 'Enter' && tag !== 'A' && tag !== 'BUTTON') {
				e.preventDefault();
				goto(`/decks/${data.deck.id}/screen`);
			}
			return;
		}

		if (data.units.length === 0) return;

		if (e.key === 'j' || e.key === 'J' || e.key === 'ArrowDown' || e.key === 'ArrowRight') {
			e.preventDefault();
			moveUnitFocus(focusedUnitIdx + 1);
		} else if (e.key === 'k' || e.key === 'K' || e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
			e.preventDefault();
			moveUnitFocus(focusedUnitIdx - 1);
		} else if (!e.repeat && e.key === 'Enter' && tag !== 'A' && tag !== 'BUTTON') {
			e.preventDefault();
			const u = data.units[focusedUnitIdx];
			if (u) goto(`/decks/${data.deck.id}/study/unit/${u.unitIndex}`);
		} else if (!e.repeat && e.key >= '1' && e.key <= '9') {
			const n = Number(e.key);
			if (n >= 1 && n <= data.units.length) {
				e.preventDefault();
				goto(`/decks/${data.deck.id}/study/unit/${data.units[n - 1].unitIndex}`);
			}
		}
	}

	onMount(() => {
		setCurrentActivity({
			activityType: 'studying',
			currentDeckId: data.deck.id,
			currentDetail: `查看动态 Unit (${data.deck.exam})`
		});
	});

	async function updateUnitSize(nextSize: number) {
		unitSize = nextSize;
		busy = true;
		msg = '';
		err = '';
		try {
			const res = await fetch('/api/progress', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					action: 'update_unit_size',
					deckId: data.deck.id,
					unitSize: nextSize
				})
			});
			if (!res.ok) throw new Error('更新 Unit 容量失败');
			await invalidate('vocab:deck-progress');
			msg = `已调整为每 Unit ${nextSize} 词并重新切片。`;
		} catch (e) {
			err = e instanceof Error ? e.message : '操作失败';
		} finally {
			busy = false;
		}
	}

	async function rebalanceUnits() {
		busy = true;
		msg = '';
		err = '';
		try {
			const res = await fetch('/api/progress', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					action: 'rebalance_units',
					deckId: data.deck.id
				})
			});
			const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
			if (!res.ok) throw new Error(String(json.error || '重排失败'));
			await invalidate('vocab:deck-progress');
			msg = `已将剩余 ${json.activeCount ?? 0} 个未掌握生词重新均匀分配至各 Unit，已掌握词已归档。`;
		} catch (e) {
			err = e instanceof Error ? e.message : '操作失败';
		} finally {
			busy = false;
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<svelte:head>
	<title>动态 Unit 精学 · {data.deck.title} · Mojot</title>
</svelte:head>

{#if !data.round1Completed}
	<div class="card locked-stage">
		<div class="locked-pill">
			<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
				<rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
				<path d="M7 11V7a5 5 0 0 1 10 0v4" />
			</svg>
			<span>第一遍全扫完成后自动切片</span>
		</div>
		<h1>完成第一遍全库扫词后划分个人 Unit</h1>
		<p class="locked-desc">
			动态 Unit 会在第一遍全库扫完后，按每组 {unitSize} 词将你标红的生词（目前已标红 {data.unknownCount} 词）统一均匀切分，避免筛到一半时分组失衡。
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
					先看已标红生词 ({data.unknownCount})
				</a>
			{/if}
		</div>
	</div>
{:else}
<div class="card study-head">
	<div class="head-left">
		<h1>Unit 精学</h1>
		<div class="stats-row">
			<span class="badge badge-clay tabular">待掌握 {data.unknownCount}</span>
			<span class="badge badge-moss tabular">已掌握 {data.masteredCount}</span>
			<span class="badge badge-sage tabular">{data.units.length} 组</span>
		</div>
	</div>

	<div class="right-controls">
		<label class="size-label">
			<span>每组</span>
			<select
				class="select"
				style="width: auto; padding: 5px 10px; font-size: 13px;"
				value={unitSize}
				disabled={busy}
				onchange={(e) => {
					const sel = e.currentTarget as HTMLSelectElement;
					updateUnitSize(Number(sel.value));
					sel.blur();
				}}
			>
				{#each [15, 20, 25, 30, 40, 50] as n}
					<option value={n}>{n} 词</option>
				{/each}
			</select>
		</label>
		<button
			type="button"
			class="btn btn-sm"
			disabled={busy || data.units.length === 0}
			onclick={(e) => {
				(e.currentTarget as HTMLButtonElement).blur();
				rebalanceUnits();
			}}
		>
			重新均分
		</button>
	</div>
</div>

{#if err}
	<div class="alert alert-error" style="margin-top: 14px;">{err}</div>
{/if}
{#if msg}
	<div class="alert alert-success" style="margin-top: 14px;">{msg}</div>
{/if}

{#if data.units.length === 0}
	<div class="card empty-box">
		<h3>暂无待精学 Unit</h3>
		<p class="muted">
			请先前往 <a href={`/decks/${data.deck.id}/screen`}>扫词</a> 标红需要巩固的单词。
		</p>
	</div>
{:else}
	<div class="units-grid" bind:this={unitsGridEl}>
		{#each data.units as unit, idx}
			{@const masteredPct = unit.totalCount
				? Math.round((unit.masteredCount / unit.totalCount) * 100)
				: 0}
			<a
				href={`/decks/${data.deck.id}/study/unit/${unit.unitIndex}`}
				class="card card-hover stagger-item unit-card"
				class:focused={idx === focusedUnitIdx}
				data-unit-idx={idx}
				style:--i={idx}
				onmouseenter={() => (focusedUnitIdx = idx)}
			>
				<div class="unit-top">
					<strong class="unit-title">Unit {unit.unitIndex}</strong>
					<span class="badge tabular">{unit.totalCount} 词</span>
				</div>

				<div class="preview-words">
					{unit.previewWords.join(' · ')}{unit.totalCount > unit.previewWords.length ? '…' : ''}
				</div>

				<div class="unit-prog">
					<div class="prog-meta tabular">
						<span>待掌握 {unit.unknownCount} · 已掌握 {unit.masteredCount}</span>
						<span>{masteredPct}%</span>
					</div>
					<div class="progress-track">
						<div class="progress-fill progress-fill-moss" style:width={`${masteredPct}%`}></div>
					</div>
				</div>
			</a>
		{/each}
	</div>
{/if}
{/if}

<style>
	.study-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px 16px;
		flex-wrap: wrap;
	}

	.head-left {
		display: flex;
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
		max-width: 760px;
	}

	.stats-row,
	.right-controls {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.size-label {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-size: 13px;
		color: var(--ink-secondary);
	}

	.units-grid {
		margin-top: 18px;
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(270px, 100%), 1fr));
		gap: 14px;
	}

	.unit-card {
		display: flex;
		flex-direction: column;
		gap: 12px;
		color: inherit;
		transition: border-color 0.15s ease, transform 0.12s ease;
	}

	.unit-card:hover,
	.unit-card.focused {
		text-decoration: none;
		border-color: var(--accent-sage);
	}

	.unit-card.focused {
		box-shadow: 0 0 0 1px var(--accent-sage);
	}

	.unit-top {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}

	.unit-title {
		font-size: 18px;
	}

	.preview-words {
		font-size: 13px;
		color: var(--ink-secondary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.unit-prog {
		margin-top: auto;
		display: flex;
		flex-direction: column;
		gap: 5px;
	}

	.prog-meta {
		display: flex;
		justify-content: space-between;
		font-size: 12px;
		color: var(--ink-secondary);
	}

	.empty-box {
		margin-top: 18px;
		text-align: center;
		padding: 36px 20px;
	}

	.empty-box h3 {
		margin: 0 0 8px;
	}

	.locked-stage {
		max-width: var(--stage-max);
		margin: 0 auto;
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
</style>
