'use strict';

import Siteswap from './siteswap.mjs';
import LayeredSiteswap, { parseLayerHands, ghostThrowConflicts, resolveGhostTargets, ghostDottedString, layersToSyncNotation } from './layeredsiteswap.mjs';
import { arrangeFeedJugglers } from './feeds.mjs';
import { hands2limbs, defaultLimbs, jugglerName } from './passist.mjs';

/*
 * build everything the pattern views need from the same inputs the
 * classic siteswap page uses - a shared, tested path so the mobile
 * page can't drift from the real animation
 */

const propColors = [
	'#c0392b', '#0c0d5d', '#f45d20', '#ed4694', '#6f5499',
	'#00dc3c', '#ffd700', '#f2f2f2',
];

function buildJugglers(nJugglers, sideBySide)
{
	const circleRadius = 1.2 + nJugglers * 0.2;
	const round = x => Math.round(x * 1000) / 1000;
	const jugglers = [];
	for (let i = 0; i < nJugglers; i++) {
		const juggler = { name: jugglerName(i) };
		if (nJugglers == 1) {
			Object.assign(juggler, { position: [0, 0, 0], lookAt: [0, 0, 1] });
		} else if (nJugglers == 2 && sideBySide) {
			const x = i ? 0.7 : -0.7;
			Object.assign(juggler, { position: [x, 0, 0], lookAt: [x, 0, 1] });
		} else {
			const a = Math.PI * 2 * i / nJugglers;
			Object.assign(juggler, {
				position: [round(circleRadius * Math.cos(a)), 0, round(circleRadius * Math.sin(a))],
				lookAt: [0, 0, 0],
			});
		}
		jugglers.push(juggler);
	}
	return jugglers;
}

function buildProps(nProps, propType)
{
	const props = [];
	for (let i = 0; i < nProps; i++)
		props.push({ color: propColors[i % propColors.length], type: propType });
	return props;
}

/**
 * inputs: array of layer strings (one entry = vanilla), nJugglers,
 * array of hands strings, options { sideBySide, propType, shift }
 * returns { valid, isLayered, jif, displayString, nProps, period,
 *           startConfigurations } - startConfigurations may be null
 */
function buildPattern(siteswapInputs, nJugglers, handsInputs, options = {})
{
	const propType = options.propType || 'club';
	const sideBySide = !!options.sideBySide;
	const shift = options.shift || 0;
	const isLayered = siteswapInputs.length > 1;

	try {
		if (!isLayered) {
			const stripped = String(siteswapInputs[0] || '').replace(/[^0-9a-zA-Z]/g, '').toLowerCase();
			const siteswap = new Siteswap(stripped).shift(shift);
			const valid = !!stripped && siteswap.isValid() && Number.isInteger(siteswap.nProps);
			if (!valid)
				return { valid: false, isLayered };

			let limbs = hands2limbs(handsInputs[0], nJugglers);
			const handsValid = !!limbs || !handsInputs[0];
			if (!limbs)
				limbs = defaultLimbs(nJugglers);

			const jif = siteswap.toJif({
				jugglers: buildJugglers(nJugglers, sideBySide),
				limbs,
				props: buildProps(siteswap.nProps, propType),
				flipTwos: true,
			});
			arrangeFeedJugglers(jif);

			return {
				valid: true,
				isLayered: false,
				handsValid,
				jif,
				displayString: siteswap.toString(),
				nProps: siteswap.nProps,
				period: siteswap.period,
				startConfigurations: siteswap.startConfigurations(limbs),
			};
		}

		const strippedLayers = siteswapInputs.map(s =>
			String(s).replace(/\./g, '0').replace(/[^0-9a-zA-Z]/g, '').toLowerCase());
		const parsed = parseLayerHands(handsInputs, siteswapInputs.length, nJugglers);
		let layered = new LayeredSiteswap(strippedLayers, parsed.units).shift(shift);
		layered = resolveGhostTargets(layered, parsed.layerLimbs);

		const valid = layered.isValid() && !ghostThrowConflicts(layered, parsed.layerLimbs);
		if (!valid)
			return { valid: false, isLayered: true };

		const jif = layered.toJif({
			jugglers: buildJugglers(nJugglers, sideBySide),
			limbs: parsed.limbs,
			layerLimbs: parsed.layerLimbs,
			props: buildProps(layered.nProps, propType),
			flipTwos: true,
		});
		arrangeFeedJugglers(jif);

		const syncNotation = nJugglers == 1 ? layersToSyncNotation(layered) : null;
		const startConfigurations = parsed.layerLimbs.every(rotation => rotation.length)
			? layered.startConfigurations(parsed.limbs, parsed.layerLimbs)
			: null;

		return {
			valid: true,
			isLayered: true,
			handsValid: parsed.valid,
			heldSync: layered.heldSync(parsed.limbs, parsed.layerLimbs),
			jif,
			displayString: syncNotation || ghostDottedString(layered, parsed.layerLimbs),
			nProps: layered.nProps,
			period: layered.period,
			startConfigurations,
		};
	} catch (e) {
		return { valid: false, isLayered };
	}
}

export { buildPattern, buildJugglers, buildProps, propColors };
