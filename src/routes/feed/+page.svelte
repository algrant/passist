<script>
	import FeedPage from '$lib/FeedPage.svelte';
	import { useLocalStorage, feedUrl } from '$lib/passist.mjs';
	import { goto } from '$app/navigation';

	export let data;
	let params = data;

	if (useLocalStorage && !Object.keys(data).length) {
		const propsJSON = localStorage.getItem('feedParams');
		if (propsJSON) {
			try {
				params = JSON.parse(propsJSON);
				goto(feedUrl(params), { replaceState: true });
			} catch(e) {
				// ignore
			}
		}
	}
</script>

<svelte:head>
	<title>passist - Feed</title>
</svelte:head>

<FeedPage bind:params />
