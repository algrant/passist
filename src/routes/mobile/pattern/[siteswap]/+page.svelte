<script>
	import AnimationWidget from '$lib/AnimationWidget.svelte';
	import { buildPattern } from '$lib/patternjif.mjs';
	import { siteswapUrl } from '$lib/passist.mjs';
	import Siteswap from '$lib/siteswap.mjs';
	import { siteswapNames } from '$lib/patterns.mjs';
	import { savedPatterns, savePattern, updatePattern, removePattern } from '$lib/savedpatterns.mjs';
	import patternInfo from '$lib/patterninfo.mjs';
	import { goto } from '$app/navigation';
	import { browser } from '$app/environment';

	export let data;
	let { siteswapInputs, nJugglers, handsInputs } = data;
	$: ({ siteswapInputs, nJugglers, handsInputs } = data);

	// the keypad drives a single vanilla input; layered/feed patterns open
	// read-only here and edit on the classic page
	$: isLayered = siteswapInputs.length > 1;
	$: hasGhosts = handsInputs.some(h => (h || '').includes('_'));
	$: editable = !isLayered && !hasGhosts;

	let input = '';
	$: input = siteswapInputs.join('.');

	let shift = 0;
	let keypadOpen = false;

	$: built = buildPattern(
		editable ? [input] : siteswapInputs,
		nJugglers, handsInputs, { shift });

	$: canonicalUrl = siteswapUrl({
		siteswapInput: editable ? [input] : siteswapInputs,
		nJugglers, handsInput: handsInputs });
	$: savedEntry = $savedPatterns.find(e => e.url == canonicalUrl) || null;
	$: meta = patternInfo(canonicalUrl);
	function lookupName(input, isLayered, valid) {
		if (isLayered || !valid) return undefined;
		try {
			return siteswapNames[new Siteswap(input.replace(/[^0-9a-z]/gi, '').toLowerCase()).canonicString()];
		} catch (e) { return undefined; }
	}
	$: knownName = lookupName(input, isLayered, built.valid);
	$: title = savedEntry ? savedEntry.name : (knownName || (built.valid ? built.displayString : input));

	function key(k) {
		if (k == 'back') input = input.slice(0, -1);
		else if (k == 'clear') input = '';
		else input += k;
		shift = 0;
	}
	function commitUrl() {
		if (browser && built.valid) {
			const url = siteswapUrl({ siteswapInput: [input], nJugglers, handsInput: [''] });
			goto('/mobile/pattern' + url.slice('/siteswap'.length), { replaceState: true, keepFocus: true });
		}
	}

	function toggleSave() {
		if (savedEntry) {
			removePattern(savedEntry.id);
		} else {
			savePattern({
				name: knownName || built.displayString,
				url: canonicalUrl,
				display: (meta ? meta.short : built.displayString) + ' · ' + nJugglers + ' juggler' + (nJugglers == 1 ? '' : 's'),
			});
		}
	}
	function doShift(delta) {
		if (built.period)
			shift = (shift + delta + built.period) % built.period;
	}

	// local throws are indexed by beat: vanilla gives one throw (or null)
	// per beat, layered gives an array of throws per beat (0 or 1 per
	// juggler). normalise to one throw|null per beat so every juggler's
	// row shares a time axis - the feeder on the even beats, the feedees
	// a beat later, gaps where a hand rests
	function beatCells(config) {
		return config.local.map(cell => Array.isArray(cell) ? (cell[0] || null) : cell);
	}
	const isPass = t => t && typeof t.desc == 'string' && t.desc.includes('sub');

	// one aligned grid across all jugglers, padded to the longest row
	function throwGrid(configs) {
		const rows = configs.map(j => ({ name: j.name, cells: beatCells(j) }));
		const cols = Math.max(0, ...rows.map(r => r.cells.length));
		for (const r of rows)
			while (r.cells.length < cols) r.cells.push(null);
		return { rows, cols };
	}
	$: grid = built.startConfigurations ? throwGrid(built.startConfigurations) : null;

	const KEYS = [
		'7','8','9','x','p','back',
		'4','5','6','a','b','c',
		'1','2','3','0','.','clear',
	];
</script>

<svelte:head><title>passist - {title}</title></svelte:head>

<style>
	.top { position:sticky; top:0; z-index:5; background:var(--m-green); color:#fff; padding:0.6em 0.9em }
	.row { display:flex; align-items:center; gap:0.6em }
	.row h1 { font-size:1.1em; flex:1; margin:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
	.star { background:none; border:none; color:#ffd43b; font-size:1.5em; padding:0 }
	.star.off { color:rgba(255,255,255,0.55) }
	.notation { display:inline-block; margin-top:0.3em; font-family:var(--m-mono);
		background:rgba(255,255,255,0.16); border:1px dashed rgba(255,255,255,0.6);
		border-radius:0.4em; padding:0.2em 0.7em; font-size:1.05em; color:#fff }
	.notation.ro { border-style:solid; opacity:0.9 }
	.notation.invalid { background:rgba(160,20,20,0.5); border-color:#ffc9c9 }
	.chips { display:flex; gap:0.35em; margin-top:0.45em; flex-wrap:wrap }
	.chip { background:rgba(255,255,255,0.2); border-radius:1em; padding:0.1em 0.7em; font-size:0.72em }

	.anim { height:40vh; min-height:15em; position:relative; margin:var(--m-pad) var(--m-pad) 0 }
	.anim .w { position:absolute; inset:0; border-radius:var(--m-radius); overflow:hidden }

	.start { display:flex; gap:2em; align-items:center }
	.start .j b { font-size:1.5em; color:var(--m-green-deep) }
	.start .j span { color:var(--m-muted); font-size:0.95em; font-family:var(--m-mono) }
	.legend { color:var(--m-faint); font-size:0.75em; margin-top:0.3em }
	.throwscroll { overflow-x:auto }
	.throws { font-family:var(--m-mono); font-size:1.1em; border-collapse:collapse }
	.throws th { color:var(--m-green-deep); text-align:right; padding-right:0.6em; font-weight:700 }
	.throws td { width:2.1em; min-width:2.1em; text-align:center; padding:0.15em 0; color:var(--m-ink) }
	.throws td.pass { color:var(--m-accent); font-weight:700 }
	.throws .rest { color:#dee2e6 }
	.shiftrow { display:flex; gap:0.5em; margin-top:0.4em }
	.shiftrow button, .linkrow a { flex:1; text-align:center; border:1px solid #ced4da;
		color:var(--m-green-deep); border-radius:var(--m-radius-sm); padding:0.7em 0;
		background:#fff; text-decoration:none; font-size:0.95em; font-family:inherit }
	.linkrow { display:flex; gap:0.5em }

	.keypad { position:fixed; left:0; right:0; bottom:var(--m-nav-h); z-index:40; background:#fff;
		border-top:1px solid #ced4da; box-shadow:0 -4px 16px rgba(0,0,0,0.12);
		padding:0.5em; display:grid; grid-template-columns:repeat(6,1fr); gap:0.4em }
	.keypad button { padding:0.8em 0; font-size:1.15em; border:1px solid #dee2e6;
		border-radius:var(--m-radius-sm); background:var(--m-fill); font-family:var(--m-mono) }
	.keypad button:active { background:#c9edd6 }
	.keypad button.op { background:#eafaf1; color:var(--m-green-deep) }
	.keypad .done { grid-column:span 6; background:var(--m-green); color:#fff; border-color:var(--m-green) }
	.invalid-note { background:#fff4e6; color:#e8590c; padding:0.6em 1em; margin:0 var(--m-pad);
		border-radius:var(--m-radius-sm); font-size:0.85em }
</style>

<div class=top>
	<div class=row>
		<h1>{title}</h1>
		<button class=star class:off={!savedEntry} on:click={toggleSave} title={savedEntry ? 'saved' : 'save'}>
			{savedEntry ? '★' : '☆'}</button>
	</div>
	{#if editable}
		<button class=notation class:invalid={!built.valid} on:click={() => keypadOpen = !keypadOpen}>{input || '…'} ✎</button>
	{:else}
		<span class="notation ro">{built.valid ? built.displayString : input}</span>
	{/if}
	{#if built.valid}
		<div class=chips>
			<span class=chip>{meta ? meta.kind : (nJugglers > 1 ? 'passing' : 'solo')}</span>
			<span class=chip>{nJugglers} juggler{nJugglers == 1 ? '' : 's'}</span>
			<span class=chip>{built.nProps} clubs</span>
			<span class=chip>period {built.period}</span>
		</div>
	{/if}
</div>

{#if built.valid}
	<div class=anim>
		{#key JSON.stringify(built.jif.throws)}
			<div class=w><AnimationWidget jif={built.jif} animationSpeed={0.7} /></div>
		{/key}
	</div>

	{#if built.startConfigurations}
		<div class="m-cards" style="padding-top:0.6em">
			<div class=m-card>
				<h3>Who starts · right | left</h3>
				<div class=m-body>
					<div class=start>
						{#each built.startConfigurations as j}
							<div class=j><b>{j.name}</b>
								<span>{j.startProps['right hand'] || 0} | {j.startProps['left hand'] || 0}</span></div>
						{/each}
					</div>
					<div class=legend>clubs in each hand at the start</div>
				</div>
			</div>

			<div class=m-card>
				<h3>Local throws · aligned by beat</h3>
				<div class=m-body>
					{#if grid}
						<div class=throwscroll>
							<table class=throws>
								{#each grid.rows as row}
									<tr>
										<th>{row.name}</th>
										{#each row.cells as t}
											<td class:pass={isPass(t)}>{#if t}{t.siteswap}{#if isPass(t)}{@html t.desc}{/if}{:else}<span class=rest>·</span>{/if}</td>
										{/each}
									</tr>
								{/each}
							</table>
						</div>
					{/if}
					<div class=shiftrow>
						<button on:click={() => doShift(-1)}>◄ shift</button>
						<button on:click={() => doShift(1)}>shift ►</button>
					</div>
				</div>
			</div>

			<div class=m-card>
				<h3>Go deeper</h3>
				<div class=m-body><div class=linkrow>
					<a href={canonicalUrl}>full controls →</a>
				</div></div>
			</div>
		</div>
	{/if}
{:else}
	<div class=invalid-note>
		{#if input}not juggleable yet — keep typing{:else}type a siteswap to begin{/if}
	</div>
{/if}

{#if keypadOpen && editable}
	<div class=keypad>
		{#each KEYS as k}
			<button class:op={/[xpabc.]|clear|back/.test(k)} on:click={() => key(k)}>{k == 'back' ? '⌫' : k}</button>
		{/each}
		<button class=done on:click={() => { keypadOpen = false; commitUrl(); }}>done ✓</button>
	</div>
{/if}
