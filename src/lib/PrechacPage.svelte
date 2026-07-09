<script>
	import InputField from '$lib/InputField.svelte';
	import Icon from '$lib/Icon.svelte';
	import { generatePrechac } from '$lib/prechac.mjs';
	import { onMount, onDestroy } from 'svelte';
	import { browser } from '$app/environment';
	import { useLocalStorage, prechacDefaults, prechacUrl } from '$lib/passist.mjs';
	import { goto } from '$app/navigation';

	export let params = {};

	// set defaults for not set params
	for (const [key, val] of Object.entries(prechacDefaults)) {
		if (!params.hasOwnProperty(key))
			params[key] = val;
	}

	// interface modelled on prechacthis (github.com/prechac/prechacthis):
	// objects and period take semicolon separated lists like "6;7" / "3;4;5"
	let { nJugglers, objects, lengths, maxThrow, passesMin, passesMax, maxResults } = params;
	let hasDefaultParams;

	$: hasDefaultParams = JSON.stringify({ nJugglers, objects, lengths, maxThrow, passesMin, passesMax, maxResults }) == JSON.stringify(prechacDefaults);

	const spinner = "⣷⣯⣟⡿⢿⣻⣽⣾";

	function numberList(input, min, max) {
		return String(input).split(/[;,\s]+/)
			.map(v => parseInt(v))
			.filter(v => !isNaN(v) && v >= min && v <= max);
	}

	let list = [];
	let truncated = false;
	let calculating = true;
	let calctime = 0;
	let ticks = 0;
	let generatorInterval;
	let timer;
	onMount(() => {
		timer = setInterval(() => {
			ticks += 1;
			if (calculating && (ticks % 10 == 0)) {
				list = list;
			}
		}, 100);
	});
	onDestroy(() => {
		clearInterval(timer);
		clearInterval(generatorInterval);
	});
	const onchanged = (params) => {

		if (browser === true && window && location)
			goto(prechacUrl(hasDefaultParams ? {} : params), { replaceState: true, keepFocus:true } );

		if (useLocalStorage)
			localStorage.setItem("prechacParams", JSON.stringify(params));

		ticks = 0;
		calculating = true;
		truncated = false;
		list = [];
		clearInterval(generatorInterval);

		const resultLimit = Math.max(1, Math.min(2000, parseInt(params.maxResults) || 42));
		const generators = [];
		for (const nObjects of numberList(params.objects, 1, 35)) {
			for (const period of numberList(params.lengths, 1, 8)) {
				generators.push(generatePrechac({
					nJugglers: params.nJugglers,
					nObjects,
					period,
					maxThrow: params.maxThrow,
					passesMin: params.passesMin,
					passesMax: params.passesMax,
				}));
			}
		}

		generatorInterval = setInterval(() => {
			while (true) {
				if (!generators.length || list.length >= resultLimit) {
					truncated = generators.length > 0;
					calctime = ticks / 10;
					clearInterval(generatorInterval);
					generatorInterval = undefined;
					calculating = false;
					list = list;
					return;
				}
				const next = generators[0].next();
				if (next.done) {
					generators.shift();
				} else if (next.value !== undefined) {
					list.push(next.value);
				} else {
					return;
				}
			}
		}, 0);
	};

	$: {
		if (browser === true)
			onchanged({ nJugglers, objects, lengths, maxThrow, passesMin, passesMax, maxResults });
	}
</script>

<style>
	ul { list-style-type:none; column-width:11em }
	span.siteswap { color: #212529 }
	span.nolink { color: #495057; padding:0 0.5em }
	:global(button.reset svg) {
		height: 1.2em;
		color: #495057;
	}
</style>

<div class="pure-form form-inline">

	<InputField
		bind:value={nJugglers}
		type=number
		id=nJugglers
		label='👥'
		title="Number of jugglers"
		min=1
		max=9
	/>

	<InputField
		bind:value={objects}
		type=search
		id=objects
		label='Objects'
		title="Total number of objects, semicolon separated list allowed (e.g. 6;7)"
		attr={{ size: 6 }}
	/>

	<InputField
		bind:value={lengths}
		type=search
		id=lengths
		label='Period'
		title="Local period, semicolon separated list allowed (e.g. 3;4;5)"
		attr={{ size: 6 }}
	/>

	<InputField
		bind:value={maxThrow}
		type=number
		id=maxThrow
		label='Max height'
		title="Maximal local throw height (e.g. 4.5)"
		min=1
		max=17
		step=0.5
	/>

	<InputField
		bind:value={passesMin}
		type=number
		id=passesMin
		label='Passes ≥'
		title="Minimal number of passes"
		min=0
		max=8
	/>

	<InputField
		bind:value={passesMax}
		type=number
		id=passesMax
		label='Passes ≤'
		title="Maximal number of passes"
		min=0
		max=8
	/>

	<InputField
		bind:value={maxResults}
		type=number
		id=maxResults
		label='Max results'
		title="Stop after this many patterns"
		min=1
		max=2000
	/>

	{#if !hasDefaultParams}
		<button
			class="pure-button reset"
			title="reset to example values"
			on:click={e => ({ nJugglers, objects, lengths, maxThrow, passesMin, passesMax, maxResults } = prechacDefaults) }
		>
			<Icon type=reload/>
		</button>
	{/if}
</div>

<h5>
	{list.length} prechacs found{ calculating ? ' so far ' + spinner.charAt(ticks % 8) : (truncated ? ' (limit reached)' : '') + ' in ' + calctime + 's'}
</h5>

{#if list.length}
	<div class=pure-menu>
		<ul class="pure-menu-list pure-g">
			{#each list as s}
				<li class="pure-menu-item pure-u-1 pure-u-sm-1-2 pure-u-md-1-4 pure-u-lg-1-6">
					{#if s.passist}
						<a class=pure-menu-link
							href="./siteswap/{s.passist}?jugglers={nJugglers}{s.hands ? '&hands=' + s.hands.map(h => h.replace(/ /g, '-')).join('.') : ''}"
							title="siteswap {s.passist}"><span class=siteswap>{s.prechac}</span></a>
					{:else}
						<span class=nolink title="not representable in passist yet">{s.prechac}</span>
					{/if}
				</li>
			{/each}
		</ul>
	</div>
{:else if !calculating}
	<div>
		<img src=/images/mr_meeseeks_shocked_small.png alt="mr meeseeks is shocked to see no siteswaps">
	</div>
{/if}
