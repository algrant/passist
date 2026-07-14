<script>
	import InputField from '$lib/InputField.svelte';
	// TODO: this currently doesn't work
	import DragDropList from '$lib/DragDropList.svelte';
	import Icon from '$lib/Icon.svelte';
	import { jugglerName, hands2limbs, limbs2hands, defaultLimbs } from '$lib/passist.mjs';
	import { defaultLayerHands, layerHandsString, LAYER_CHARS } from '$lib/layeredsiteswap.mjs';

	export let siteswapInputs;
	export let nJugglers;
	export let showHandOrderInput = true;
	export let handsInputs = [''];
	export let idPrefix;
	export let siteswapValid;
	export let handsValid = true;
	export let allowLayers = true;

	let handsInputDefault = '';
	let handsDragDropVisible = false;
	let handsDragDropElement;
	let handsInputElement;
	let handList = [];

	$: nLayers = siteswapInputs.length;
	$: maxLayers = Math.min(LAYER_CHARS.length, 2 * nJugglers);
	$: layerHandsPlaceholders = defaultLayerHands(nLayers, nJugglers).map(layerHandsString);

	$: handsInputDefault = limbs2hands(defaultLimbs(nJugglers));
	$: handList = calculateHandList(handsInputs[0], nJugglers);

	function calculateHandList(handsInput, nJugglers) {
		const limbs = hands2limbs(handsInput, nJugglers) || defaultLimbs(nJugglers);
		return limbs.map(limb => jugglerName(limb.juggler) + ' ' + limb.type.split(' ')[0]);
	}

	function handsDragDropChanged(e) {
		handsInputs[0] = handList.join(' ')
			.replace(/ right/g, 'r')
			.replace(/ left/g, 'l');
	}

	function windowOnClick(e) {
		if (handsDragDropVisible && !handsDragDropElement.contains(e.target)) {
			handsDragDropVisible = false
			handsInputElement.blur();
		}
	}

	function addLayer() {
		siteswapInputs = [...siteswapInputs, ''];
		handsInputs = [...handsInputs, ''];
	}

	function removeLayer() {
		if (nLayers > 1) {
			siteswapInputs = siteswapInputs.slice(0, -1);
			handsInputs = handsInputs.slice(0, -1);
		}
	}

	function onJugglersChanged(e) {
		handsInputs = siteswapInputs.map(() => '');
		// drop layers we no longer have hands for
		const max = Math.min(LAYER_CHARS.length, 2 * nJugglers);
		if (siteswapInputs.length > max) {
			siteswapInputs = siteswapInputs.slice(0, max);
			handsInputs = handsInputs.slice(0, max);
		}
	}
</script>

<style>
	.hands-input {
		display: inline-flex;
		position:relative;
	}
	.hands-input input {
		border-top-left-radius:0;
		border-bottom-left-radius:0;
		padding-right:1.55rem;
		width: 12rem;

		/* NOTE: copy-pasted from InputField.svelte! */
		color: #495057;
		border: 1px solid #ced4da;
		border-radius: 0.25rem;
		-webkit-box-shadow: inset 0 1px 3px #ddd;
		        box-shadow: inset 0 1px 3px #ddd;
		margin:0;
		border-top-left-radius:0;
		border-bottom-left-radius:0;
		-webkit-appearance:none;
	}
	.hands-input input.empty { padding-right:0.3rem }
	.hands-input input::-webkit-search-cancel-button { -webkit-appearance: none }
	.hands-input input.invalid { color:#dc3545 }

	.layer-buttons { display:inline-flex; margin-bottom:1em }
	.layer-buttons button { margin-right:0.5em }

	/* aligned beats read much easier in a fixed width font */
	:global(input.siteswap), .hands-input input {
		font-family: ui-monospace, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace;
	}

	/* one row per layer, hands input to the right of the siteswap input */
	.layer-row { flex-basis:100%; display:flex; flex-flow:row wrap; align-items:center }

	:global(.dragdroplist) { position:absolute !important; left:0; right:0; top:2.4em; z-index:1; box-shadow: rgba(100, 100, 111, 0.2) 0px 7px 29px 0px; border:1px solid gray; background:white }
	:global(.dragdroplist > .list > div.item) { margin-bottom:-1px; border-left:none; border-right:none }
	:global(.dragdroplist > .list > div.item div.content p ) { margin:0 }
	:global(.dragdroplist div.buttons) { visibility:hidden }
</style>

<svelte:window on:touchstart={windowOnClick} on:mousedown={windowOnClick}/>

<div class="pure-form form-inline">
	{#if nLayers == 1}
		<InputField
			bind:value={siteswapInputs[0]}
			id={idPrefix + "SiteswapInput"}
			label=Siteswap
			type=search
			valid={siteswapValid || !siteswapInputs[0]}
			attr={{
				class:     'siteswap',
				inputmode: 'verbatim',
				pattern:   '[0-9a-zA-Z. ]+',
				size:      10,
			}}
			/>
		<InputField
			bind:value={nJugglers}
			id={idPrefix + "NJugglers"}
			type=number
			label='👥'
			title='Number of jugglers'
			min=1
			max=9
			on:change={onJugglersChanged}
			/>

		{#if showHandOrderInput}
		<InputField
			id={idPrefix + "HandOrder"}
			label='Hand order'
			type=custom
			>
			<div class=hands-input>
				<input
					id={idPrefix + "Hands"}
					type=search
					spellcheck=false
					autocomplete=off
					class:empty={!handsInputs[0]}
					bind:value={handsInputs[0]}
					placeholder={handsInputDefault}
					on:focus={e => { handsDragDropVisible = true }}
					bind:this={handsInputElement}
					class:invalid={!handsValid}
					on:keyup={e => { if (e.key == 'Enter') { e.target.blur(); handsDragDropVisible = false;}} }
				>
				{#if handsDragDropVisible}
				<div
					bind:this={handsDragDropElement}
					on:touchstart|capture={e => { handsInputElement.blur(); }}
					on:touchend|capture={handsDragDropChanged}
					on:mouseup|capture={handsDragDropChanged}
				>
					<DragDropList bind:data={handList} />
				</div>
				{/if}
				{#if handsInputs[0]}
				<Icon type=close on:click={e => {handsInputs[0] = '';}}/>
				{/if}
			</div>
		</InputField>
		{/if}
	{:else}
		{#each siteswapInputs as _, li (li)}
			<div class=layer-row>
				<InputField
					bind:value={siteswapInputs[li]}
					id={idPrefix + "SiteswapInput" + li}
					label={'Layer ' + LAYER_CHARS[li]}
					type=search
					valid={siteswapValid || !siteswapInputs[li]}
					attr={{
						class:     'siteswap',
						inputmode: 'verbatim',
						pattern:   '[0-9a-zA-Z. ]+',
						size:      10,
					}}
					/>
				{#if showHandOrderInput}
				<InputField
					id={idPrefix + "HandOrder" + li}
					label='Hands'
					type=custom
					>
					<div class=hands-input>
						<input
							id={idPrefix + "Hands" + li}
							type=search
							spellcheck=false
							autocomplete=off
							class:empty={!handsInputs[li]}
							bind:value={handsInputs[li]}
							placeholder={layerHandsPlaceholders[li]}
							class:invalid={!handsValid}
							on:keyup={e => { if (e.key == 'Enter') e.target.blur(); }}
						>
						{#if handsInputs[li]}
						<Icon type=close on:click={e => {handsInputs[li] = '';}}/>
						{/if}
					</div>
				</InputField>
				{/if}
			</div>
		{/each}
		<InputField
			bind:value={nJugglers}
			id={idPrefix + "NJugglers"}
			type=number
			label='👥'
			title='Number of jugglers'
			min=1
			max=9
			on:change={onJugglersChanged}
			/>
	{/if}

	<span class=layer-buttons>
		{#if allowLayers && nLayers < maxLayers}
			<button
				class="pure-button"
				title="add a synchronous layer thrown at the same time"
				on:click={addLayer}
			>+ {nLayers == 1 ? 'sync layer' : 'layer'}</button>
		{/if}
		{#if nLayers > 1}
			<button
				class="pure-button"
				title="remove the last layer"
				on:click={removeLayer}
			>&minus; layer</button>
		{/if}
	</span>
</div>
