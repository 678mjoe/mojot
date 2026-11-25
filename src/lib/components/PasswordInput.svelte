<script lang="ts">
	import type { HTMLInputAttributes } from 'svelte/elements';

	interface Props {
		name: string;
		placeholder?: string;
		required?: boolean;
		minlength?: number;
		autocomplete?: HTMLInputAttributes['autocomplete'];
		id?: string;
	}

	let {
		name,
		placeholder = '',
		required = false,
		minlength,
		autocomplete,
		id
	}: Props = $props();

	let visible = $state(false);
</script>

<div class="pw-wrap">
	<input
		class="input pw-input"
		{id}
		{name}
		type={visible ? 'text' : 'password'}
		{placeholder}
		{required}
		{minlength}
		{autocomplete}
	/>
	<button
		type="button"
		class="pw-toggle"
		onclick={() => (visible = !visible)}
		aria-label={visible ? '隐藏密码' : '显示密码'}
		aria-pressed={visible}
		title={visible ? '隐藏密码' : '显示密码'}
	>
		{#if visible}
			<svg
				width="16"
				height="16"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="1.75"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
			>
				<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
				<path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
				<path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
				<line x1="2" x2="22" y1="2" y2="22" />
			</svg>
		{:else}
			<svg
				width="16"
				height="16"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="1.75"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
			>
				<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
				<circle cx="12" cy="12" r="3" />
			</svg>
		{/if}
	</button>
</div>

<style>
	.pw-wrap {
		position: relative;
		display: flex;
		align-items: center;
	}

	.pw-input {
		padding-right: 42px;
	}

	.pw-toggle {
		position: absolute;
		right: 5px;
		width: 32px;
		height: 32px;
		padding: 0;
		border: none;
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--ink-muted);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		cursor: pointer;
		transition:
			color 0.15s ease,
			background-color 0.15s ease;
	}

	.pw-toggle:hover,
	.pw-toggle:focus-visible {
		color: var(--ink-primary);
		background: var(--bg-subtle);
		outline: none;
	}
</style>
