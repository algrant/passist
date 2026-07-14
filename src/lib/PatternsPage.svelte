<script>
	import { knownSiteswaps } from '$lib/patterns.mjs';
	import InputField from '$lib/InputField.svelte';
	import { siteswapUrl } from '$lib/passist.mjs';
	import { savedPatterns, savePattern, removePattern } from '$lib/savedpatterns.mjs';
	let filter = '';
	let knownSiteswapsFiltered;
	const normalize = s => ('' + s).toLowerCase().replace(/[^a-z0-9]+/g, '').replace(/ /g, '');
	$: knownSiteswapsFiltered = knownSiteswaps.filter(a => a.some(x => normalize(x).includes(normalize(filter))));

	// saving a known pattern uses the same canonic url as the star on
	// the siteswap page, so both stay in sync
	const urlFor = s => siteswapUrl({ siteswapInput: s[0], nJugglers: 2, handsInput: '' });
	$: savedUrls = new Set($savedPatterns.map(entry => entry.url));

	function toggleSave(s) {
		const url = urlFor(s);
		const known = $savedPatterns.find(entry => entry.url == url);
		if (known)
			removePattern(known.id);
		else
			savePattern({ name: s[1], url, display: s[0] + ' · 2 jugglers' });
	}
</script>

<style>
	li { text-overflow:ellipsis; overflow:hidden; display:flex; align-items:center }
	li .siteswap { width:5.5em; vertical-align:top; overflow:hidden; text-overflow:ellipsis }
	li .pure-menu-link { flex:1; min-width:0 }
	span { display:inline-block; color:#212529 }
	button.star {
		border:none; background:none; cursor:pointer; font-size:1em;
		color:#adb5bd; padding:0 0.4em
	}
	button.star.saved { color:#f08c00 }
	button.star:hover { color:#f08c00 }
</style>

<div class="filter-form pure-form form-inline">
	<InputField
		bind:value={filter}
		type=search
		id=filter
		label='🔍'
		placeholder='filter query'
	/>
</div>

<h2>Well-known siteswaps</h2>

<p><small>© Christian Kästner, <a href='https://github.com/ckaestne/CompatSiteswaps/blob/master/named-siteswaps.txt'>named-siteswaps.txt</a></p>

<div class=pure-menu>
<ul class="pure-menu-list pure-g">
	{#if knownSiteswapsFiltered.length}
		{#each knownSiteswapsFiltered as s}
			<li class="pure-menu-item pure-u-1 pure-u-md-1-2 pure-u-lg-1-3">
				<button
					class=star
					class:saved={savedUrls.has(urlFor(s))}
					title={savedUrls.has(urlFor(s)) ? 'remove from saved patterns' : 'save this pattern'}
					on:click={e => toggleSave(s)}
				>{savedUrls.has(urlFor(s)) ? '★' : '☆'}</button>
				<a class=pure-menu-link href="/siteswap/{s[0]}?jugglers=2">
					<span class=siteswap>{s[0]}</span>
					<span class=name>{s[1]}</span>
				</a>
			</li>
		{/each}
	{:else}
		<div class="pure-u-1 pure-u-md-1-1 pure-u-lg-1-1">
			<p>No pattern found for "{filter}"</p>
			<img src=/images/mr_meeseeks_shocked_small.png alt="mr meeseeks is shocked to see no siteswaps">
		</div>
	{/if}
</ul>
</div>
