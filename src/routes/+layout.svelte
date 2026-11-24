<script lang="ts">
	import { onMount } from 'svelte';
	import '$lib/styles/app.css';
	import { initPwa } from '$lib/client/pwa';

	let { children } = $props();

	onMount(() => initPwa());
</script>

{@render children()}
