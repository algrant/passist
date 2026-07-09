'use strict';

import LayeredSiteswap, { parseLayerHands, ghostThrowConflicts, LAYER_CHARS } from './layeredsiteswap.mjs';

/*
 * feed transforms: one juggler's role is split over two feedees, who
 * partition the passes and only ever pass to the original partner(s)
 */

function jugglerName(i)
{
	return String.fromCharCode(65 + i);
}

function tokenString(height, target, ownLayer)
{
	return height + (target == ownLayer ? '' : LAYER_CHARS[target]);
}

/**
 * split one juggler of an "everyone in time" pattern (one juggler per
 * layer, height unit 2) into two feedees:
 * - passes towards the split juggler alternate between the two copies
 * - the split juggler's own passes stay in the copy engaged on that beat,
 *   the other copy plugs the slot with a self of the same height
 * - an odd number of passes per period doubles the period
 * returns the new layer strings or null (also when the redirect-and-plug
 * result does not juggle, e.g. non-reciprocal passes)
 */
function feedSplitSync(layered, splitLayer)
{
	const nLayers = layered.nLayers;
	const period = layered.period;
	if (nLayers < 2 || splitLayer < 0 || splitLayer >= nLayers)
		return null;
	if (!layered.units.every(unit => unit == 2))
		return null;
	if (!layered.isValid())
		return null;

	// passes towards and from the split juggler, per period
	let incoming = 0;
	let outgoing = 0;
	for (let i = 0; i < period; i++) {
		for (let k = 0; k < nLayers; k++) {
			const token = layered.token(k, i);
			if (token.height == 0)
				continue;
			const target = token.target === null ? k : token.target;
			if (k != splitLayer && target == splitLayer)
				incoming++;
			if (k == splitLayer && target != splitLayer)
				outgoing++;
		}
	}
	if (!incoming && !outgoing)
		return null; // nothing to feed

	const reps = (incoming % 2 || outgoing % 2) ? 2 : 1;
	const newPeriod = period * reps;

	// the split juggler becomes two adjacent layers
	const copy0 = splitLayer;
	const copy1 = splitLayer + 1;
	const newLayerOf = k => k < splitLayer ? k : (k == splitLayer ? copy0 : k + 1);

	const layers = Array.from({ length: nLayers + 1 }, () => new Array(newPeriod));
	const engaged = new Array(newPeriod).fill(null); // which copy the feeder serves
	let incomingNo = 0;
	let outgoingNo = 0;

	for (let i = 0; i < newPeriod; i++) {
		// everybody else: retarget passes towards the split juggler
		for (let k = 0; k < nLayers; k++) {
			if (k == splitLayer)
				continue;
			const token = layered.token(k, i);
			const target = token.height == 0 || token.target === null ? k : token.target;
			let newTarget = newLayerOf(target);
			if (token.height > 0 && target == splitLayer) {
				newTarget = incomingNo % 2 == 0 ? copy0 : copy1;
				engaged[i] = newTarget;
				incomingNo++;
			}
			layers[newLayerOf(k)][i] = tokenString(token.height, newTarget, newLayerOf(k));
		}

		// the split juggler: both copies play the sequence, passes stay in
		// the engaged copy, the other copy plugs with a self
		const token = layered.token(splitLayer, i);
		const target = token.height == 0 || token.target === null ? splitLayer : token.target;
		if (token.height > 0 && target != splitLayer) {
			const keeper = engaged[i] !== null
				? engaged[i]
				: (outgoingNo % 2 == 0 ? copy0 : copy1);
			outgoingNo++;
			const other = keeper == copy0 ? copy1 : copy0;
			layers[keeper][i] = tokenString(token.height, newLayerOf(target), keeper);
			layers[other][i] = tokenString(token.height, other, other);
		} else {
			layers[copy0][i] = tokenString(token.height, copy0, copy0);
			layers[copy1][i] = tokenString(token.height, copy1, copy1);
		}
	}

	const layerStrings = layers.map(tokens => tokens.join(''));
	const result = new LayeredSiteswap(layerStrings, new Array(nLayers + 1).fill(2));
	return result.isValid() ? layerStrings : null;
}

/**
 * split the partner of a two juggler global (four-handed tempo) pattern
 * into two feedees with ghost hands: the feeder keeps every beat, the
 * partner's beats are two-coloured so that their selfs stay within one
 * feedee (odd self chains double the period)
 * returns { layers, hands } or null
 */
function feedSplit4hsw(siteswap)
{
	const heights = siteswap.heights;
	const period = siteswap.period;
	if (period < 1 || !siteswap.isValid())
		return null;
	if (heights.some(h => h < 0 || h > 9))
		return null;

	// juggler 0 feeds, juggler 1 (odd beats) is split
	const attempt = gridPeriod => {
		const height = t => heights[t % period];

		// a feedee's selfs must land in their own hands, so the partner's
		// beats connected by selfs form one chain that goes entirely to one
		// copy; independent chains alternate between the copies
		const colors = new Array(gridPeriod).fill(null);
		const components = [];
		let nextColor = 0;
		for (let start = 1; start < gridPeriod; start += 2) {
			if (colors[start] !== null)
				continue;
			const component = [];
			const stack = [start];
			const seen = {};
			while (stack.length) {
				const t = stack.pop();
				if (seen[t])
					continue;
				seen[t] = true;
				component.push(t);
				const h = height(t);
				if (h > 0 && h % 2 == 0)
					stack.push((t + h) % gridPeriod);
				for (let u = 1; u < gridPeriod; u += 2) {
					const hu = height(u);
					if (hu > 0 && hu % 2 == 0 && (u + hu) % gridPeriod == t)
						stack.push(u);
				}
			}
			for (const t of component)
				colors[t] = nextColor;
			nextColor = 1 - nextColor;
			components.push(component);
		}

		// hand alternation of each copy must close over the period: if the
		// counts come out odd, flipping one odd-sized chain repairs both
		const ownedCount = () => {
			const counts = [0, 0];
			for (let t = 1; t < gridPeriod; t += 2)
				counts[colors[t]]++;
			return counts;
		};
		if (ownedCount()[0] % 2) {
			const oddComponent = components.find(component => component.length % 2);
			if (!oddComponent)
				return null;
			for (const t of oddComponent)
				colors[t] = 1 - colors[t];
		}
		const owned = [[], []];
		for (let t = 1; t < gridPeriod; t += 2)
			owned[colors[t]].push(t);
		if (owned[0].length % 2 || owned[1].length % 2)
			return null;

		// build layers: a = feeder, b/c = the copies
		const layers = Array.from({ length: 3 }, () => new Array(gridPeriod).fill('0'));
		for (let t = 0; t < gridPeriod; t++) {
			const h = height(t);
			if (t % 2 == 0) {
				const landsPartner = h % 2 == 1;
				layers[0][t] = h == 0 ? '0'
					: tokenString(h, landsPartner ? 1 + colors[(t + h) % gridPeriod] : 0, 0);
			} else {
				const layer = 1 + colors[t];
				layers[layer][t] = h == 0 ? '0'
					: tokenString(h, h % 2 == 1 ? 0 : layer, layer);
			}
		}

		// ghost hand rotations
		const feederRotation = ['_', '_', '_', '_'];
		feederRotation[0] = 'Ar';
		feederRotation[2] = 'Al';
		const hands = [feederRotation.join(' ')];
		for (let m = 0; m < 2; m++) {
			const rotation = new Array(gridPeriod).fill('_');
			owned[m].forEach((t, index) => {
				rotation[t] = jugglerName(1 + m) + (index % 2 ? 'l' : 'r');
			});
			hands.push(rotation.join(' '));
		}

		const layerStrings = layers.map(tokens => tokens.join(''));
		const parsed = parseLayerHands(hands, 3, 3);
		if (!parsed.valid)
			return null;
		const result = new LayeredSiteswap(layerStrings, parsed.units);
		if (!result.isValid() || ghostThrowConflicts(result, parsed.layerLimbs))
			return null;
		return { layers: layerStrings, hands };
	};

	for (const factor of [1, 2, 4, 8]) {
		const gridPeriod = period * factor;
		if (gridPeriod % 2)
			continue; // the two jugglers must swap roles evenly
		const result = attempt(gridPeriod);
		if (result)
			return result;
	}
	return null;
}

export {
	feedSplitSync,
	feedSplit4hsw,
};
