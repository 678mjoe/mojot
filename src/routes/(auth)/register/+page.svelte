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
	<title>注册 · Mojot</title>
</svelte:head>

<h1 class="heading">创建账号</h1>

{#if data.registrationMode === 'closed'}
	<div class="alert alert-info" style="margin: 14px 0;">
		当前暂未开放注册。
	</div>
	<div class="footer-link"><a href="/login">返回登录</a></div>
{:else}
	{#if data.registrationMode === 'invite_only'}
		<p class="sub">请输入邀请码完成注册</p>
	{/if}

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
		{#if data.registrationMode === 'invite_only'}
			<label class="field">
				<span>邀请码</span>
				<input
					class="input mono"
					type="text"
					name="inviteCode"
					value={form?.inviteCode ?? data.prefillCode}
					placeholder="输入邀请码"
					required
				/>
			</label>
		{/if}

		<div class="field-row">
			<label class="field">
				<span>用户名</span>
				<input
					class="input"
					type="text"
					name="username"
					value={form?.username ?? ''}
					placeholder="2–32 位字母或数字"
					required
					autocomplete="username"
				/>
			</label>

			<label class="field">
				<span>昵称</span>
				<input
					class="input"
					type="text"
					name="displayName"
					value={form?.displayName ?? ''}
					placeholder="你的名字或昵称"
					required
				/>
			</label>
		</div>

		<label class="field">
			<span>邮箱（可选）</span>
			<input
				class="input"
				type="email"
				name="email"
				value={form?.email ?? ''}
				placeholder="name@example.com"
				autocomplete="email"
			/>
		</label>

		<div class="field">
			<label for="register-password">密码</label>
			<PasswordInput
				id="register-password"
				name="password"
				placeholder="至少 6 位字符"
				required
				minlength={6}
				autocomplete="new-password"
			/>
		</div>

		<button class="btn btn-primary submit-btn" type="submit" disabled={submitting}>
			{submitting ? '注册中…' : '注册'}
		</button>
	</form>

	<div class="footer-link">
		已有账号？<a href="/login">直接登录</a>
	</div>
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
		gap: 12px;
	}

	.field-row {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 12px;
	}

	.field {
		display: flex;
		flex-direction: column;
		gap: 5px;
		font-size: 13px;
		font-weight: 500;
		color: var(--ink-secondary);
		min-width: 0;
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

	@media (max-width: 480px) {
		.field-row {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
