<script lang="ts">
	import { onMount } from 'svelte';
	import { invalidate } from '$app/navigation';
	import { setCurrentActivity } from '$lib/client/presence';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();
	let unitSize = $state(25);
	let busy = $state(false);
	let msg = $state('');
	let err = $state('');

	$effect(() => {
		unitSize = data.deckState.unitSize;
	});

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

<svelte:head>
	<title>动态 Unit 精学 · {data.deck.title}</title>
</svelte:head>

<div class="card study-head">
	<div class="head-top">
		<h1>Unit 精学</h1>
	</div>

	<div class="controls-bar">
		<div class="stats-row">
			<span class="badge badge-clay tabular">待掌握 {data.unknownCount}</span>
			<span class="badge badge-moss tabular">已掌握 {data.masteredCount}</span>
			<span class="badge badge-sage tabular">{data.units.length} 组</span>
		</div>

		<div class="right-controls">
			<label class="size-label">
				<span>每组</span>
				<select
					class="select"
					style="width: auto; padding: 5px 10px; font-size: 13px;"
					value={unitSize}
					disabled={busy}
					onchange={(e) => updateUnitSize(Number((e.currentTarget as HTMLSelectElement).value))}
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
				onclick={rebalanceUnits}
			>
				重新均分
			</button>
		</div>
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
	<div class="units-grid">
		{#each data.units as unit, idx}
			{@const masteredPct = unit.totalCount
				? Math.round((unit.masteredCount / unit.totalCount) * 100)
				: 0}
			<a
				href={`/decks/${data.deck.id}/study/unit/${unit.unitIndex}`}
				class="card card-hover stagger-item unit-card"
				style:--i={idx}
			>
				<div class="unit-top">
					<strong class="unit-title">Unit {unit.unitIndex}</strong>
					<span class="badge tabular">{unit.totalCount} 词</span>
				</div>

				<div class="preview-words">{unit.previewWords.join(' · ')}…</div>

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

<style>
	.study-head {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	h1 {
		margin: 0 0 4px;
		font-size: 21px;
	}

	.muted {
		margin: 0;
		font-size: 13px;
		color: var(--ink-secondary);
		max-width: 760px;
	}

	.controls-bar {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
		padding-top: 8px;
		border-top: 1px solid var(--border-color);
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
		grid-template-columns: repeat(auto-fill, minmax(min(270px, 100%), 1fr));
		gap: 14px;
	}

	.unit-card {
		display: flex;
		flex-direction: column;
		gap: 12px;
		color: inherit;
		transition: border-color 0.15s ease, transform 0.12s ease;
	}

	.unit-card:hover {
		text-decoration: none;
		border-color: var(--accent-sage);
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
</style>
