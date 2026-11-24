<script lang="ts">
	let { children } = $props();
</script>

<div class="auth-shell">
	<div class="auth-card card">
		<div class="auth-brand">
			<img src="/favicon.svg" alt="Vocabulary" width="38" height="38" />
			<div>
				<div class="brand-title">Vocab Studio</div>
				<div class="brand-sub">专注高效记词</div>
			</div>
		</div>
		{@render children()}
	</div>
</div>

<style>
	.auth-shell {
		min-height: 100vh;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 24px 16px;
		background: var(--bg-canvas);
	}

	.auth-card {
		width: 100%;
		max-width: 420px;
		padding: 28px;
		box-shadow: var(--shadow-md);
		animation: cardReveal 0.34s var(--ease-out-expo) both;
	}

	.auth-brand {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-bottom: 22px;
		padding-bottom: 16px;
		border-bottom: 1px solid var(--border-color);
	}

	.brand-title {
		font-size: 18px;
		font-weight: 700;
		letter-spacing: -0.01em;
	}

	.brand-sub {
		font-size: 12px;
		color: var(--ink-secondary);
	}
</style>
