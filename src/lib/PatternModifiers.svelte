<script>
	import LayeredSiteswap from '$lib/layeredsiteswap.mjs';
	import { LAYER_CHARS } from '$lib/layeredsiteswap.mjs';
	import { createEventDispatcher } from 'svelte';

	// modifiers in the spirit of prechacthis (github.com/prechac/prechacthis):
	// arrows add/remove a prop on one throw, clicking two throws swaps
	// their landing sites
	// symmetric layered patterns ("prechac land": every juggler plays the
	// same sequence, shifted) show a single local row and every operation
	// is applied to all jugglers at once, keeping the symmetry
	export let siteswap = null; // vanilla Siteswap
	export let layered = null;  // LayeredSiteswap
	export let nJugglers = 1;

	const dispatch = createEventDispatcher();

	// vanilla patterns are edited in juggler-local prechac reading:
	// heights/jugglers, fractional values are passes
	function localLabel(height) {
		const local = height / nJugglers;
		const shown = Number.isInteger(local) ? local : Math.round(local * 100) / 100;
		const index = height % nJugglers;
		return shown + (index ? 'p' + (nJugglers > 2 && index != 1 ? index : '') : '');
	}

	let selected = null;
	let editLayers = false;
	let lastPattern = '';
	let rows = [];
	let symmetricShift = null;
	let symmetricMode = false;

	$: {
		const pattern = layered ? layered.toString() : (siteswap ? siteswap.toString() : '');
		if (pattern != lastPattern) {
			lastPattern = pattern;
			selected = null;
		}

		symmetricShift = layered ? layered.prechacShift() : null;
		symmetricMode = symmetricShift !== null && !editLayers;

		if (layered && symmetricMode) {
			rows = [{
				label: '',
				cells: layered.layers[0].map((token, i) => ({
					layer: 0,
					beat: i,
					label: LayeredSiteswap.tokenToString(token, 0, layered.nLayers),
					up: layered.prechacTransform(i, 1, symmetricShift) !== null,
					down: layered.prechacTransform(i, -1, symmetricShift) !== null,
				})),
			}];
		} else if (layered) {
			rows = layered.layers.map((tokens, k) => ({
				label: LAYER_CHARS[k],
				cells: tokens.map((token, i) => ({
					layer: k,
					beat: i,
					label: LayeredSiteswap.tokenToString(token, k, layered.nLayers),
					up: layered.prechacThis(k, i, 1) !== null,
					down: layered.prechacThis(k, i, -1) !== null,
				})),
			}));
		} else if (siteswap) {
			const localRows = siteswap.localPositions(nJugglers);
			rows = localRows.map((positions, j) => ({
				label: localRows.length > 1 ? String.fromCharCode(65 + j) : '',
				cells: positions.map(position => ({
					layer: j,
					beat: position,
					label: localLabel(siteswap.heights[position]),
					up: siteswap.prechacThis(position, 1) !== null,
					down: siteswap.prechacThis(position, -1) !== null,
				})),
			}));
		} else {
			rows = [];
		}
	}

	function emit(next) {
		if (next)
			dispatch('change', next.toString().split('.'));
	}

	function upDown(cell, direction) {
		selected = null;
		if (layered && symmetricMode)
			emit(layered.prechacTransform(cell.beat, direction, symmetricShift));
		else if (layered)
			emit(layered.prechacThis(cell.layer, cell.beat, direction));
		else
			emit(siteswap.prechacThis(cell.beat, direction));
	}

	function clickThrow(cell) {
		if (!selected) {
			selected = cell;
			return;
		}
		const other = selected;
		selected = null;
		if (other.layer == cell.layer && other.beat == cell.beat)
			return;
		if (layered && symmetricMode)
			emit(layered.prechacSwap(other.beat, cell.beat, symmetricShift));
		else if (layered)
			emit(layered.swapThrows(other.layer, other.beat, cell.layer, cell.beat));
		else
			emit(siteswap.swapThrows(other.beat, cell.beat));
	}
</script>

<style>
	.modifiers { display:inline-block; margin-bottom:0.5em }
	.mod-row { display:flex; align-items:center }
	.mod-layer-label { width:1.2em; color:#495057; font-size:0.9em }
	.mod-cell { display:flex; flex-direction:column; align-items:center; margin-right:0.15em }
	button { border:none; background:none; cursor:pointer; padding:0.05em 0.3em; color:#495057; font-size:0.75em; line-height:1 }
	button:disabled { visibility:hidden }
	button.throw {
		font-size:1.15em; color:#212529; border:1px solid #ced4da; border-radius:0.25em;
		padding:0.15em 0.4em; margin:0.1em 0; background:#fff; min-width:2em
	}
	button.throw:hover { background:#f0f4f8 }
	button.throw.selected { background:#007bff; color:#fff; border-color:#007bff }
	.hint { color:#8a949e; font-size:0.75em; margin:0 0 0.2em 0 }
	.hint a { color:#007bff; cursor:pointer }
</style>

{#if rows.length}
<div class=modifiers>
	<p class=hint title="modifiers in the spirit of prechacthis">
		▲▼ props more/less &nbsp;·&nbsp; click two throws to swap their landing sites
		{#if siteswap && nJugglers > 1}
			&nbsp;·&nbsp; local view
		{/if}
		{#if symmetricMode}
			&nbsp;·&nbsp; symmetric: all jugglers at once
			<!-- svelte-ignore a11y-invalid-attribute -->
			(<a href='javascript:;' on:click={e => { editLayers = true; }}>edit layers</a>)
		{:else if symmetricShift !== null}
			<!-- svelte-ignore a11y-invalid-attribute -->
			&nbsp;·&nbsp; (<a href='javascript:;' on:click={e => { editLayers = false; }}>edit symmetrically</a>)
		{/if}
	</p>
	{#each rows as row}
		<div class=mod-row>
			<span class=mod-layer-label>{row.label}</span>
			{#each row.cells as cell}
				<span class=mod-cell>
					<button
						disabled={!cell.up}
						title="more props: this throw higher (prechac up)"
						on:click={e => upDown(cell, 1)}
					>▲</button>
					<button
						class=throw
						class:selected={selected && selected.layer == cell.layer && selected.beat == cell.beat}
						title="swap landing sites: select two throws"
						on:click={e => clickThrow(cell)}
					>{@html cell.label}</button>
					<button
						disabled={!cell.down}
						title="fewer props: this throw lower (prechac down)"
						on:click={e => upDown(cell, -1)}
					>▼</button>
				</span>
			{/each}
		</div>
	{/each}
</div>
{/if}
