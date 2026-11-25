<script lang="ts">
	import { enhance } from '$app/forms';
	import { onMount } from 'svelte';
	import { createEnhanceHandler } from '$lib/client/form';
	import { setCurrentActivity } from '$lib/client/presence';
	import PasswordInput from '$lib/components/PasswordInput.svelte';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	let sweepHours = $state(3);
	let copiedCode = $state('');
	let settingsClientError = $state('');
	let inviteClientError = $state('');
	let deckClientError = $state('');
	let userClientError = $state('');
	let savingSettings = $state(false);
	let uploadingDeck = $state(false);
	let deckFileName = $state('');
	let wordsFileName = $state('');
	let confirmingDisableUserId = $state<string | null>(null);
	let confirmingResetUserId = $state<string | null>(null);
	let userActionBusyId = $state<string | null>(null);

	$effect(() => {
		sweepHours = data.settings.minSweepIntervalHours;
	});

	onMount(() => {
		setCurrentActivity({
			activityType: 'admin',
			currentDeckId: null,
			currentDetail: '管理平台设置'
		});
	});

	async function copyCode(code: string) {
		try {
			await navigator.clipboard.writeText(code);
			copiedCode = code;
			setTimeout(() => {
				if (copiedCode === code) copiedCode = '';
			}, 1800);
		} catch {}
	}

	function formatTime(ts: number | null): string {
		if (!ts) return '—';
		return new Date(ts).toLocaleString('zh-CN', { hour12: false });
	}
</script>

<svelte:head>
	<title>管理后台 · Mojot</title>
</svelte:head>

<div class="page-head">
	<h1>管理后台</h1>
</div>

<div class="stack">
	<section class="card">
		<h2>站点策略</h2>

		{#if settingsClientError || form?.settingsError}
			<div class="alert alert-error" style="margin-bottom: 12px;">
				{settingsClientError || form?.settingsError}
			</div>
		{/if}
		{#if form?.settingsSuccess}
			<div class="alert alert-success" style="margin-bottom: 12px;">{form.settingsSuccess}</div>
		{/if}

		<form
			method="POST"
			action="?/updateSettings"
			use:enhance={createEnhanceHandler({
				onStart: () => (savingSettings = true),
				onEnd: () => (savingSettings = false),
				onError: (msg) => (settingsClientError = msg),
				reset: false
			})}
			class="settings-form"
		>
			<label class="field">
				<span>注册模式</span>
				<select class="select" name="registrationMode" value={data.settings.registrationMode}>
					<option value="invite_only">仅邀请码注册</option>
					<option value="open">开放注册</option>
					<option value="closed">关闭注册</option>
				</select>
			</label>

			<div class="field">
				<span>复扫冷却间隔（小时）</span>
				<div class="interval-row">
					<input
						class="input tabular"
						style="max-width: 120px;"
						type="number"
						name="minSweepIntervalHours"
						step="0.5"
						min="0.5"
						max="168"
						bind:value={sweepHours}
					/>
					{#each [3, 6, 12, 24] as h}
						<button
							type="button"
							class="btn btn-sm"
							class:btn-primary={sweepHours === h}
							onclick={() => (sweepHours = h)}
						>
							{h} 小时
						</button>
					{/each}
				</div>
			</div>

			<div>
				<button type="submit" class="btn btn-primary" disabled={savingSettings}>
					{savingSettings ? '保存中…' : '保存策略'}
				</button>
			</div>
		</form>
	</section>

	<section class="card">
		<h2>邀请码</h2>

		{#if inviteClientError || form?.inviteError}
			<div class="alert alert-error" style="margin-bottom: 12px;">
				{inviteClientError || form?.inviteError}
			</div>
		{/if}
		{#if form?.inviteSuccess}
			<div class="alert alert-success" style="margin-bottom: 12px;">{form.inviteSuccess}</div>
		{/if}

		<form
			method="POST"
			action="?/createInvite"
			use:enhance={createEnhanceHandler({
				onError: (msg) => (inviteClientError = msg)
			})}
			class="invite-form"
		>
			<label class="field">
				<span>邀请码（选填）</span>
				<input class="input mono" name="code" placeholder="留空自动生成，如 CET4-2026" />
			</label>
			<label class="field">
				<span>备注</span>
				<input class="input" name="label" placeholder="如：宿舍同学群" />
			</label>
			<label class="field">
				<span>可用次数</span>
				<input class="input tabular" type="number" name="maxUses" value="30" min="1" max="1000" required />
			</label>
			<label class="field">
				<span>有效天数</span>
				<input class="input tabular" type="number" name="expireDays" placeholder="留空永久" min="1" />
			</label>
			<div class="invite-submit">
				<button type="submit" class="btn btn-primary">生成邀请码</button>
			</div>
		</form>

		<div class="table-wrap">
			<table class="responsive-table">
				<thead>
					<tr>
						<th>邀请码</th>
						<th>备注</th>
						<th>已用 / 上限</th>
						<th>过期时间</th>
						<th>状态</th>
						<th>操作</th>
					</tr>
				</thead>
				<tbody>
					{#each data.inviteCodes as item}
						<tr>
							<td class="mono" data-label="邀请码"><strong>{item.code}</strong></td>
							<td data-label="备注">{item.label || '—'}</td>
							<td class="tabular" data-label="已用 / 上限">{item.usedCount} / {item.maxUses}</td>
							<td class="tabular" data-label="过期时间">{formatTime(item.expiresAt)}</td>
							<td data-label="状态">
								<span class="badge {item.isActive ? 'badge-moss' : 'badge-clay'}">
									{item.isActive ? '启用中' : '已停用'}
								</span>
							</td>
							<td class="actions-cell" data-label="操作">
								<div class="actions-row">
									<button type="button" class="btn btn-sm" onclick={() => copyCode(item.code)}>
										{copiedCode === item.code ? '已复制 ✓' : '复制'}
									</button>
									<form
										method="POST"
										action="?/toggleInvite"
										use:enhance={createEnhanceHandler({
											onError: (msg) => (inviteClientError = msg)
										})}
									>
										<input type="hidden" name="code" value={item.code} />
										<input type="hidden" name="nextActive" value={item.isActive ? '0' : '1'} />
										<button type="submit" class="btn btn-sm">
											{item.isActive ? '停用' : '启用'}
										</button>
									</form>
								</div>
							</td>
						</tr>
					{/each}
					{#if data.inviteCodes.length === 0}
						<tr><td colspan="6" class="empty">暂无邀请码，可上方生成一个发给同学。</td></tr>
					{/if}
				</tbody>
			</table>
		</div>
	</section>

	<section class="card">
		<h2>词库管理</h2>

		{#if deckClientError || form?.deckError}
			<div class="alert alert-error" style="margin-bottom: 12px;">
				{deckClientError || form?.deckError}
			</div>
		{/if}
		{#if form?.deckSuccess}
			<div class="alert alert-success" style="margin-bottom: 12px;">{form.deckSuccess}</div>
		{/if}

		<div class="deck-list">
			{#each data.decks as deck}
				<div class="deck-row">
					<div class="deck-info">
						<strong>{deck.title}</strong>
						<span class="badge badge-sage">{deck.exam}</span>
						<span class="mono muted-sm">v{deck.version} · {deck.wordCount} 词</span>
					</div>
					<span class="muted-sm">更新于 {formatTime(deck.updatedAt ?? null)}</span>
				</div>
			{/each}
		</div>

		<form
			method="POST"
			action="?/uploadDeck"
			enctype="multipart/form-data"
			onreset={() => {
				deckFileName = '';
				wordsFileName = '';
			}}
			use:enhance={createEnhanceHandler({
				onStart: () => (uploadingDeck = true),
				onEnd: () => (uploadingDeck = false),
				onError: (msg) => (deckClientError = msg)
			})}
			class="upload-form"
		>
			<label class="field">
				<span>deck.json</span>
				<span class="file-picker" class:has-file={Boolean(deckFileName)}>
					<input
						class="file-native"
						type="file"
						name="deckFile"
						accept=".json,application/json"
						required
						onchange={(e) => {
							deckFileName = e.currentTarget.files?.[0]?.name || '';
						}}
					/>
					<svg
						class="file-icon"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="1.75"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
					>
						<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
						<polyline points="14 2 14 8 20 8" />
					</svg>
					<span class="file-label" class:is-placeholder={!deckFileName}>
						{deckFileName || '选择 deck.json 文件…'}
					</span>
					<span class="file-action">{deckFileName ? '更换' : '选择文件'}</span>
				</span>
			</label>

			<label class="field">
				<span>words.json</span>
				<span class="file-picker" class:has-file={Boolean(wordsFileName)}>
					<input
						class="file-native"
						type="file"
						name="wordsFile"
						accept=".json,application/json"
						required
						onchange={(e) => {
							wordsFileName = e.currentTarget.files?.[0]?.name || '';
						}}
					/>
					<svg
						class="file-icon"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="1.75"
						stroke-linecap="round"
						stroke-linejoin="round"
						aria-hidden="true"
					>
						<path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
						<polyline points="14 2 14 8 20 8" />
					</svg>
					<span class="file-label" class:is-placeholder={!wordsFileName}>
						{wordsFileName || '选择 words.json 文件…'}
					</span>
					<span class="file-action">{wordsFileName ? '更换' : '选择文件'}</span>
				</span>
			</label>

			<div class="upload-submit">
				<button type="submit" class="btn btn-primary" disabled={uploadingDeck}>
					{uploadingDeck ? '导入中…' : '导入词库'}
				</button>
			</div>
		</form>
	</section>

	<section class="card">
		<h2>成员管理 · {data.users.length}</h2>

		{#if userClientError || form?.userError}
			<div class="alert alert-error" style="margin-bottom: 12px;">
				{userClientError || form?.userError}
			</div>
		{/if}
		{#if form?.userSuccess}
			<div class="alert alert-success" style="margin-bottom: 12px;">{form.userSuccess}</div>
		{/if}

		<div class="table-wrap">
			<table class="responsive-table">
				<thead>
					<tr>
						<th>用户名</th>
						<th>昵称</th>
						<th>角色</th>
						<th>状态</th>
						<th>最近登录</th>
						<th>管理操作</th>
					</tr>
				</thead>
				<tbody>
					{#each data.users as u}
						{@const isSelf = u.id === data.user.id}
						<tr>
							<td class="mono" data-label="用户名">
								<span class="user-cell">
									<span>{u.username}</span>
									{#if isSelf}
										<span class="badge badge-sage">当前账号</span>
									{/if}
								</span>
							</td>
							<td data-label="昵称">{u.displayName}</td>
							<td data-label="角色">
								<span class="badge {u.role === 'admin' ? 'badge-ochre' : ''}">{u.role}</span>
							</td>
							<td data-label="状态">
								<span class="badge {u.isActive ? 'badge-moss' : 'badge-clay'}">
									{u.isActive ? '正常' : '已停用'}
								</span>
							</td>
							<td class="tabular" data-label="最近登录">{formatTime(u.lastLoginAt)}</td>
							<td class="actions-cell" data-label="管理操作">
								<div class="actions-stack">
									<div class="actions-row">
										{#if !isSelf}
											{#if u.isActive}
												{#if confirmingDisableUserId === u.id}
													<form
														method="POST"
														action="?/toggleUserActive"
														use:enhance={createEnhanceHandler({
															onStart: () => (userActionBusyId = u.id),
															onEnd: () => {
																userActionBusyId = null;
																confirmingDisableUserId = null;
															},
															onError: (msg) => (userClientError = msg)
														})}
														class="inline-confirm"
													>
														<input type="hidden" name="userId" value={u.id} />
														<input type="hidden" name="nextActive" value="0" />
														<span class="confirm-hint">确认停用？</span>
														<button
															type="button"
															class="btn btn-ghost btn-sm"
															disabled={userActionBusyId === u.id}
															onclick={() => (confirmingDisableUserId = null)}
														>
															取消
														</button>
														<button
															type="submit"
															class="btn btn-clay-soft btn-sm"
															disabled={userActionBusyId === u.id}
														>
															确认停用
														</button>
													</form>
												{:else}
													<button
														type="button"
														class="btn btn-sm"
														onclick={() => {
															confirmingDisableUserId = u.id;
															confirmingResetUserId = null;
														}}
													>
														停用
													</button>
												{/if}
											{:else}
												<form
													method="POST"
													action="?/toggleUserActive"
													use:enhance={createEnhanceHandler({
														onStart: () => (userActionBusyId = u.id),
														onEnd: () => (userActionBusyId = null),
														onError: (msg) => (userClientError = msg)
													})}
												>
													<input type="hidden" name="userId" value={u.id} />
													<input type="hidden" name="nextActive" value="1" />
													<button type="submit" class="btn btn-sm" disabled={userActionBusyId === u.id}>
														恢复
													</button>
												</form>
											{/if}
										{/if}

										{#if confirmingResetUserId !== u.id}
											<button
												type="button"
												class="btn btn-sm"
												onclick={() => {
													confirmingResetUserId = u.id;
													confirmingDisableUserId = null;
												}}
											>
												重置密码
											</button>
										{/if}
									</div>

									{#if confirmingResetUserId === u.id}
										<form
											method="POST"
											action="?/resetUserPassword"
											use:enhance={createEnhanceHandler({
												onStart: () => {
													userActionBusyId = u.id;
													userClientError = '';
												},
												onEnd: () => {
													userActionBusyId = null;
													if (!userClientError) confirmingResetUserId = null;
												},
												onError: (msg) => (userClientError = msg)
											})}
											class="reset-panel"
										>
											<input type="hidden" name="userId" value={u.id} />
											<div class="reset-input-wrap">
												<PasswordInput
													name="newPassword"
													placeholder="新密码（至少 6 位）"
													minlength={6}
													required
													autocomplete="new-password"
												/>
											</div>
											<div class="reset-panel-actions">
												<button
													type="button"
													class="btn btn-ghost btn-sm"
													disabled={userActionBusyId === u.id}
													onclick={() => (confirmingResetUserId = null)}
												>
													取消
												</button>
												<button
													type="submit"
													class="btn btn-clay-soft btn-sm"
													disabled={userActionBusyId === u.id}
												>
													{userActionBusyId === u.id ? '重置中…' : '确认重置'}
												</button>
											</div>
										</form>
									{/if}
								</div>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	</section>
</div>

<style>
	.page-head {
		margin-bottom: 20px;
	}

	.page-head h1 {
		margin: 0;
		font-size: 24px;
	}

	.muted-sm {
		margin: 0;
		color: var(--ink-secondary);
		font-size: 12px;
	}

	.stack {
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	h2 {
		margin: 0 0 14px;
		font-size: 17px;
	}

	.settings-form {
		display: flex;
		flex-direction: column;
		gap: 14px;
		max-width: 560px;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 13px;
		font-weight: 500;
		color: var(--ink-secondary);
		min-width: 0;
	}

	.interval-row {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.invite-form {
		display: grid;
		grid-template-columns: 1.35fr 1.25fr 0.75fr 0.85fr auto;
		gap: 10px;
		align-items: end;
		margin-bottom: 16px;
	}

	.invite-submit {
		display: flex;
	}

	.upload-form {
		display: grid;
		grid-template-columns: 1fr 1fr auto;
		gap: 12px;
		align-items: end;
		margin-top: 14px;
	}

	.upload-submit {
		display: flex;
	}

	.file-picker {
		position: relative;
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		padding: 8px 12px;
		border-radius: var(--radius-sm);
		border: 1px dashed var(--border-strong);
		background: var(--bg-subtle);
		color: var(--ink-primary);
		cursor: pointer;
		transition:
			border-color 0.16s var(--ease-smooth),
			background-color 0.16s var(--ease-smooth);
	}

	.file-picker:hover,
	.file-picker:focus-within {
		border-color: var(--accent-sage);
		background: var(--accent-sage-soft);
	}

	.file-picker.has-file {
		border-style: solid;
		border-color: color-mix(in srgb, var(--accent-sage) 55%, var(--border-strong));
		background: var(--accent-sage-soft);
	}

	.file-native {
		position: absolute;
		width: 1px;
		height: 1px;
		opacity: 0;
		overflow: hidden;
		pointer-events: none;
	}

	.file-icon {
		width: 16px;
		height: 16px;
		color: var(--accent-sage-ink);
		flex-shrink: 0;
	}

	.file-label {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 13px;
		font-weight: 500;
		color: var(--ink-primary);
	}

	.file-label.is-placeholder {
		color: var(--ink-muted);
		font-weight: 400;
	}

	.file-action {
		font-size: 12px;
		font-weight: 600;
		color: var(--accent-sage-ink);
		padding: 3px 9px;
		border-radius: 999px;
		background: var(--bg-surface);
		border: 1px solid var(--border-color);
		flex-shrink: 0;
	}

	.deck-list {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.deck-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		padding: 10px 12px;
		border-radius: var(--radius-sm);
		background: var(--bg-subtle);
		flex-wrap: wrap;
	}

	.deck-info {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.table-wrap {
		overflow-x: auto;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 13px;
	}

	th,
	td {
		text-align: left;
		padding: 10px;
		border-bottom: 1px solid var(--border-color);
		vertical-align: middle;
	}

	th {
		color: var(--ink-secondary);
		font-weight: 600;
	}

	.user-cell {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.actions-stack {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.actions-row,
	.inline-confirm {
		display: flex;
		gap: 6px;
		align-items: center;
		flex-wrap: wrap;
	}

	.confirm-hint {
		font-size: 12px;
		color: var(--accent-clay);
	}

	.reset-panel {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
		padding: 8px 10px;
		border-radius: var(--radius-sm);
		background: var(--bg-subtle);
		border: 1px solid var(--border-color);
	}

	.reset-input-wrap {
		flex: 1 1 180px;
		min-width: 170px;
	}

	.reset-panel-actions {
		display: flex;
		align-items: center;
		gap: 6px;
		flex-shrink: 0;
	}

	.empty {
		text-align: center;
		color: var(--ink-muted);
		padding: 18px;
	}

	@media (max-width: 860px) {
		.invite-form {
			grid-template-columns: 1fr 1fr;
		}

		.invite-submit {
			grid-column: 1 / -1;
		}

		.upload-form {
			grid-template-columns: 1fr;
		}

		.upload-submit .btn {
			width: 100%;
		}
	}

	@media (max-width: 720px) {
		.table-wrap {
			overflow-x: visible;
		}

		.responsive-table,
		.responsive-table tbody,
		.responsive-table tr {
			display: block;
			width: 100%;
		}

		.responsive-table thead {
			display: none;
		}

		.responsive-table tbody tr {
			background: var(--bg-subtle);
			border: 1px solid var(--border-color);
			border-radius: var(--radius-sm);
			padding: 12px;
			margin-bottom: 10px;
		}

		.responsive-table tbody tr:last-child {
			margin-bottom: 0;
		}

		.responsive-table tbody td {
			display: flex;
			justify-content: space-between;
			align-items: center;
			gap: 10px;
			padding: 6px 0;
			border-bottom: 1px dashed var(--border-color);
		}

		.responsive-table tbody td::before {
			content: attr(data-label);
			font-size: 12px;
			font-weight: 500;
			color: var(--ink-muted);
			flex-shrink: 0;
		}

		.responsive-table tbody td.actions-cell {
			flex-direction: column;
			align-items: stretch;
			padding-top: 10px;
			padding-bottom: 0;
			margin-top: 4px;
			border-top: 1px solid var(--border-color);
			border-bottom: none;
		}

		.responsive-table tbody td.actions-cell::before {
			display: none;
		}

		.responsive-table tbody td:nth-last-child(2) {
			border-bottom: none;
		}

		.responsive-table tbody td.empty {
			justify-content: center;
			border-bottom: none;
		}

		.responsive-table tbody td.empty::before {
			display: none;
		}

		.reset-panel {
			flex-direction: column;
			align-items: stretch;
		}

		.reset-input-wrap {
			min-width: 0;
		}

		.reset-panel-actions {
			justify-content: flex-end;
		}
	}

	@media (max-width: 520px) {
		.invite-form {
			grid-template-columns: 1fr;
		}

		.invite-submit .btn {
			width: 100%;
		}
	}
</style>
