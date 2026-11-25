<script lang="ts">
	import { enhance } from '$app/forms';
	import { createEnhanceHandler } from '$lib/client/form';
	import PasswordInput from '$lib/components/PasswordInput.svelte';
	import type { ActionData, PageData } from './$types';

	let { data, form }: { data: PageData; form: ActionData } = $props();
	let submitting = $state(false);
	let clientError = $state('');
</script>

<svelte:head>
	<title>登录 · Mojot</title>
</svelte:head>

<h1 class="heading">欢迎回来</h1>
<p class="sub">登录继续学习</p>

{#if clientError || form?.error}
	<div class="alert alert-error" style="margin-bottom: 14px;">{clientError || form?.error}</div>
{/if}

<form
	method="POST"
	use:enhance={createEnhanceHandler({
		onStart: () => (submitting = true),
		onEnd: () => (submitting = false),
		onError: (msg) => (clientError = msg)
	})}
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

	<div class="field">
		<label for="login-password">密码</label>
		<PasswordInput
			id="login-password"
			name="password"
			placeholder="输入密码"
			required
			autocomplete="current-password"
		/>
	</div>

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
		margin-top: 20px;
		padding-top: 2px;
		text-align: center;
		font-size: 13px;
		color: var(--ink-secondary);
	}

	.footer-link a {
		font-weight: 600;
		color: var(--accent-sage-ink);
		text-decoration: underline;
		text-underline-offset: 3px;
		text-decoration-color: color-mix(in srgb, var(--accent-sage) 45%, transparent);
		transition:
			color 0.15s ease,
			text-decoration-color 0.15s ease;
	}

	.footer-link a:hover {
		color: var(--accent-sage);
		text-decoration-color: var(--accent-sage);
	}
</style>
