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
	let selectedFeeder = '';
	let selectedB = '';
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
		selectedFeeder = '';
		selectedB = '';
		clearInterval(generatorInterval);

		const resultLimit = Math.max(1, Math.min(2000, parseInt(params.maxResults) || 42));
		// variety over depth: only a few feedee c variations per feedee b,
		// so several b options show up instead of one b with all its cs
		const perBranch = Math.max(3, Math.ceil(resultLimit / 8));
		const branchCounts = new Map();
		let attempts = 0;
		const generator = generateFeeds(params);

		generatorInterval = setInterval(() => {
			while (true) {
				if (list.length >= resultLimit || attempts >= resultLimit * 100) {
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
					attempts++;
					const branch = next.value.feeder + '|' + next.value.feedeeB;
					const count = branchCounts.get(branch) || 0;
					if (count < perBranch) {
						branchCounts.set(branch, count + 1);
						list.push(next.value);
					}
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

	// pick the feeder, then feedee b, then feedee c - only combinations
	// that juggle together are offered
	// feeders sort shortest first, then evenly shared passes, lopsided last
	function feederOrder(feeder) {
		const tokens = feeder.split(' ');
		const toB = tokens.filter(token => token.includes('b')).length;
		const toC = tokens.filter(token => token.includes('c')).length;
		return [tokens.length, Math.abs(toB - toC)];
	}
	function buildGroups(list) {
		const map = new Map();
		for (const result of list) {
			if (!map.has(result.feeder))
				map.set(result.feeder, { feeder: result.feeder, count: 0, bMap: new Map() });
			const group = map.get(result.feeder);
			group.count++;
			if (!group.bMap.has(result.feedeeB))
				group.bMap.set(result.feedeeB, []);
			group.bMap.get(result.feedeeB).push(result);
		}
		return [...map.values()].sort((x, y) => {
			const a = feederOrder(x.feeder);
			const b = feederOrder(y.feeder);
			return a[0] - b[0] || a[1] - b[1];
		});
	}
	$: groups = buildGroups(list);
	$: currentGroup = groups.find(group => group.feeder == selectedFeeder) || groups[0] || null;
	$: bOptions = currentGroup ? [...currentGroup.bMap.keys()] : [];
	$: currentB = bOptions.includes(selectedB) ? selectedB : (bOptions[0] || '');
	$: cResults = currentGroup && currentB ? currentGroup.bMap.get(currentB) : [];
</script>

<style>
	span.role { color:#868e96 }
	h5.step { margin:0.8em 0 0.3em 0 }
	.options { display:flex; flex-flow:row wrap; gap:0.4em }
	.options button, .options a {
		font-family:inherit; font-size:0.95em; color:#212529;
		border:1px solid #ced4da; border-radius:0.25em; background:#fff;
		padding:0.25em 0.6em; cursor:pointer; text-decoration:none
	}
	.options button:hover, .options a:hover { background:#f0f4f8 }
	.options button.active { background:#007bff; color:#fff; border-color:#007bff }
	.options button.active .role, .options button.active .count { color:#cfe2ff }
	span.count { color:#868e96; font-size:0.85em }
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

{#if groups.length}
	<h5 class=step>1 · the feeder</h5>
	<div class=options>
		{#each groups as group}
			<button
				class:active={group == currentGroup}
				on:click={e => { selectedFeeder = group.feeder; selectedB = ''; }}
			><span class=role>A</span> {group.feeder} <span class=count>({group.count})</span></button>
		{/each}
	</div>

	{#if currentGroup}
		<h5 class=step>2 · feedee B</h5>
		<div class=options>
			{#each bOptions as b}
				<button
					class:active={b == currentB}
					on:click={e => { selectedB = b; }}
				><span class=role>B</span> {b} <span class=count>({currentGroup.bMap.get(b).length})</span></button>
			{/each}
		</div>

		<h5 class=step>3 · feedee C — pick one to watch</h5>
		<div class=options>
			{#each cResults as result}
				<a href={href(result)} title="view this feed"><span class=role>C</span> {result.feedeeC} ▶</a>
			{/each}
		</div>
	{/if}
{:else if !calculating}
	<div>
		<img src=/images/mr_meeseeks_shocked_small.png alt="mr meeseeks is shocked to see no siteswaps">
	</div>
{/if}
