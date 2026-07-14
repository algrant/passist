'use strict';

import Siteswap from './siteswap.mjs';
import LayeredSiteswap, { parseLayerHands, resolveGhostTargets, layersToSyncNotation } from './layeredsiteswap.mjs';
import { feedStructure } from './feeds.mjs';

/*
 * derive display metadata for a saved pattern from its url alone:
 *   { jugglers, props, sync, kind, short }   kind: 'solo' | 'passing' | 'feed'
 * returns null when the url is not a valid pattern link - derived at
 * render time, so it works for old entries and never goes stale
 *
 * short is a compact notation: each juggler's own throws (ghost beats
 * skipped, repetitions reduced), and for feeds the feedees that juggle
 * the same pattern a few beats apart appear only once - the wizard's
 * 7c07c07b07b0 | 0605a05a02 | 05a020605a reads 7c7c7b7b | 65a5a2
 */

function reduceTokens(tokens)
{
	for (let p = 1; p < tokens.length; p++) {
		if (tokens.length % p)
			continue;
		if (tokens.every((token, i) => token == tokens[i % p]))
			return tokens.slice(0, p);
	}
	return tokens;
}

function isRotation(a, b)
{
	if (a.length != b.length)
		return false;
	for (let s = 0; s < b.length; s++) {
		if (a.every((token, i) => token == b[(i + s) % b.length]))
			return true;
	}
	return false;
}

function shortString(layered, layerLimbs, isFeed)
{
	const locals = [];
	for (let k = 0; k < layered.nLayers; k++) {
		const rotation = layerLimbs[k] || [];
		const tokens = [];
		for (let i = 0; i < layered.period; i++) {
			if (!rotation.length || rotation[i % rotation.length] !== null)
				tokens.push(LayeredSiteswap.tokenToString(layered.token(k, i), k, layered.nLayers));
		}
		locals.push(reduceTokens(tokens));
	}
	// in a feed the feedees juggling the same pattern show up once
	const kept = isFeed
		? locals.filter((tokens, k) => !locals.slice(0, k).some(seen => isRotation(seen, tokens)))
		: locals;
	return kept.map(tokens => tokens.join('')).join(' | ');
}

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
		let props, jif, short;
		if (layers.length > 1) {
			const parsedHands = parseLayerHands(handsInputs, layers.length, nJugglers);
			const layered = resolveGhostTargets(
				new LayeredSiteswap(layers, parsedHands.units), parsedHands.layerLimbs);
			if (!layered.isValid())
				return null;
			props = layered.nProps;
			jif = layered.toJif({
				jugglers,
				limbs: parsedHands.limbs,
				layerLimbs: parsedHands.layerLimbs,
				props: [],
			});
			const kind = feedStructure(jif) ? 'feed' : (nJugglers > 1 ? 'passing' : 'solo');
			// solo sync patterns read best in standard (6x,4)* notation
			short = (nJugglers == 1 && layersToSyncNotation(layered))
				|| shortString(layered, parsedHands.layerLimbs, kind == 'feed');
			if (!Number.isInteger(props))
				return null;
			return { jugglers: nJugglers, props, sync: true, kind, short };
		}
		const siteswap = new Siteswap(layers[0]);
		if (!siteswap.isValid())
			return null;
		props = siteswap.nProps;
		jif = siteswap.toJif({
			jugglers,
			limbs: defaultLimbsFor(nJugglers),
			props: [],
		});
		if (!Number.isInteger(props))
			return null;
		const kind = feedStructure(jif) ? 'feed' : (nJugglers > 1 ? 'passing' : 'solo');
		return { jugglers: nJugglers, props, sync: false, kind, short: siteswap.toString() };
	} catch (e) {
		return null;
	}
}

export default patternInfo;
