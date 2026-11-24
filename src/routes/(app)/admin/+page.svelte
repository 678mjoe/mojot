<script lang="ts">
	import { enhance } from '$app/forms';
	import { onMount } from 'svelte';
	import { setCurrentActivity } from '$lib/client/presence';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	let sweepHours = $state(3);
	let copiedCode = $state('');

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
	<title>管理后台 · Vocab Studio</title>
</svelte:head>

<div class="page-head">
	<h1>管理后台</h1>
</div>

<div class="stack">
	<section class="card">
		<h2>站点策略</h2>

		{#if form?.settingsError}
			<div class="alert alert-error" style="margin-bottom: 12px;">{form.settingsError}</div>
		{/if}
		{#if form?.settingsSuccess}
			<div class="alert alert-success" style="margin-bottom: 12px;">{form.settingsSuccess}</div>
		{/if}

		<form method="POST" action="?/updateSettings" use:enhance class="settings-form">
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
				<button type="submit" class="btn btn-primary">保存策略</button>
			</div>
		</form>
	</section>

	<section class="card">
		<h2>邀请码</h2>

		{#if form?.inviteError}
			<div class="alert alert-error" style="margin-bottom: 12px;">{form.inviteError}</div>
		{/if}
		{#if form?.inviteSuccess}
			<div class="alert alert-success" style="margin-bottom: 12px;">{form.inviteSuccess}</div>
		{/if}

		<form method="POST" action="?/createInvite" use:enhance class="invite-form">
			<input class="input mono" name="code" placeholder="留空自动生成，如 CET4-2026" />
			<input class="input" name="label" placeholder="备注（如：宿舍同学群）" />
			<input class="input tabular" type="number" name="maxUses" value="30" min="1" max="1000" title="可用次数" />
			<input class="input tabular" type="number" name="expireDays" placeholder="有效天数(留空永久)" min="1" />
			<button type="submit" class="btn btn-primary">生成邀请码</button>
		</form>

		<div class="table-wrap">
			<table>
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
							<td class="mono"><strong>{item.code}</strong></td>
							<td>{item.label || '—'}</td>
							<td class="tabular">{item.usedCount} / {item.maxUses}</td>
							<td class="tabular">{formatTime(item.expiresAt)}</td>
							<td>
								<span class="badge {item.isActive ? 'badge-moss' : 'badge-clay'}">
									{item.isActive ? '启用中' : '已停用'}
								</span>
							</td>
							<td class="actions-cell">
								<button type="button" class="btn btn-sm" onclick={() => copyCode(item.code)}>
									{copiedCode === item.code ? '已复制' : '复制'}
								</button>
								<form method="POST" action="?/toggleInvite" use:enhance>
									<input type="hidden" name="code" value={item.code} />
									<input type="hidden" name="nextActive" value={item.isActive ? '0' : '1'} />
									<button type="submit" class="btn btn-sm">
										{item.isActive ? '停用' : '启用'}
									</button>
								</form>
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

		{#if form?.deckError}
			<div class="alert alert-error" style="margin-bottom: 12px;">{form.deckError}</div>
		{/if}
		{#if form?.deckSuccess}
			<div class="alert alert-success" style="margin-bottom: 12px;">{form.deckSuccess}</div>
		{/if}

		<div class="deck-list">
			{#each data.decks as deck}
				<div class="deck-row">
					<div>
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
			use:enhance
			class="upload-form"
		>
			<label class="field">
				<span>deck.json</span>
				<input class="input" type="file" name="deckFile" accept=".json,application/json" required />
			</label>
			<label class="field">
				<span>words.json</span>
				<input class="input" type="file" name="wordsFile" accept=".json,application/json" required />
			</label>
			<button type="submit" class="btn btn-primary">导入词库</button>
		</form>
	</section>

	<section class="card">
		<h2>成员管理 · {data.users.length}</h2>

		{#if form?.userError}
			<div class="alert alert-error" style="margin-bottom: 12px;">{form.userError}</div>
		{/if}
		{#if form?.userSuccess}
			<div class="alert alert-success" style="margin-bottom: 12px;">{form.userSuccess}</div>
		{/if}

		<div class="table-wrap">
			<table>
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
						<tr>
							<td class="mono">{u.username}</td>
							<td>{u.displayName}</td>
							<td>
								<span class="badge {u.role === 'admin' ? 'badge-ochre' : ''}">{u.role}</span>
							</td>
							<td>
								<span class="badge {u.isActive ? 'badge-moss' : 'badge-clay'}">
									{u.isActive ? '正常' : '已停用'}
								</span>
							</td>
							<td class="tabular">{formatTime(u.lastLoginAt)}</td>
							<td class="actions-cell">
								<form method="POST" action="?/toggleUserActive" use:enhance>
									<input type="hidden" name="userId" value={u.id} />
									<input type="hidden" name="nextActive" value={u.isActive ? '0' : '1'} />
									<button type="submit" class="btn btn-sm">
										{u.isActive ? '停用' : '恢复'}
									</button>
								</form>
								<form method="POST" action="?/resetUserPassword" use:enhance class="inline-reset">
									<input type="hidden" name="userId" value={u.id} />
									<input
										class="input"
										style="width: 120px; padding: 4px 8px; font-size: 12px;"
										type="password"
										name="newPassword"
										placeholder="新密码(≥6位)"
										minlength="6"
										required
									/>
									<button type="submit" class="btn btn-sm">重置密码</button>
								</form>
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
		margin: 0 0 4px;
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
	}

	.interval-row {
		display: flex;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
	}

	.invite-form {
		display: grid;
		grid-template-columns: 1.2fr 1.2fr 0.7fr 1fr auto;
		gap: 8px;
		margin-bottom: 16px;
	}

	.upload-form {
		display: grid;
		grid-template-columns: 1fr 1fr auto;
		gap: 12px;
		align-items: end;
		margin-top: 14px;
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
		padding: 9px 10px;
		border-bottom: 1px solid var(--border-color);
	}

	th {
		color: var(--ink-secondary);
		font-weight: 600;
	}

	.actions-cell {
		display: flex;
		gap: 6px;
		align-items: center;
		flex-wrap: wrap;
	}

	.inline-reset {
		display: flex;
		gap: 4px;
		align-items: center;
	}

	.empty {
		text-align: center;
		color: var(--ink-muted);
		padding: 18px;
	}

	@media (max-width: 820px) {
		.invite-form,
		.upload-form {
			grid-template-columns: 1fr;
		}
	}
</style>
