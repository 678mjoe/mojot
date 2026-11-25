<script lang="ts">
	import { fade, fly } from 'svelte/transition';
	import { cubicOut } from 'svelte/easing';
	import { modalDialog, portal } from '$lib/client/portal';

	interface Props {
		open: boolean;
		userName: string;
		minSweepHours: number;
		firstDeckId?: string | null;
		onClose: () => void;
	}

	let { open, userName, minSweepHours, firstDeckId = null, onClose }: Props = $props();

	let step = $state(0);
	let direction = $state(1);
	const totalSteps = 4;

	$effect(() => {
		if (open) {
			step = 0;
			direction = 1;
		}
	});

	function goTo(next: number) {
		const clamped = Math.max(0, Math.min(totalSteps - 1, next));
		if (clamped === step) return;
		direction = clamped > step ? 1 : -1;
		step = clamped;
	}

	function handleKeydown(e: KeyboardEvent) {
		if (!open) return;
		if (e.key === 'Escape') {
			e.preventDefault();
			onClose();
		} else if (e.key === 'ArrowRight') {
			e.preventDefault();
			if (step < totalSteps - 1) goTo(step + 1);
		} else if (e.key === 'ArrowLeft') {
			e.preventDefault();
			if (step > 0) goTo(step - 1);
		}
	}
</script>

<svelte:window onkeydown={handleKeydown} />

{#if open}
	<div class="portal-host" use:portal>
		<div
			class="tour-backdrop"
			role="presentation"
			transition:fade={{ duration: 180 }}
			onclick={(e) => {
				if (e.target === e.currentTarget) onClose();
			}}
		>
			<div
				class="tour-dialog card"
				role="dialog"
				aria-modal="true"
				aria-label="新手使用导览"
				tabindex="-1"
				use:modalDialog
				transition:fly={{ y: 16, duration: 240, easing: cubicOut }}
			>
			<div class="tour-topbar">
				<span class="tour-step-tag tabular">步骤 {step + 1} / {totalSteps}</span>
				{#if step < totalSteps - 1}
					<button type="button" class="btn btn-ghost btn-sm" onclick={onClose}>跳过</button>
				{/if}
			</div>

			<div class="tour-viewport">
				{#key step}
					<div class="tour-stage" in:fly={{ x: direction * 20, duration: 220, easing: cubicOut }}>
						{#if step === 0}
							<div class="visual-box flow-visual">
								<div class="flow-node">
									<div class="node-circle node-sage">
										<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
											<path d="M3 7h18" />
											<path d="M3 12h12" />
											<path d="M3 17h15" />
										</svg>
									</div>
									<span>扫词</span>
								</div>
								<span class="flow-arrow" aria-hidden="true">→</span>
								<div class="flow-node">
									<div class="node-circle node-ochre">
										<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
											<rect x="3" y="3" width="7" height="7" rx="1.5" />
											<rect x="14" y="3" width="7" height="7" rx="1.5" />
											<rect x="3" y="14" width="7" height="7" rx="1.5" />
											<rect x="14" y="14" width="7" height="7" rx="1.5" />
										</svg>
									</div>
									<span>精学</span>
								</div>
								<span class="flow-arrow" aria-hidden="true">→</span>
								<div class="flow-node">
									<div class="node-circle node-moss">
										<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
											<path d="M20 6 9 17l-5-5" />
										</svg>
									</div>
									<span>复扫掌握</span>
								</div>
							</div>

							<h2>欢迎来到 Mojot，{userName}</h2>
							<p class="tour-desc">
								这里把记词拆成三步：先极速标红不认识的词，再按个人节奏分 Unit 结合例句精学，最后通过间隔复扫巩固记忆。
							</p>
						{:else if step === 1}
							<div class="visual-box screen-visual">
								<div class="mini-row">
									<div class="mini-left">
										<span class="mini-flag">不会</span>
										<strong class="mini-word">abandon</strong>
										<span class="mono mini-ipa">/əˈbændən/</span>
									</div>
									<span class="mini-brief">按住偷看简义</span>
								</div>
								<div class="mini-row muted-row">
									<div class="mini-left">
										<span class="mini-flag ghost">认识</span>
										<span class="mini-word">abstract</span>
										<span class="mono mini-ipa">/ˈæbstrækt/</span>
									</div>
									<span class="mini-brief dim">v. 抽象；n. 摘要</span>
								</div>
							</div>

							<h2>第一步：快速扫词</h2>
							<p class="tour-desc">
								每一遍扫词都会重新随机打乱词序。用 <span class="kbd">J</span>/<span class="kbd">K</span> 移动、<span class="kbd">Space</span> 标红、<span class="nowrap">按住 <span class="kbd">V</span></span> 或鼠标偷看简义；手机端可直接左右滑卡。
							</p>
						{:else if step === 2}
							<div class="visual-box unit-visual">
								<div class="mini-units">
									<div class="mini-unit">
										<strong>Unit 1</strong>
										<span>25 词</span>
									</div>
									<div class="mini-unit subtle">
										<strong>Unit 2</strong>
										<span>25 词</span>
									</div>
								</div>
								<div class="mini-example">
									<span class="mini-scene">校园与学术</span>
									<p>They had to abandon the old plan due to lack of funding.</p>
								</div>
							</div>

							<h2>第二步：动态分 Unit 精学</h2>
							<p class="tour-desc">
								系统只为你标红的生词按个人容量均匀划分 Unit。这里完整展开词性释义、情景例句、搭配提示、个人笔记与遮挡自测。
							</p>
						{:else}
							<div class="visual-box sweep-visual">
								<div class="streak-preview">
									<span class="s-dot on"></span>
									<span class="s-dot on"></span>
									<span class="s-dot on"></span>
									<span class="badge badge-ochre tabular">冷却 {minSweepHours}h</span>
									<span class="flow-arrow" aria-hidden="true">→</span>
									<span class="badge badge-moss">已掌握</span>
								</div>
							</div>

							<h2>第三步：间隔复扫，真正掌握</h2>
							<p class="tour-desc">
								在纯净复扫中每隔 {minSweepHours} 小时验证一次，连续 3 次判定认识才晋升「已掌握」。所有生词与笔记还可随时导出到 Obsidian。
							</p>
						{/if}
					</div>
				{/key}
			</div>

			<div class="tour-footer">
				<div class="tour-dots" role="tablist" aria-label="导览步骤">
					{#each Array.from({ length: totalSteps }) as _, idx}
						<button
							type="button"
							class="tour-dot"
							class:active={step === idx}
							onclick={() => goTo(idx)}
							aria-label={`第 ${idx + 1} 步`}
						></button>
					{/each}
				</div>

				<div class="tour-actions">
					{#if step > 0}
						<button type="button" class="btn btn-sm" onclick={() => goTo(step - 1)}>上一步</button>
					{/if}
					{#if step < totalSteps - 1}
						<button type="button" class="btn btn-primary btn-sm" onclick={() => goTo(step + 1)}>
							下一步 →
						</button>
					{:else}
						{#if firstDeckId}
							<button type="button" class="btn btn-sm" onclick={onClose}>先看总览</button>
							<a href={`/decks/${firstDeckId}/screen`} class="btn btn-primary btn-sm" onclick={onClose}>
								开始第一次扫词 →
							</a>
						{:else}
							<button type="button" class="btn btn-primary btn-sm" onclick={onClose}>开始使用</button>
						{/if}
					{/if}
				</div>
			</div>
		</div>
	</div>
	</div>
{/if}

<style>
	.portal-host {
		display: contents;
	}

	.tour-backdrop {
		position: fixed;
		inset: 0;
		width: 100vw;
		height: 100dvh;
		z-index: 100;
		background: rgba(15, 23, 42, 0.22);
		backdrop-filter: blur(8px);
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 16px;
	}

	:global([data-theme='dark']) .tour-backdrop {
		background: rgba(6, 10, 14, 0.62);
	}

	.tour-dialog {
		width: 100%;
		max-width: 520px;
		max-height: calc(100dvh - 32px);
		overflow-y: auto;
		border-radius: 20px;
		padding: 20px 24px 22px;
		background: var(--bg-surface);
		box-shadow:
			0 24px 64px -16px rgba(15, 23, 42, 0.18),
			0 4px 16px -4px rgba(15, 23, 42, 0.08);
		display: flex;
		flex-direction: column;
		gap: 16px;
		outline: none;
	}

	:global([data-theme='dark']) .tour-dialog {
		box-shadow:
			0 28px 64px -16px rgba(0, 0, 0, 0.65),
			0 4px 16px -4px rgba(0, 0, 0, 0.4);
	}

	.nowrap {
		white-space: nowrap;
	}

	.tour-topbar {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}

	.tour-step-tag {
		font-size: 12px;
		font-weight: 500;
		color: var(--ink-muted);
	}

	.tour-viewport {
		min-height: 230px;
		display: flex;
		flex-direction: column;
		justify-content: center;
	}

	.tour-stage {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.tour-stage h2 {
		margin: 0;
		font-size: 20px;
		font-weight: 650;
		color: var(--ink-primary);
	}

	.tour-desc {
		margin: 0;
		font-size: 14px;
		line-height: 1.65;
		color: var(--ink-secondary);
	}

	.visual-box {
		border-radius: 14px;
		border: 1px solid var(--border-color);
		background: var(--bg-subtle);
		padding: 18px;
	}

	.flow-visual {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 14px;
		padding: 22px 16px;
	}

	.flow-node {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		font-size: 12px;
		font-weight: 500;
		color: var(--ink-secondary);
	}

	.node-circle {
		width: 40px;
		height: 40px;
		border-radius: 999px;
		display: flex;
		align-items: center;
		justify-content: center;
		border: 1px solid var(--border-color);
		background: var(--bg-surface);
	}

	.node-sage {
		color: var(--accent-sage);
		border-color: var(--accent-sage-soft);
	}

	.node-ochre {
		color: var(--accent-ochre);
		border-color: var(--accent-ochre-soft);
	}

	.node-moss {
		color: var(--accent-moss);
		border-color: var(--accent-moss-soft);
	}

	.flow-arrow {
		color: var(--ink-muted);
		font-size: 15px;
	}

	.screen-visual {
		display: flex;
		flex-direction: column;
		gap: 8px;
		padding: 12px;
	}

	.mini-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
		padding: 9px 12px;
		border-radius: 10px;
		background: var(--bg-surface);
		border: 1px solid var(--border-color);
	}

	.mini-row.muted-row {
		opacity: 0.72;
	}

	.mini-left {
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
	}

	.mini-flag {
		padding: 2px 8px;
		border-radius: 999px;
		font-size: 11px;
		font-weight: 500;
		background: var(--accent-clay);
		color: #ffffff;
	}

	:global([data-theme='dark']) .mini-flag:not(.ghost) {
		color: #0f1418;
	}

	.mini-flag.ghost {
		background: var(--bg-subtle);
		color: var(--ink-secondary);
		border: 1px solid var(--border-color);
	}

	.mini-word {
		font-size: 14px;
	}

	.mini-ipa {
		font-size: 11px;
		color: var(--ink-muted);
	}

	.mini-brief {
		font-size: 11px;
		padding: 3px 8px;
		border-radius: 6px;
		background: var(--bg-subtle);
		color: var(--ink-muted);
		white-space: nowrap;
	}

	.mini-brief.dim {
		background: transparent;
		color: var(--ink-secondary);
	}

	.unit-visual {
		display: flex;
		flex-direction: column;
		gap: 10px;
		padding: 14px;
	}

	.mini-units {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 8px;
	}

	.mini-unit {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 8px 12px;
		border-radius: 10px;
		background: var(--bg-surface);
		border: 1px solid var(--border-color);
		font-size: 13px;
	}

	.mini-unit span {
		font-size: 12px;
		color: var(--ink-muted);
	}

	.mini-unit.subtle {
		opacity: 0.75;
	}

	.mini-example {
		position: relative;
		padding: 10px 12px 10px 18px;
		border-radius: 10px;
		background: var(--bg-surface);
		border: 1px solid var(--border-color);
	}

	.mini-example::before {
		content: '';
		position: absolute;
		left: 7px;
		top: 9px;
		bottom: 9px;
		width: 3px;
		border-radius: 999px;
		background: var(--accent-sage);
	}

	.mini-scene {
		font-size: 11px;
		font-weight: 600;
		color: var(--accent-sage-ink);
	}

	.mini-example p {
		margin: 3px 0 0;
		font-size: 13px;
		color: var(--ink-secondary);
	}

	.sweep-visual {
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 28px 16px;
	}

	.streak-preview {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
		justify-content: center;
	}

	.s-dot {
		width: 11px;
		height: 11px;
		border-radius: 999px;
		background: var(--accent-sage);
	}

	.tour-footer {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		padding-top: 12px;
		border-top: 1px solid var(--border-color);
		flex-wrap: wrap;
	}

	.tour-dots {
		display: flex;
		align-items: center;
		gap: 6px;
	}

	.tour-dot {
		position: relative;
		width: 6px;
		height: 6px;
		padding: 0;
		border: none;
		border-radius: 999px;
		background: var(--border-strong);
		cursor: pointer;
		transition:
			width 0.24s var(--ease-out-expo),
			background-color 0.2s var(--ease-smooth);
	}

	.tour-dot::before {
		content: '';
		position: absolute;
		inset: -12px -5px;
	}

	.tour-dot.active {
		width: 22px;
		background: var(--accent-sage);
	}

	.tour-actions {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	@media (max-width: 520px) {
		.tour-dialog {
			padding: 16px 18px 18px;
			border-radius: 18px;
		}

		.mini-ipa {
			display: none;
		}
	}
</style>
