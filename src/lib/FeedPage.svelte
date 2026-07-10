<script>
	import InputField from '$lib/InputField.svelte';
	import Icon from '$lib/Icon.svelte';
	import { generateFeeds } from '$lib/feeds.mjs';
	import { onMount, onDestroy } from 'svelte';
	import { browser } from '$app/environment';
	import { useLocalStorage, feedDefaults, feedUrl } from '$lib/passist.mjs';
	import { goto } from '$app/navigation';

	export let params = {};

	// set defaults for not set params
	for (const [key, val] of Object.entries(feedDefaults)) {
		if (!params.hasOwnProperty(key))
			params[key] = val;
	}

	// one feeder passes with two feedees; fill in what you know (throws in
	// four-handed heights, odd numbers pass), the rest is generated
	let { feeder, feedeeB, feedeeC, maxResults } = params;
	let hasDefaultParams;

	$: hasDefaultParams = JSON.stringify({ feeder, feedeeB, feedeeC, maxResults }) == JSON.stringify(feedDefaults);

	const spinner = "⣷⣯⣟⡿⢿⣻⣽⣾";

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
			goto(feedUrl(hasDefaultParams ? {} : params), { replaceState: true, keepFocus:true } );

		if (useLocalStorage)
			localStorage.setItem("feedParams", JSON.stringify(params));

		ticks = 0;
		calculating = true;
		truncated = false;
		list = [];
		clearInterval(generatorInterval);

		const resultLimit = Math.max(1, Math.min(2000, parseInt(params.maxResults) || 42));
		const generator = generateFeeds(params);

		generatorInterval = setInterval(() => {
			while (true) {
				if (list.length >= resultLimit) {
					truncated = true;
					calctime = ticks / 10;
					clearInterval(generatorInterval);
					generatorInterval = undefined;
					calculating = false;
					list = list;
					return;
				}
				const next = generator.next();
				if (next.done) {
					calctime = ticks / 10;
					clearInterval(generatorInterval);
					generatorInterval = undefined;
					calculating = false;
					list = list;
					return;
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
			onchanged({ feeder, feedeeB, feedeeC, maxResults });
	}

	function href(result) {
		return './siteswap/' + result.layers.join('.')
			+ '?jugglers=3&hands=' + result.hands.map(h => h.replace(/ /g, '-')).join('.');
	}
</script>

<style>
	ul { list-style-type:none; column-width:16em }
	span.siteswap { color: #212529 }
	span.role { color:#868e96 }
	:global(button.reset svg) {
		height: 1.2em;
		color: #495057;
	}
	p.hint { color:#495057; max-width:44em }
</style>

<div class="pure-form form-inline">

	<InputField
		bind:value={feeder}
		type=search
		id=feeder
		label='Feeder A'
		title="The feeder's own throws in four-handed heights (e.g. 876), odd numbers pass; leave empty to generate"
		attr={{ size: 8 }}
	/>

	<InputField
		bind:value={feedeeB}
		type=search
		id=feedeeB
		label='Feedee B'
		title="Feedee B's own throws (e.g. 474); leave empty to generate"
		attr={{ size: 8 }}
	/>

	<InputField
		bind:value={feedeeC}
		type=search
		id=feedeeC
		label='Feedee C'
		title="Feedee C's own throws; leave empty to generate"
		attr={{ size: 8 }}
	/>

	<InputField
		bind:value={maxResults}
		type=number
		id=maxResults
		label='Max results'
		min=1
		max=2000
	/>

	{#if !hasDefaultParams}
		<button
			class="pure-button reset"
			title="reset to example values"
			on:click={e => ({ feeder, feedeeB, feedeeC, maxResults } = feedDefaults) }
		>
			<Icon type=reload/>
		</button>
	{/if}
</div>

<p class=hint>
	One feeder (A) passes with two feedees who only pass back. Throws are each
	juggler's own sequence in four-handed heights (odd numbers are passes) —
	fill in any jugglers you know, the others are generated.
</p>

<h5>{list.length} feeds found{ calculating ? ' so far ' + spinner.charAt(ticks % 8) : (truncated ? ' (limit reached)' : '') + ' in ' + calctime + 's'}</h5>

{#if list.length}
	<div class=pure-menu>
		<ul class="pure-menu-list pure-g">
			{#each list as feed}
				<li class="pure-menu-item pure-u-1 pure-u-md-1-2 pure-u-lg-1-3">
					<a class=pure-menu-link href={href(feed)} title="view this feed">
						<span class=siteswap><span class=role>A</span> {feed.feeder} <span class=role>B</span> {feed.feedeeB} <span class=role>C</span> {feed.feedeeC}</span>
					</a>
				</li>
			{/each}
		</ul>
	</div>
{:else if !calculating}
	<div>
		<img src=/images/mr_meeseeks_shocked_small.png alt="mr meeseeks is shocked to see no siteswaps">
	</div>
{/if}
