<script>
	import SiteswapInput from '$lib/SiteswapInput.svelte';
	import PatternModifiers from '$lib/PatternModifiers.svelte';
	import CausalDiagramWidget from '$lib/CausalDiagramWidget.svelte';
	import AnimationWidget from '$lib/AnimationWidget.svelte';
	import Siteswap from '$lib/siteswap.mjs';
	import LayeredSiteswap, { parseLayerHands, ghostThrowConflicts, resolveGhostTargets, ghostDottedString, syncNotationToLayers, layersToSyncNotation } from '$lib/layeredsiteswap.mjs';
	import { feedSplitSync, arrangeFeedJugglers } from '$lib/feeds.mjs';
	import Icon from '$lib/Icon.svelte';
	import InputField from '$lib/InputField.svelte';
	import { siteswapNames} from '$lib/patterns.mjs';
	import { defaults, useLocalStorage, siteswapUrl, siteswapAlternativesUrl, jugglerName, defaultLimbs, limbs2hands, hands2limbs, jifdev, U } from '$lib/passist.mjs';
	import { savedPatterns, savePattern, updatePattern, removePattern } from '$lib/savedpatterns.mjs';
	import { get as getStore } from 'svelte/store';
	import { goto } from '$app/navigation';
	import { browser } from '$app/environment';

	export let siteswapInputs = ["45678"];
	export let nJugglers = defaults.nJugglers;
	export let handsInputs = [''];
	export let fullscreen = false;

	let siteswapShift = 0;
	let shiftStep = 1;
	let siteswap, strippedInput, originalSiteswap;
	let layered;
	let isLayered = false;
	let heldSync = false; // sync with the 2s held: played at a layer beat per solo beat
	let displayString = '';
	let siteswapValid = false;
	let handsValid = false;
	let period;
	let nProps;
	let siteswapName;
	let startProperties;
	let localPeriod;
	let prechacthisUrl;
	let alternativesUrl;
	let startConfigurations;
	let unusualThrows = false;
	let jif;
	let propType = defaults.propType;
	let jugglingSpeed = defaults.jugglingSpeed;
	let animationSpeed = defaults.animationSpeed;
	let showOrbits = false;
	let sideBySide = false;
	let windowWidth;
	let windowHeight;
	let sharebutton = browser === true && 'share' in navigator;
	let showAnimationWidget = false;
	let limbs = [];
	let layerHandsParsed = null;
	let feedSplits = [];
	let feedWizardUrl = '';
	let title;

	const propColors = [
		'#c0392b', // red
		'#0c0d5d', // blue
		'#f45d20', // orange
		'#ed4694', // pink
		'#6f5499', // violet
		'#00dc3c', // green
		'#ffd700', // yellow
		'#f2f2f2', // white
	];

	if (browser === true) {
		showAnimationWidget = useLocalStorage ? localStorage.getItem("showAnimationWidget") != "false" : true; // NOTE localStorage always saves strings

		if (useLocalStorage) {
			propType = localStorage.getItem("propType") || defaults.propType;
			animationSpeed = localStorage.getItem("animationSpeed") || defaults.animationSpeed;
			sideBySide = localStorage.getItem("sideBySide") == "true";
		}
	}
	$: useLocalStorage && localStorage.setItem("showAnimationWidget", showAnimationWidget ? "true" : "false");
	$: useLocalStorage && localStorage.setItem("propType", propType);
	$: useLocalStorage && localStorage.setItem("animationSpeed", animationSpeed);
	$: useLocalStorage && localStorage.setItem("sideBySide", sideBySide ? "true" : "false");

	// saved patterns: entries are matched by their canonic pattern url;
	// opening one from the saved tab remembers its id so edits can be
	// saved back into the same entry
	let editingSavedId = browser === true && 'sessionStorage' in window
		? sessionStorage.getItem('editingSavedPattern') : null;
	let namingSavedId = null;

	// "update <name>" is only offered while editing that pattern on this
	// page; arriving at some other pattern (generator, patterns list,
	// address bar) remounts the page and forgets the editing state
	if (editingSavedId) {
		const arrivedAt = getStore(savedPatterns).find(entry => entry.id == editingSavedId);
		const arrivalUrl = siteswapUrl({ siteswapInput: siteswapInputs, nJugglers, handsInput: handsInputs });
		if (!arrivedAt || arrivedAt.url != arrivalUrl) {
			editingSavedId = null;
			sessionStorage.removeItem('editingSavedPattern');
		}
	}

	$: canonicalUrl = siteswapUrl({ siteswapInput: siteswapInputs, nJugglers, handsInput: handsInputs });
	$: savedEntry = $savedPatterns.find(entry => entry.url == canonicalUrl) || null;
	$: editingEntry = !savedEntry && editingSavedId
		? $savedPatterns.find(entry => entry.id == editingSavedId) || null : null;

	function patternDisplay() {
		return displayString + ' · ' + nJugglers + ' juggler' + (nJugglers == 1 ? '' : 's');
	}
	function rememberEditing(id) {
		editingSavedId = id;
		if (browser === true && 'sessionStorage' in window)
			sessionStorage.setItem('editingSavedPattern', id);
	}
	function saveCurrent() {
		const entry = savePattern({
			name: siteswapName || displayString,
			url: canonicalUrl,
			display: patternDisplay(),
		});
		namingSavedId = entry.id;
		rememberEditing(entry.id);
	}
	function updateSaved() {
		updatePattern(editingEntry.id, { url: canonicalUrl, display: patternDisplay() });
	}
	function unsaveCurrent() {
		removePattern(savedEntry.id);
		namingSavedId = null;
	}

	function shiftLeft() {
		siteswapShift = (siteswapShift + shiftStep) % period;
	}
	function shiftRight() {
		siteswapShift = (siteswapShift + period - shiftStep) % period;
	}
	// shifting a ghost hands pattern by one beat would put every throw
	// on a ghost slot; the arrows skip to the next alignment that works
	// (a plain function: loop variables inside reactive blocks confuse
	// svelte's invalidation)
	function ghostShiftStep(layered, layerLimbs, period) {
		if (!layerLimbs || !layerLimbs.some(rotation => rotation && rotation.includes(null)))
			return 1;
		for (let s = 1; s < period; s++) {
			if (!ghostThrowConflicts(layered.shift(s), layerLimbs))
				return s;
		}
		return 1;
	}
	function getUrl(p = {}) {
		p = Object.assign({
			siteswapInput: siteswapInputs,
			nJugglers: nJugglers,
			handsInput: handsInputs,
			fullscreen: fullscreen,
		}, p);
		return siteswapUrl(p);
	}
	function onModified(e) {
		siteswapShift = 0;
		siteswapInputs = e.detail;
	}
	function applyFeedSplit(split) {
		siteswapShift = 0;
		nJugglers = split.nJugglers;
		siteswapInputs = split.layers;
		handsInputs = split.hands;
	}
	function onFullscreenChange(e) {
		const url = getUrl({fullscreen: e.detail});
		goto(url);
	}
	function buildJugglers(nJugglers, sideBySide) {
		const circleRadius = 1.2 + nJugglers * 0.2;
		const jugglers = [];
		for (let i = 0; i < nJugglers; i++) {
			const juggler = {
				name: jugglerName(i),
			};
			if (nJugglers == 1) {
				Object.assign(juggler, {
					position: [0, 0, 0],
					lookAt:   [0, 0, 1],
				});
			} else if (nJugglers == 2 && sideBySide) {
				const x = i ? 0.7 : -0.7;
				Object.assign(juggler, {
					position: [x, 0, 0],
					lookAt:   [x, 0, 1],
				});
			} else {
				const a = Math.PI * 2 * i / nJugglers;
				const round = x => Math.round(x * 1000) / 1000;
				Object.assign(juggler, {
					position: [round(circleRadius * Math.cos(a)), 0, round(circleRadius * Math.sin(a))],
					lookAt:   [0, 0, 0],
				});
			}
			jugglers.push(juggler);
		}
		return jugglers;
	}
	// the feeder's own throws: the even beats of a two juggler pattern
	// (a plain function: loop variables inside reactive blocks confuse
	// svelte's invalidation)
	function feederLocalString(siteswap, period) {
		const cycle = period % 2 ? 2 * period : period;
		const local = [];
		for (let t = 0; t < cycle; t += 2)
			local.push(siteswap.heights[t % period]);
		return local.join('');
	}
	function syncFeedSplits(layered, layerCount, jugglerCount) {
		const splits = [];
		for (let k = 0; k < layerCount; k++) {
			const split = feedSplitSync(layered, k);
			if (split)
				splits.push({
					label: jugglerName(k) + ' into two feedees',
					nJugglers: jugglerCount + 1,
					layers: split,
					hands: split.map(() => ''),
				});
		}
		return splits;
	}
	function buildProps(nProps, propType) {
		const props = [];
		for (let i = 0; i < nProps; i++)
			props.push({
				color: propColors[i % propColors.length],
				type: propType,
			});
		return props;
	}

	// standard sync notation like (6x,4)* pasted into the input becomes
	// two classic sync layers
$:	{
		if (siteswapInputs.length == 1 && String(siteswapInputs[0]).includes('(')) {
			const layers = syncNotationToLayers(siteswapInputs[0]);
			if (layers) {
				siteswapShift = 0;
				siteswapInputs = layers;
				handsInputs = ['', ''];
			}
		}
	}

$:	{
		isLayered = siteswapInputs.length > 1;

		if (!isLayered) {
			strippedInput = String(siteswapInputs[0]).replace(/[^0-9a-zA-Z]/g, '').toLowerCase();
			originalSiteswap = new Siteswap(strippedInput);
			siteswap = originalSiteswap.shift(siteswapShift);
			layered = null;
			layerHandsParsed = null;
			shiftStep = 1;
			heldSync = false;

			if (nJugglers > 0) {
				const jugglers = buildJugglers(nJugglers, sideBySide);

				limbs = hands2limbs(handsInputs[0], nJugglers);
				handsValid = limbs || !handsInputs[0];
				if (!limbs)
					limbs = defaultLimbs(nJugglers);

				siteswapValid = siteswap.isValid();
				displayString = siteswap.toString();
				period = siteswap.period;
				nProps = siteswap.nProps;

				siteswapName = siteswapNames[siteswap.canonicString()];

				jif = siteswap.toJif({
					name: siteswapName ? siteswapName + " (" + siteswap.toString() + ")" : undefined,
					generator: 'passist', // TODO: put version of package.json here again
					jugglers: jugglers,
					limbs: limbs,
					props: buildProps(nProps, propType),
					flipTwos: true
				});
				arrangeFeedJugglers(jif);
				startProperties = siteswap.getStartProperties(nJugglers);

				startConfigurations = siteswap.startConfigurations(limbs);
				localPeriod = startConfigurations[0].local.length;
				unusualThrows = startConfigurations.some(
					configuration => configuration.local.some(
						localthrow => localthrow && localthrow.unusual
					)
				);

				prechacthisUrl = '';
				if (nJugglers == 2 && limbs.length == 4 && (period % 2) == 1) {
					prechacthisUrl = 'http://prechacthis.takeouts.eu/info.php?pattern=['
						+ startConfigurations[0].local.map(x => {
							var h = x.height / 2;
							return 'p(' + h + (+x.height & 1 ? ',1,' + (h + period / 2) : ',0,' + h) + ')';
						}).join(',')
					+ ']&persons=2';
				}


				const alternativesSiteswap = siteswap.toString().repeat(localPeriod * nJugglers / period);
				alternativesUrl = siteswapAlternativesUrl({
					siteswapInput: alternativesSiteswap,
					nJugglers,
					handsInput: handsInputs[0],
				});

				feedSplits = [];
				feedWizardUrl = '';
				if (nJugglers == 2 && siteswapValid && !handsInputs[0] && siteswap.heights.every(h => h <= 9))
					feedWizardUrl = U('/feed', { feeder: feederLocalString(siteswap, period) });

			} else {
				siteswapValid = false;
			}
		} else {
			// dots are ghost beat zeros
			const strippedLayers = siteswapInputs.map(s => String(s).replace(/\./g, '0').replace(/[^0-9a-zA-Z]/g, '').toLowerCase());
			siteswap = null;
			layered = null;
			heldSync = false;

			siteswapName = undefined;
			startProperties = null;
			unusualThrows = false;
			prechacthisUrl = '';
			alternativesUrl = '';

			if (nJugglers > 0) {
				const jugglers = buildJugglers(nJugglers, sideBySide);

				const parsedHands = parseLayerHands(handsInputs, siteswapInputs.length, nJugglers);
				layerHandsParsed = parsedHands;
				limbs = parsedHands.limbs;
				handsValid = parsedHands.valid;

				// heights are read per juggler (hands per juggler in the rotation)
				layered = new LayeredSiteswap(strippedLayers, parsedHands.units).shift(siteswapShift);
				layered = resolveGhostTargets(layered, parsedHands.layerLimbs);

				if (ghostThrowConflicts(layered, parsedHands.layerLimbs))
					handsValid = false;

				siteswapValid = layered.isValid();
				heldSync = siteswapValid && handsValid && layered.heldSync(limbs, parsedHands.layerLimbs);
				// plain solo sync patterns read best in standard (6x,4)* notation
				const syncNotation = nJugglers == 1 && siteswapValid ? layersToSyncNotation(layered) : null;
				displayString = syncNotation || ghostDottedString(layered, parsedHands.layerLimbs);
				shiftStep = ghostShiftStep(layered, parsedHands.layerLimbs, layered.period);
				period = layered.period;
				nProps = layered.nProps;
				localPeriod = period;

				jif = layered.toJif({
					generator: 'passist',
					jugglers: jugglers,
					limbs: limbs,
					layerLimbs: parsedHands.layerLimbs,
					props: buildProps(nProps, propType),
					flipTwos: true
				});
				arrangeFeedJugglers(jif);

				startConfigurations = siteswapValid && parsedHands.layerLimbs.every(rotation => rotation.length)
					? layered.startConfigurations(limbs, parsedHands.layerLimbs)
					: null;

				// one juggler per layer, no ghosts: any juggler can be split
				// into a pair of feedees
				const perJuggler = siteswapValid && handsValid
					&& parsedHands.layerLimbs.every((rotation, k) =>
						rotation.length && rotation.every(limbId => limbId !== null && limbs[limbId].juggler == k));
				feedSplits = perJuggler ? syncFeedSplits(layered, siteswapInputs.length, nJugglers) : [];
			} else {
				siteswapValid = false;
			}
		}


		title = (isLayered ? 'Sync siteswap ' : 'Siteswap ') + (isLayered ? displayString : strippedInput);
		if (siteswapName)
			title += ' (' + siteswapName + ')';
		title += ', ' + nJugglers + ' jugglers';
		const handsTitle = handsInputs.filter(h => h).join(' / ');
		if (handsTitle)
			title += ', hands: ' + handsTitle;
	}

	function prechac(x, nJugglers) {
		return Math.round(+x / nJugglers * 100) / 100;
	}

	function word(x) {
		var word = [
			'wait',
			1,
			'zip',
			3,
			'flip',
			'zap',
			'self',
			'single pass',
			'heff',
			'double pass',
			'triple self',
			'triple pass'
		][x];
		return word ? word : x;
	}

	function share() {
		navigator.share({
			url: location.href,
			title: title + ' - passist.org',
		});
		return false;
	}

	function sum(arr) {
		return arr.reduce(function(a, b) { return a + b; }, 0);
	}
</script>

<style>
	.causalDiagram { overflow-x:auto; margin-bottom:1em }
	a.arrow { color:inherit; text-decoration:none; cursor:pointer }
	.sharebutton { margin-top:1em }
	.localThrows { overflow-x:auto; margin-bottom:1em }
	.animationWidget { max-width:100%; overflow-x:auto; overflow-y:hidden }
	.localThrows td { white-space:nowrap }
	.jif-button { float:right; margin-left:0.5em }
	label.pure-button { margin:0 }
	td.space { padding-left:0.5em }
	.animation-controls { display:flex; flex-flow:row wrap }
	.feedsplits { margin:0 0 0.8em 0 }
	.feedsplits button { font-size:0.85em; margin-right:0.5em }
	.save-button { font-size:1rem; vertical-align:middle; margin-left:0.3em }
	.save-button.saved { color:#f08c00 }
	.save-name { font-size:1rem; vertical-align:middle }
	.save-name-button {
		font-size:1rem; font-family:inherit; vertical-align:middle;
		color:#868e96; background:none; border:none; cursor:text; padding:0
	}
	.save-name-button:hover { color:#495057; text-decoration:underline dotted }
</style>

<svelte:window bind:innerWidth={windowWidth} bind:innerHeight={windowHeight} />

<svelte:head>
	<title>passist - {title}</title>
</svelte:head>

<SiteswapInput
	bind:siteswapInputs
	bind:nJugglers
	bind:handsInputs
	bind:siteswapValid
	bind:handsValid
	idPrefix=main
/>
{#if jifdev}
	<button class="pure-button jif-button" on:click={e => {
		localStorage.setItem("jif", JSON.stringify(jif, null, 2)); goto('/jif');
	}}>
		<Icon type=code /> JIF
	</button>
{/if}

{#if siteswapValid || fullscreen}
	<h2>
		<!-- TODO: put correct siteswap shift in href -->
		<!-- svelte-ignore a11y-invalid-attribute -->
		<a class=arrow href='javascript:;' on:click={shiftLeft}>◄</a>
		{displayString}
		<!-- svelte-ignore a11y-invalid-attribute -->
		<a class=arrow href='javascript:;' on:click={shiftRight}>►</a>

		{siteswapName ? siteswapName : ''}

		{#if siteswapValid}
			{#if savedEntry}
				<button class="pure-button save-button saved" title="remove from saved patterns" on:click={unsaveCurrent}>★</button>
				{#if namingSavedId == savedEntry.id}
					<!-- svelte-ignore a11y-autofocus -->
					<input
						class=save-name
						title="name this pattern"
						autofocus
						value={savedEntry.name}
						on:input={e => updatePattern(savedEntry.id, { name: e.target.value })}
						on:keydown={e => { if (e.key == 'Enter' || e.key == 'Escape') e.target.blur(); }}
						on:blur={e => namingSavedId = null}
					>
				{:else}
					<button class=save-name-button title="rename this pattern" on:click={e => namingSavedId = savedEntry.id}>{savedEntry.name}</button>
				{/if}
			{:else}
				<button class="pure-button save-button" title="save this pattern" on:click={saveCurrent}>☆ save</button>
				{#if editingEntry}
					<button class="pure-button save-button" title="save your edits into this saved pattern" on:click={updateSaved}>★ update “{editingEntry.name}”</button>
				{/if}
			{/if}
		{/if}
	</h2>

	{#if siteswapValid}
		<PatternModifiers
			siteswap={isLayered ? null : siteswap}
			layered={isLayered ? layered : null}
			limbs={layerHandsParsed ? layerHandsParsed.limbs : null}
			layerLimbs={layerHandsParsed ? layerHandsParsed.layerLimbs : null}
			{nJugglers}
			on:change={onModified}
		/>
		{#if feedSplits.length || feedWizardUrl}
			<p class=feedsplits>
				{#each feedSplits as split}
					<button class="pure-button" on:click={e => applyFeedSplit(split)}>feed: split {split.label}</button>
				{/each}
				{#if feedWizardUrl}
					<a class="pure-button" href={feedWizardUrl}>build a feed from this →</a>
				{/if}
			</p>
		{/if}
	{/if}

	{#if isLayered}
		<p>
			{nProps} props, period {period}, synchronous ({siteswapInputs.length} layers)
		</p>
	{:else}
		<p>
			{nProps} props, period {period}, squeezes {startProperties.squeezes}{startProperties.isGroundState ? ', ground state' : ''}, orbits: {siteswap.orbits().map(orbit => Siteswap.heightsToString(orbit) + ' (' + (sum(orbit)/period) + ' props)').join(' ')}

			<!--
			{#if nJugglers > 1}
			, interface: {siteswap.globalInterface(nJugglers)}
			{/if}
			-->
		</p>
	{/if}
	{#if nJugglers > 1 && !isLayered}
		<div class=localThrows>
			<table>
				<tr>
					<td>Local&nbsp;</td>
					<td class=space />
					<td colspan={localPeriod + 1}>Siteswap</td>
					<td colspan={localPeriod + 1}>
						{#if prechacthisUrl}
							<a href={prechacthisUrl}>Prechac</a>
						{:else}
							Local
						{/if}
					</td>

					{#if nJugglers == 2 && !unusualThrows}
						<td colspan={localPeriod}>Words</td>
					{/if}
				</tr>
				{#each startConfigurations as j}
					<tr>
						<th>{j.name} <sub>{j.startProps['left hand'] || 0}|{j.startProps['right hand'] || 0}</sub></th>
						<td class=space />
						{#each j.local as t}
							<td>{#if t}{t.siteswap}{@html t.desc}{/if}&nbsp;</td>
						{/each}
						<td class=space />
						{#each j.local as t}
							<td>
								{#if t}{prechac(t.height, nJugglers)}{@html t.desc}{:else}&nbsp;{/if}
							</td>
						{/each}
						{#if nJugglers == 2 && !unusualThrows}
							<td class=space />
							{#each j.local as t}
								<td>{#if t}{word(t.height)},{/if}&nbsp;</td>
							{/each}
						{/if}
					</tr>

				{/each}
			</table>

		</div>
	{/if}
	{#if nJugglers > 1 && isLayered && startConfigurations}
		<div class=localThrows>
			<table>
				<tr>
					<td>Local&nbsp;</td>
					<td class=space />
					<td colspan={localPeriod}>Siteswap</td>
				</tr>
				{#each startConfigurations as j}
					<tr>
						<th>{j.name} <sub>{j.startProps['left hand'] || 0}|{j.startProps['right hand'] || 0}</sub></th>
						<td class=space />
						{#each j.local as beatThrows}
							<td>
								{#if beatThrows.length > 1}({/if}{#each beatThrows as t, ti}{#if ti},{/if}{t.siteswap}{@html t.desc}{/each}{#if beatThrows.length > 1}){/if}&nbsp;
							</td>
						{/each}
					</tr>
				{/each}
			</table>

		</div>
	{/if}

	{#if siteswapValid && jif.throws && jif.throws.length}
		<div class=causalDiagram>
			<CausalDiagramWidget
				{jif}
				{startConfigurations}
				layered={isLayered && !heldSync}
				held={heldSync}
				steps={isLayered ? jif.throws.length * 2 : nJugglers * period * 2}
			/>
		</div>
	{/if}

	{#if showAnimationWidget}
	<div class="animationWidget">
		<div style="width:{windowWidth > 1032 ? 1000 : windowWidth - 32}px; height:300px">
			<AnimationWidget
				{jif}
				initialFullscreen={fullscreen}
				closeButton={true}
				enableSettings={true}
				valid={siteswapValid}
				jugglingSpeed={parseFloat(jugglingSpeed)}
				animationSpeed={parseFloat(animationSpeed)}
				{showOrbits}
				on:fullscreenchange={onFullscreenChange}
				on:close={e => {showAnimationWidget = false;}}
			>
			<SiteswapInput
					bind:siteswapInputs
					bind:nJugglers
					bind:handsInputs
					bind:siteswapValid
					bind:handsValid
					idPrefix=animation
				/>
				<InputField
					id=proptype
					type=custom
					label="Prop type"
				>
					<label class="pure-button" class:pure-button-active={propType == 'ball'}>
						<input type="radio" bind:group={propType} value="ball" autocomplete="off"> Balls
					</label>
					<label class="pure-button" class:pure-button-active={propType == 'club'}>
						<input type="radio" bind:group={propType} value="club" autocomplete="off"> Clubs
					</label>
				</InputField>
				<InputField
					bind:value={jugglingSpeed}
					type=range
					id=jugglingspeed
					label='Juggling speed'
					step=0.1
					min=1
					max=5
					defaultValue={defaults.jugglingSpeed}
				/>
				<InputField
					bind:value={animationSpeed}
					type=range
					id=animationspeed
					label='Animation speed'
					step=0.1
					min=0.1
					max=2
					defaultValue={defaults.animationSpeed}
				/>
				<InputField
					id=orbits
					bind:value={showOrbits}
					type=checkbox
					label="Show orbits"
				/>
				{#if nJugglers == 2}
					<InputField
						id=sidebyside
						bind:value={sideBySide}
						type=checkbox
						label="Side by side"
						title="Jugglers stand side by side instead of face to face"
					/>
				{/if}
			</AnimationWidget>
		</div>
	</div>
	<p class=animation-controls>
		<InputField
			bind:value={animationSpeed}
			type=range
			id=animationspeed
			label='Animation speed'
			step=0.1
			min=0.1
			max=2
			defaultValue={defaults.animationSpeed}
		/>
		{#if nJugglers == 2}
			<InputField
				id=sidebysidemain
				bind:value={sideBySide}
				type=checkbox
				label="Side by side"
				title="Jugglers stand side by side instead of face to face"
			/>
		{/if}
	</p>

	{:else}
		<button class="pure-button" on:click={e => {showAnimationWidget = true;}}>Show Animation</button>
	{/if}


	{#if sharebutton}
		<p>
			<button class="sharebutton pure-button" on:click={share}><Icon type=send /> share</button>
		</p>
	{/if}

	{#if siteswapValid && !isLayered}
		<p>
			<a href="{alternativesUrl}" class="pure-button">{#if nJugglers >= 2}Compatible{:else}Similar{/if} siteswaps (beta)</a>
		</p>
	{/if}

{:else if siteswapInputs.some(s => s)}
	<div>
		<img src=/images/mr_meeseeks_shocked_small.png alt="mr meeseeks is shocked to see an invalid siteswap" >
		<p>Invalid Siteswap</p>
	</div>
{:else}
	<!-- empty string: no output -->
{/if}
