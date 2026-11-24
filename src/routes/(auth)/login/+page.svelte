<script lang="ts">
	import { enhance } from '$app/forms';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	let submitting = $state(false);
</script>

<svelte:head>
	<title>登录 · Vocab Studio</title>
</svelte:head>

<h1 class="heading">欢迎回来</h1>
<p class="sub">登录继续学习</p>

{#if form?.error}
	<div class="alert alert-error" style="margin-bottom: 14px;">{form.error}</div>
{/if}

<form
	method="POST"
	use:enhance={() => {
		submitting = true;
		return async ({ update }) => {
			submitting = false;
			await update();
		};
	}}
	class="form"
>
	<input type="hidden" name="next" value={data.next} />

	<label class="field">
		<span>用户名或邮箱</span>
		<input
			class="input"
			type="text"
			name="identifier"
			value={form?.identifier ?? ''}
			placeholder="输入用户名或邮箱"
			required
			autocomplete="username"
		/>
	</label>

	<label class="field">
		<span>密码</span>
		<input
			class="input"
			type="password"
			name="password"
			placeholder="输入密码"
			required
			autocomplete="current-password"
		/>
	</label>

	<button class="btn btn-primary submit-btn" type="submit" disabled={submitting}>
		{submitting ? '登录中…' : '登录'}
	</button>
</form>

{#if data.registrationMode !== 'closed'}
	<div class="footer-link">
		还没有账号？
		<a href="/register">
			{data.registrationMode === 'invite_only' ? '使用邀请码注册' : '立即注册'}
		</a>
	</div>
{:else}
	<div class="footer-link">暂未开放注册</div>
{/if}

<style>
	.heading {
		margin: 0 0 4px;
		font-size: 20px;
	}

	.sub {
		margin: 0 0 18px;
		font-size: 13px;
		color: var(--ink-secondary);
	}

	.form {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 13px;
		font-weight: 500;
		color: var(--ink-secondary);
	}

	.submit-btn {
		margin-top: 4px;
		padding: 10px 14px;
		width: 100%;
	}

	.footer-link {
		margin-top: 18px;
		padding-top: 14px;
		border-top: 1px solid var(--border-color);
		text-align: center;
		font-size: 13px;
		color: var(--ink-secondary);
	}
</style>
