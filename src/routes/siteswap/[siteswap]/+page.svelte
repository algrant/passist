<script>
	import { useLocalStorage, siteswapUrl } from '$lib/passist.mjs';
	import SiteswapPage from '$lib/SiteswapPage.svelte';
	import { browser } from '$app/environment';
	import { goto } from '$app/navigation';

	export let data;
	let siteswapInputs, nJugglers, handsInputs, fullscreen;
	({ siteswapInputs, nJugglers, handsInputs, fullscreen } = data);

	$:  useLocalStorage && siteswapInputs.some(s => s) && localStorage.setItem("siteswap", siteswapInputs.map(s => String(s).replace(/\./g, '0')).join('.'));
	$:  useLocalStorage && nJugglers && localStorage.setItem("nJugglers", nJugglers);
	// hands belong to the stored siteswap - also stored when empty, stale
	// hands on another pattern would be worse than none
	$:  useLocalStorage && siteswapInputs.some(s => s) && localStorage.setItem("hands", handsInputs.join('.'));

	$: {
		if (browser === true && window && location) {
			const url = siteswapUrl({
				siteswapInput: siteswapInputs,
				nJugglers,
				handsInput: handsInputs,
				fullscreen,
			});
			if (location.pathname + location.search != url) {
				goto(url, { replaceState: true, keepFocus:true } );
			}
		}
	}
</script>

<SiteswapPage bind:siteswapInputs bind:nJugglers bind:handsInputs bind:fullscreen />
