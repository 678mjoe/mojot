<script lang="ts">
	import { enhance } from '$app/forms';
	import { onMount } from 'svelte';
	import { createEnhanceHandler } from '$lib/client/form';
	import { setCurrentActivity } from '$lib/client/presence';
	import { promptPwaInstall, subscribePwaState, type PwaState } from '$lib/client/pwa';
	import { applyTheme, subscribeTheme, type ThemePreference, type ThemeState } from '$lib/client/theme';
	import PasswordInput from '$lib/components/PasswordInput.svelte';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();

	const PALETTE = [
		'#5B8C99',
		'#678CA8',
		'#7F86A8',
		'#C47C78',
		'#5E937B',
		'#72949B',
		'#98849C',
		'#B49366'
	];

	const THEME_OPTIONS: { value: ThemePreference; label: string }[] = [
		{ value: 'system', label: '跟随系统' },
		{ value: 'light', label: '浅色' },
		{ value: 'dark', label: '深色' }
	];

	let selectedColor = $state('#5B8C99');
	let pwaState = $state<PwaState>({ canInstall: false, installed: false, iosSafari: false });
	let pwaMsg = $state('');
	let themeState = $state<ThemeState>({ preference: 'system', resolved: 'light' });
	let profileSaving = $state(false);
	let passwordSaving = $state(false);
	let profileClientError = $state('');
	let passwordClientError = $state('');

	$effect(() => {
		selectedColor = data.profile.avatarColor;
	});

	onMount(() => {
		setCurrentActivity({
			activityType: 'browsing',
			currentDeckId: null,
			currentDetail: '调整个人设置'
		});
		const stopPwa = subscribePwaState((next) => {
			pwaState = next;
		});
		const stopTheme = subscribeTheme((next) => {
			themeState = next;
		});
		return () => {
			stopPwa();
			stopTheme();
		};
	});

	async function handleInstallPwa() {
		pwaMsg = '';
		const res = await promptPwaInstall();
		if (res === 'accepted') {
			pwaMsg = '已添加到主屏幕，之后可从桌面图标全屏独立打开。';
		} else if (res === 'dismissed') {
			pwaMsg = '已取消安装，你也可以稍后通过浏览器菜单添加到主屏幕。';
		}
	}
</script>

<svelte:head>
	<title>个人设置 · Mojot</title>
</svelte:head>

<div class="page-head">
	<h1>设置</h1>
</div>

<div class="settings-layout">
	<div class="settings-col">
		<section class="card stagger-item" style:--i={0}>
			<h2>资料与偏好</h2>

			{#if profileClientError || form?.profileError}
				<div class="alert alert-error" style="margin-bottom: 12px;">
					{profileClientError || form?.profileError}
				</div>
			{/if}
			{#if form?.profileSuccess}
				<div class="alert alert-success" style="margin-bottom: 12px;">{form.profileSuccess}</div>
			{/if}

			<form
				method="POST"
				action="?/updateProfile"
				use:enhance={createEnhanceHandler({
					onStart: () => (profileSaving = true),
					onEnd: () => (profileSaving = false),
					onError: (msg) => (profileClientError = msg),
					reset: false
				})}
				class="form"
			>
				<div class="readonly-row">
					<span>账号</span>
					<span class="mono">{data.profile.username}</span>
				</div>

				<label class="field">
					<span>昵称</span>
					<input class="input" name="displayName" value={data.profile.displayName} required maxlength="32" />
				</label>

				<div class="field">
					<span>头像色</span>
					<input type="hidden" name="avatarColor" value={selectedColor} />
					<div class="palette">
						{#each PALETTE as color}
							<button
								type="button"
								class="swatch"
								class:selected={selectedColor.toLowerCase() === color.toLowerCase()}
								style:background={color}
								onclick={() => (selectedColor = color)}
								aria-label={`选择颜色 ${color}`}
							></button>
						{/each}
					</div>
				</div>

				<label class="field">
					<span>每组 Unit 词数</span>
					<select class="select" name="unitSizePref" value={data.profile.unitSizePref}>
						<option value={15}>15 词 / 组</option>
						<option value={20}>20 词 / 组</option>
						<option value={25}>25 词 / 组（推荐）</option>
						<option value={30}>30 词 / 组</option>
						<option value={40}>40 词 / 组</option>
						<option value={50}>50 词 / 组</option>
					</select>
				</label>

				<label class="field">
					<span>发音口音</span>
					<select class="select" name="speechAccent" value={data.profile.speechAccent}>
						<option value="en-US">美式 (en-US)</option>
						<option value="en-GB">英式 (en-GB)</option>
					</select>
				</label>

				<button type="submit" class="btn btn-primary" disabled={profileSaving}>
					{profileSaving ? '保存中…' : '保存'}
				</button>
			</form>
		</section>

		<section class="card stagger-item" style:--i={2}>
			<h2>应用与帮助</h2>

			<div class="app-block">
				<div class="sub-head">
					<strong>添加到主屏幕</strong>
					<span class="muted-sm">安装后可全屏独立使用</span>
				</div>

				{#if pwaMsg}
					<div class="alert alert-info">{pwaMsg}</div>
				{/if}

				{#if pwaState.installed}
					<div class="readonly-row">
						<span>状态</span>
						<span class="badge badge-moss">已以独立应用模式运行</span>
					</div>
				{:else if pwaState.canInstall}
					<div>
						<button type="button" class="btn btn-primary btn-sm" onclick={handleInstallPwa}>
							安装到桌面
						</button>
					</div>
				{:else if pwaState.iosSafari}
					<div class="alert alert-info">
						在 Safari 点击底部分享按钮，选择「添加到主屏幕」。
					</div>
				{:else}
					<div class="readonly-row">
						<span>提示</span>
						<span>可通过浏览器菜单「添加到主屏幕 / 安装应用」安装</span>
					</div>
				{/if}
			</div>

			<div class="card-divider-row">
				<div class="sub-head">
					<strong>新手导览</strong>
					<span class="muted-sm">查看扫词、复扫与精学流程及快捷键</span>
				</div>
				<a href="/?welcome=1" class="btn btn-sm">查看导览</a>
			</div>
		</section>
	</div>

	<div class="settings-col">
		<section class="card stagger-item" style:--i={1}>
			<h2>外观</h2>
			<div class="appearance-wrap">
				<div class="seg-group theme-seg" role="group" aria-label="外观主题模式">
					{#each THEME_OPTIONS as opt}
						<button
							type="button"
							class="seg-btn"
							class:active={themeState.preference === opt.value}
							aria-pressed={themeState.preference === opt.value}
							onclick={() => applyTheme(opt.value)}
						>
							{opt.label}
						</button>
					{/each}
				</div>
				<p class="theme-hint">
					{#if themeState.preference === 'system'}
						当前跟随系统设置（{themeState.resolved === 'dark' ? '深色' : '浅色'}）
					{:else}
						当前固定使用{themeState.resolved === 'dark' ? '深色' : '浅色'}模式
					{/if}
				</p>
			</div>
		</section>

		<section class="card stagger-item" style:--i={3}>
			<h2>账号安全</h2>

			{#if passwordClientError || form?.passwordError}
				<div class="alert alert-error" style="margin-bottom: 12px;">
					{passwordClientError || form?.passwordError}
				</div>
			{/if}
			{#if form?.passwordSuccess}
				<div class="alert alert-success" style="margin-bottom: 12px;">{form.passwordSuccess}</div>
			{/if}

			<form
				method="POST"
				action="?/changePassword"
				use:enhance={createEnhanceHandler({
					onStart: () => (passwordSaving = true),
					onEnd: () => (passwordSaving = false),
					onError: (msg) => (passwordClientError = msg),
					reset: true
				})}
				class="form"
			>
				<label class="field">
					<span>当前密码</span>
					<PasswordInput name="currentPassword" required autocomplete="current-password" />
				</label>
				<label class="field">
					<span>新密码</span>
					<PasswordInput name="newPassword" placeholder="至少 6 位" required minlength={6} autocomplete="new-password" />
				</label>
				<label class="field">
					<span>确认密码</span>
					<PasswordInput name="confirmPassword" required minlength={6} autocomplete="new-password" />
				</label>
				<button type="submit" class="btn" disabled={passwordSaving}>
					{passwordSaving ? '更新中…' : '更新密码'}
				</button>
			</form>

			<div class="card-divider-row">
				<span class="muted-sm">退出当前账号（<span class="mono">@{data.profile.username}</span>）</span>
				<form method="POST" action="/api/auth/logout">
					<button type="submit" class="btn btn-clay-soft btn-sm">退出登录</button>
				</form>
			</div>
		</section>
	</div>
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
		font-size: 13px;
		color: var(--ink-secondary);
	}

	.settings-layout {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 18px;
		align-items: start;
	}

	.settings-col {
		display: flex;
		flex-direction: column;
		gap: 18px;
		min-width: 0;
	}

	h2 {
		margin: 0 0 16px;
		font-size: 17px;
	}

	.form {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.readonly-row {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 8px;
		flex-wrap: wrap;
		padding: 9px 12px;
		border-radius: var(--radius-sm);
		background: var(--bg-subtle);
		font-size: 13px;
		color: var(--ink-secondary);
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 13px;
		font-weight: 500;
		color: var(--ink-secondary);
	}

	.palette {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
	}

	.swatch {
		width: 34px;
		height: 34px;
		border-radius: 999px;
		border: 2px solid transparent;
		cursor: pointer;
	}

	.swatch.selected {
		border-color: var(--ink-primary);
		box-shadow: 0 0 0 2px var(--bg-surface);
	}

	.appearance-wrap {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.theme-seg {
		width: 100%;
		display: grid;
		grid-template-columns: repeat(3, 1fr);
	}

	.theme-seg .seg-btn {
		display: inline-flex;
		justify-content: center;
		align-items: center;
	}

	.theme-hint {
		margin: 0;
		font-size: 12.5px;
		color: var(--ink-muted);
	}

	.app-block {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.sub-head {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}

	.sub-head strong {
		font-size: 14px;
		font-weight: 600;
	}

	.card-divider-row {
		margin-top: 16px;
		padding-top: 14px;
		border-top: 1px solid var(--border-color);
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
		flex-wrap: wrap;
	}

	@media (pointer: coarse), (max-width: 720px) {
		.swatch {
			width: 40px;
			height: 40px;
		}
	}

	@media (max-width: 760px) {
		.settings-layout {
			grid-template-columns: 1fr;
		}
	}
</style>
