<script>
	import PrechacPage from '$lib/PrechacPage.svelte';
	import { useLocalStorage, prechacUrl } from '$lib/passist.mjs';
	import { goto } from '$app/navigation';

	export let data;
	let params = data;

	if (useLocalStorage && !Object.keys(data).length) {
		const propsJSON = localStorage.getItem('prechacParams');
		if (propsJSON) {
			try {
				params = JSON.parse(propsJSON);
				goto(prechacUrl(params), { replaceState: true });
			} catch(e) {
				// ignore
			}
		}
	}
</script>

<svelte:head>
	<title>passist - Prechac</title>
</svelte:head>

<PrechacPage bind:params />
