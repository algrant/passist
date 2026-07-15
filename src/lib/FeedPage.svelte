<script>
	import InputField from '$lib/InputField.svelte';
	import Icon from '$lib/Icon.svelte';
	import { generateSharedFeeds } from '$lib/feeds.mjs';
	import Siteswap from '$lib/siteswap.mjs';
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

	// one feeder passes with two feedees who both juggle the same pattern,
	// one of them a few beats later; fill in what you know
	let { feeder, feedee, maxResults } = params;
	let hasDefaultParams;

	$: hasDefaultParams = JSON.stringify({ feeder, feedee, maxResults }) == JSON.stringify(feedDefaults);

	const spinner = "⣷⣯⣟⡿⢿⣻⣽⣾";

	// starting from the feedees flips the wizard: pick the feedees first,
	// then hunt for feeders
	let feedeeFirst = false;
	let primaryOptions = [];
	let selectedPrimary = '';
	let feeds = [];
	let searchingPrimaries = false;
	let searchingFeeds = false;
	let ticks = 0;
	let primaryInterval;
	let feedInterval;
	let timer;
	onMount(() => {
		timer = setInterval(() => {
			ticks += 1;
			if ((searchingPrimaries || searchingFeeds) && (ticks % 10 == 0)) {
				primaryOptions = primaryOptions;
				feeds = feeds;
			}
		}, 100);
	});
	onDestroy(() => {
		clearInterval(timer);
		clearInterval(primaryInterval);
		clearInterval(feedInterval);
	});

	// feeders sort shortest first, then evenly shared passes, then the most
	// natural throw heights
	function feederOrder(feeder) {
		const tokens = feeder.split(' ');
		const toB = tokens.filter(token => token.includes('b')).length;
		const toC = tokens.filter(token => token.includes('c')).length;
		let score = 0;
		for (const token of tokens) {
			const h = parseInt(token);
			score += Math.abs(h - (/[bc]/.test(token) ? 7 : 6));
		}
		return [tokens.length, Math.abs(toB - toC), score];
	}
	function compareFeeders(x, y) {
		const a = feederOrder(x);
		const b = feederOrder(y);
		return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
	}

	// most natural feedee patterns first
	function feedeeScore(feedee) {
		let score = 0;
		for (const token of feedee.split(' ')) {
			const h = parseInt(token);
			score += Math.abs(h - (token.includes('a') ? 7 : 6));
		}
		return score;
	}
	function comparePrimaries(x, y) {
		return feedeeFirst ? feedeeScore(x) - feedeeScore(y) : compareFeeders(x, y);
	}
	function compareFeeds(a, b) {
		return feedeeFirst
			? compareFeeders(a.feeder, b.feeder)
			: feedeeScore(a.feedee) - feedeeScore(b.feedee);
	}

	function runLimit() {
		return Math.max(1, Math.min(2000, parseInt(maxResults) || 42));
	}

	// stage one: hunt for patterns of the given side (feeder, or the
	// feedees when only they are filled in)
	const onchanged = (params) => {

		if (browser === true && window && location)
			goto(feedUrl(hasDefaultParams ? {} : params), { replaceState: true, keepFocus:true } );

		if (useLocalStorage)
			localStorage.setItem("feedParams", JSON.stringify(params));

		feedeeFirst = !String(params.feeder || '').replace(/[^0-9]/g, '')
			&& !!String(params.feedee || '').replace(/[^0-9]/g, '');

		ticks = 0;
		searchingPrimaries = true;
		primaryOptions = [];
		selectedPrimary = '';
		feeds = [];
		clearInterval(primaryInterval);
		clearInterval(feedInterval);

		const limit = runLimit();
		let pulls = 0;
		const generator = generateSharedFeeds({
			feeder: params.feeder,
			feedee: params.feedee,
			...(feedeeFirst ? { feedeesOnly: true } : { feedersOnly: true }),
		});

		primaryInterval = setInterval(() => {
			while (true) {
				if (primaryOptions.length >= limit || pulls >= 200000) {
					stopPrimarySearch();
					return;
				}
				const next = generator.next();
				pulls++;
				if (next.done) {
					stopPrimarySearch();
					return;
				} else if (next.value !== undefined) {
					const option = feedeeFirst ? next.value.feedee : next.value.feeder;
					primaryOptions = [...primaryOptions, option].sort(comparePrimaries);
					if (!selectedPrimary)
						selectPrimary(primaryOptions[0]);
				} else {
					return;
				}
			}
		}, 0);
	};
	function stopPrimarySearch() {
		clearInterval(primaryInterval);
		primaryInterval = undefined;
		searchingPrimaries = false;
		primaryOptions = primaryOptions;
	}

	// stage two: hunt for the other side against the chosen pattern
	function selectPrimary(option) {
		selectedPrimary = option;
		feeds = [];
		searchingFeeds = true;
		clearInterval(feedInterval);

		const limit = runLimit();
		let pulls = 0;
		const generator = generateSharedFeeds({
			feeder, feedee,
			...(feedeeFirst ? { lockFeedee: option } : { lockFeeder: option }),
		});

		feedInterval = setInterval(() => {
			while (true) {
				if (feeds.length >= limit || pulls >= 200000) {
					stopFeedSearch();
					return;
				}
				const next = generator.next();
				pulls++;
				if (next.done) {
					stopFeedSearch();
					return;
				} else if (next.value !== undefined) {
					feeds = [...feeds, next.value].sort(compareFeeds);
				} else {
					return;
				}
			}
		}, 0);
	}
	function stopFeedSearch() {
		clearInterval(feedInterval);
		feedInterval = undefined;
		searchingFeeds = false;
		feeds = feeds;
	}

	$: {
		if (browser === true)
			onchanged({ feeder, feedee, maxResults });
	}

	// explain an empty hunt: unjuggleable input, or (for the feeder) a two
	// person pattern that was probably meant as the global sequence
	function inputProblem(input, role) {
		const digits = String(input || '').replace(/[^0-9]/g, '');
		if (!digits)
			return null;
		const cycle = 2 * digits.length;
		const passes = [...digits].filter(d => +d % 2 == 1).length;
		if (passes < 1)
			return { message: `this ${role} never passes (no odd throws)` };
		const landings = new Set();
		for (let t = 0; t < cycle; t += 2) {
			const h = +digits[(t / 2) % digits.length];
			if (h > 0 && h % 2 == 0) {
				const landing = (t + h) % cycle;
				if (landings.has(landing)) {
					const problem = { message: `these selfs collide in the ${role}'s own hands — not juggleable as one juggler's sequence` };
					const global = new Siteswap(digits);
					if (role == 'feeder' && global.isValid() && Number.isInteger(global.nProps)) {
						const local = [];
						const globalCycle = digits.length % 2 ? 2 * digits.length : digits.length;
						for (let u = 0; u < globalCycle; u += 2)
							local.push(global.heights[u % digits.length]);
						problem.suggestion = local.join('');
					}
					return problem;
				}
				landings.add(landing);
			}
		}
		return null;
	}
	$: problem = !searchingPrimaries && !primaryOptions.length
		? inputProblem(feedeeFirst ? feedee : feeder, feedeeFirst ? 'feedee' : 'feeder')
		: null;

	function href(result) {
		return './siteswap/' + result.layers.join('.')
			+ '?jugglers=3&hands=' + result.hands.map(h => h.replace(/ /g, '-')).join('.');
	}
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
	.options button.active { background:#0da35c; color:#fff; border-color:#0da35c }
	.options button.active .role { color:#cfe2ff }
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
		bind:value={feedee}
		type=search
		id=feedee
		label='Feedees'
		title="The feedees' shared throws (both juggle the same pattern, e.g. 76); leave empty to generate"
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
			on:click={e => ({ feeder, feedee, maxResults } = feedDefaults) }
		>
			<Icon type=reload/>
		</button>
	{/if}
</div>

<p class=hint>
	One feeder (A) passes with two feedees, who both juggle the same pattern
	a few beats apart. Throws are each juggler's own sequence in four-handed
	heights (odd numbers are passes) — fill in what you know, the rest is
	generated.
</p>

<h5 class=step>1 · the {feedeeFirst ? 'feedees' : 'feeder'} {#if searchingPrimaries}{spinner.charAt(ticks % 8)}{:else}({primaryOptions.length}){/if}</h5>
{#if primaryOptions.length}
	<div class=options>
		{#each primaryOptions as option}
			<button
				class:active={option == selectedPrimary}
				on:click={e => selectPrimary(option)}
			><span class=role>{feedeeFirst ? 'B C' : 'A'}</span> {option}</button>
		{/each}
	</div>
{:else if !searchingPrimaries}
	{#if problem}
		<p class=hint>
			{problem.message}{#if problem.suggestion}{' '}
				— did you mean the two person pattern {feeder.replace(/[^0-9]/g, '')}?
				its feeder half is
				<a href="./feed?feeder={problem.suggestion}" data-sveltekit-reload>{problem.suggestion}</a>
			{/if}
		</p>
	{:else}
		<div>
			<img src=/images/mr_meeseeks_shocked_small.png alt="mr meeseeks is shocked to see no siteswaps">
		</div>
	{/if}
{/if}

{#if selectedPrimary}
	<h5 class=step>2 · the {feedeeFirst ? 'feeder' : 'feedees'} — pick one to watch {#if searchingFeeds}{spinner.charAt(ticks % 8)}{:else}({feeds.length}){/if}</h5>
	<div class=options>
		{#each feeds as result}
			<a href={href(result)} title="view this feed"><span class=role>{feedeeFirst ? 'A' : 'B C'}</span> {feedeeFirst ? result.feeder : result.feedee} ▶</a>
		{/each}
	</div>
{/if}
