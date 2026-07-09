<script>
	import Siteswap from '$lib/siteswap.mjs';
	import LayeredSiteswap from '$lib/layeredsiteswap.mjs';
	import { LAYER_CHARS } from '$lib/layeredsiteswap.mjs';
	import { createEventDispatcher } from 'svelte';

	// modifiers in the spirit of prechacthis (github.com/prechac/prechacthis):
	// arrows add/remove a prop on one throw, clicking two throws swaps
	// their landing sites
	export let siteswap = null; // vanilla Siteswap
	export let layered = null;  // LayeredSiteswap

	const dispatch = createEventDispatcher();

	let selected = null;
	let lastPattern = '';
	let rows = [];

	$: {
		const pattern = layered ? layered.toString() : (siteswap ? siteswap.toString() : '');
		if (pattern != lastPattern) {
			lastPattern = pattern;
			selected = null;
		}

		if (layered) {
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
			rows = [{
				label: '',
				cells: siteswap.heights.map((height, i) => ({
					layer: 0,
					beat: i,
					label: Siteswap.heightToChar(height),
					up: siteswap.prechacThis(i, 1) !== null,
					down: siteswap.prechacThis(i, -1) !== null,
				})),
			}];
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
		emit(layered
			? layered.prechacThis(cell.layer, cell.beat, direction)
			: siteswap.prechacThis(cell.beat, direction));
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
		emit(layered
			? layered.swapThrows(other.layer, other.beat, cell.layer, cell.beat)
			: siteswap.swapThrows(other.beat, cell.beat));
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
</style>

{#if rows.length}
<div class=modifiers>
	<p class=hint title="modifiers in the spirit of prechacthis">▲▼ one prop more/less &nbsp;·&nbsp; click two throws to swap their landing sites</p>
	{#each rows as row}
		<div class=mod-row>
			<span class=mod-layer-label>{row.label}</span>
			{#each row.cells as cell}
				<span class=mod-cell>
					<button
						disabled={!cell.up}
						title="one prop more: this throw a full cycle later (prechac up)"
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
						title="one prop less: this throw a full cycle earlier (prechac down)"
						on:click={e => upDown(cell, -1)}
					>▼</button>
				</span>
			{/each}
		</div>
	{/each}
</div>
{/if}
