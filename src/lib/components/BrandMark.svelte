<script lang="ts">
	interface Props {
		size?: number;
	}

	let { size = 30 }: Props = $props();
</script>

<svg
	class="brand-mark"
	xmlns="http://www.w3.org/2000/svg"
	viewBox="0 0 64 64"
	width={size}
	height={size}
	fill="none"
	aria-hidden="true"
>
	<!-- Outer rounded tile -->
	<rect
		x="2"
		y="2"
		width="60"
		height="60"
		rx="16"
		fill="var(--bg-surface)"
		stroke="var(--border-color)"
		stroke-width="2"
	/>
	<!-- Lime wheel perched on top-right rim -->
	<circle
		cx="43"
		cy="22"
		r="7"
		fill="var(--accent-moss-soft)"
		stroke="var(--accent-moss)"
		stroke-width="2.2"
	/>
	<path
		d="M43 22V16.5M43 22H48.5M43 22L46.9 18.1M43 22L46.9 25.9"
		stroke="var(--accent-moss)"
		stroke-width="1.3"
		stroke-linecap="round"
	/>
	<!-- Twin mint leaves peeking cleanly from top rim -->
	<path
		d="M32.4 22C31.8 18.1 34.4 15.5 37.8 16C37.9 19.6 35.6 22.1 32.4 22Z"
		fill="var(--accent-moss)"
	/>
	<path
		d="M32 22C29.7 19.9 29.6 17.2 31.4 15.7C33.4 17.5 33.4 20.3 32 22Z"
		fill="var(--accent-moss)"
		fill-opacity="0.82"
	/>
	<!-- Glass interior base so lime wheel hugs behind rim -->
	<path
		d="M21 22H43L40.4 46.6C40.2 48.5 38.6 50 36.7 50H27.3C25.4 50 23.8 48.5 23.6 46.6L21 22Z"
		fill="var(--bg-surface)"
	/>
	<!-- Mint liquid wave -->
	<path
		d="M21.95 31Q27 29.2 32 31T42.05 31L40.4 46.6C40.2 48.5 38.6 50 36.7 50H27.3C25.4 50 23.8 48.5 23.6 46.6Z"
		fill="var(--accent-moss-soft)"
	/>
	<!-- Angled straw (Mojito + Jot pen motif) -->
	<path
		d="M28.5 43.5L23.5 13.5"
		stroke="var(--accent-sage)"
		stroke-width="2.4"
		stroke-linecap="round"
	/>
	<!-- Ice cube separated cleanly to the right of the straw -->
	<rect
		x="31"
		y="36.2"
		width="7"
		height="7"
		rx="1.8"
		transform="rotate(14 34.5 39.7)"
		fill="var(--bg-surface)"
		fill-opacity="0.9"
		stroke="var(--accent-sage)"
		stroke-width="1.6"
		stroke-opacity="0.72"
	/>
	<!-- Fizz bubbles -->
	<circle cx="32.2" cy="33.8" r="1.3" fill="var(--accent-moss)" fill-opacity="0.78" />
	<circle cx="26.2" cy="36.2" r="1.0" fill="var(--accent-moss)" fill-opacity="0.62" />
	<!-- Highball glass outline -->
	<path
		d="M21 22H43L40.4 46.6C40.2 48.5 38.6 50 36.7 50H27.3C25.4 50 23.8 48.5 23.6 46.6L21 22Z"
		stroke="var(--accent-sage)"
		stroke-width="2.5"
		stroke-linecap="round"
		stroke-linejoin="round"
	/>
</svg>

<style>
	.brand-mark {
		display: block;
		flex-shrink: 0;
	}
</style>
