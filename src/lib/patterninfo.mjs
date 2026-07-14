'use strict';

import Siteswap from './siteswap.mjs';
import LayeredSiteswap, { parseLayerHands } from './layeredsiteswap.mjs';
import { feedStructure } from './feeds.mjs';

/*
 * derive display metadata for a saved pattern from its url alone:
 *   { jugglers, props, sync, kind }   kind: 'solo' | 'passing' | 'feed'
 * returns null when the url is not a valid pattern link - derived at
 * render time, so it works for old entries and never goes stale
 */

function defaultLimbsFor(nJugglers)
{
	return Array.from({ length: 2 * nJugglers }, (_, i) => ({
		juggler: i % nJugglers,
		type: (i < nJugglers ? 'right' : 'left') + ' hand',
	}));
}

function patternInfo(url)
{
	try {
		const match = String(url || '').match(/^\/siteswap\/([^?#]+)(?:\?([^#]*))?/);
		if (!match)
			return null;
		const params = new URLSearchParams(match[2] || '');
		const nJugglers = parseInt(params.get('jugglers')) || 1;
		const layers = match[1].split('.').map(s => s.replace(/[^0-9a-zA-Z]+/g, '').toLowerCase());
		const handsInputs = (params.get('hands') || '').split('.').map(hands => hands.replace(/[^a-zA-Z_]+/g, ' ').trim());
		while (handsInputs.length < layers.length)
			handsInputs.push('');
		handsInputs.length = layers.length;

		const jugglers = Array.from({ length: nJugglers }, () => ({}));
		let props, jif;
		if (layers.length > 1) {
			const parsedHands = parseLayerHands(handsInputs, layers.length, nJugglers);
			const layered = new LayeredSiteswap(layers, parsedHands.units);
			if (!layered.isValid())
				return null;
			props = layered.nProps;
			jif = layered.toJif({
				jugglers,
				limbs: parsedHands.limbs,
				layerLimbs: parsedHands.layerLimbs,
				props: [],
			});
		} else {
			const siteswap = new Siteswap(layers[0]);
			if (!siteswap.isValid())
				return null;
			props = siteswap.nProps;
			jif = siteswap.toJif({
				jugglers,
				limbs: defaultLimbsFor(nJugglers),
				props: [],
			});
		}
		if (!Number.isInteger(props))
			return null;
		const kind = feedStructure(jif) ? 'feed' : (nJugglers > 1 ? 'passing' : 'solo');
		return { jugglers: nJugglers, props, sync: layers.length > 1, kind };
	} catch (e) {
		return null;
	}
}

export default patternInfo;
