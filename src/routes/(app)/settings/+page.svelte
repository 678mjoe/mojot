<script lang="ts">
	import { enhance } from '$app/forms';
	import { onMount } from 'svelte';
	import { setCurrentActivity } from '$lib/client/presence';
	import { promptPwaInstall, subscribePwaState, type PwaState } from '$lib/client/pwa';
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

	let selectedColor = $state('#5B8C99');
	let pwaState = $state<PwaState>({ canInstall: false, installed: false, iosSafari: false });
	let pwaMsg = $state('');

	$effect(() => {
		selectedColor = data.profile.avatarColor;
	});

	onMount(() => {
		setCurrentActivity({
			activityType: 'browsing',
			currentDeckId: null,
			currentDetail: '调整个人设置'
		});
		return subscribePwaState((next) => {
			pwaState = next;
		});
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
	<title>个人设置 · Vocab Studio</title>
</svelte:head>

<div class="page-head">
	<h1>设置</h1>
</div>

<div class="grid">
	<section class="card stagger-item" style:--i={0}>
		<h2>资料与偏好</h2>

		{#if form?.profileError}
			<div class="alert alert-error" style="margin-bottom: 12px;">{form.profileError}</div>
		{/if}
		{#if form?.profileSuccess}
			<div class="alert alert-success" style="margin-bottom: 12px;">{form.profileSuccess}</div>
		{/if}

		<form method="POST" action="?/updateProfile" use:enhance class="form">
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

			<button type="submit" class="btn btn-primary">保存</button>
		</form>
	</section>

	<section class="card stagger-item" style:--i={1}>
		<h2>修改密码</h2>

		{#if form?.passwordError}
			<div class="alert alert-error" style="margin-bottom: 12px;">{form.passwordError}</div>
		{/if}
		{#if form?.passwordSuccess}
			<div class="alert alert-success" style="margin-bottom: 12px;">{form.passwordSuccess}</div>
		{/if}

		<form method="POST" action="?/changePassword" use:enhance class="form">
			<label class="field">
				<span>当前密码</span>
				<input class="input" type="password" name="currentPassword" required autocomplete="current-password" />
			</label>
			<label class="field">
				<span>新密码</span>
				<input class="input" type="password" name="newPassword" placeholder="至少 6 位" required minlength="6" autocomplete="new-password" />
			</label>
			<label class="field">
				<span>确认密码</span>
				<input class="input" type="password" name="confirmPassword" required minlength="6" autocomplete="new-password" />
			</label>
			<button type="submit" class="btn">更新密码</button>
		</form>
	</section>

	<section class="card stagger-item" style:--i={2}>
		<h2>添加到主屏幕</h2>
		<p class="muted" style="margin-bottom: 14px;">
			安装后可全屏独立使用
		</p>

		{#if pwaMsg}
			<div class="alert alert-info" style="margin-bottom: 12px;">{pwaMsg}</div>
		{/if}

		{#if pwaState.installed}
			<div class="readonly-row">
				<span>状态</span>
				<span class="badge badge-moss">已以独立应用模式运行</span>
			</div>
		{:else if pwaState.canInstall}
			<button type="button" class="btn btn-primary" onclick={handleInstallPwa}>
				安装到桌面
			</button>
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

	.muted {
		margin: 0;
		color: var(--ink-secondary);
		font-size: 14px;
	}

	.grid {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(320px, 100%), 1fr));
		gap: 18px;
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
		width: 30px;
		height: 30px;
		border-radius: 999px;
		border: 2px solid transparent;
		cursor: pointer;
	}

	.swatch.selected {
		border-color: var(--ink-primary);
		box-shadow: 0 0 0 2px var(--bg-surface);
	}
</style>
