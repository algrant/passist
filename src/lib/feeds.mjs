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

/**
 * check a candidate feed juggles and can be animated
 * returns { layers, hands } or null
 */
function realiseFeed(layerStrings, hands)
{
	const parsed = parseLayerHands(hands, 3, 3);
	if (!parsed.valid)
		return null;
	const result = new LayeredSiteswap(layerStrings, parsed.units);
	if (!result.isValid() || ghostThrowConflicts(result, parsed.layerLimbs))
		return null;
	const jif = result.toJif({
		jugglers: [{}, {}, {}],
		limbs: parsed.limbs,
		layerLimbs: parsed.layerLimbs,
		props: [],
	});
	if (!jif.throws || !jif.throws.length)
		return null;
	return { layers: layerStrings, hands };
}

function lcm(a, b)
{
	function gcd(x, y) { return y ? gcd(y, x % y) : x; }
	return a / gcd(a, b) * b;
}

/*
 * feed wizard: generate steady four-handed feeds over a shared grid
 * (feeder on even beats, feedee b on 1 mod 4, feedee c on 3 mod 4)
 *
 * params: feeder / feedeeB / feedeeC - each juggler's own throw sequence
 * in four-handed heights (digits; odd heights are passes), or '' to be
 * generated; at least one must be given
 *
 * yields { layers, hands, feeder, feedeeB, feedeeC } (locals as spaced
 * token strings) and undefined regularly to let the ui breathe
 */
function* generateFeeds(params)
{
	const inputs = ['feeder', 'feedeeB', 'feedeeC'].map(key =>
		String(params[key] || '').replace(/[^0-9]/g, ''));
	if (!inputs.some(input => input.length))
		return;
	if (inputs.some(input => input.length > 12))
		return;

	// grid: everybody's cycle must fit
	let gridPeriod = 4;
	if (inputs[0])
		gridPeriod = lcm(gridPeriod, 2 * inputs[0].length);
	if (inputs[1])
		gridPeriod = lcm(gridPeriod, 4 * inputs[1].length);
	if (inputs[2])
		gridPeriod = lcm(gridPeriod, 4 * inputs[2].length);
	if (gridPeriod > 48)
		return;

	const owner = t => t % 2 == 0 ? 0 : (t % 4 == 1 ? 1 : 2);
	const ownIndex = t => owner(t) == 0 ? t / 2 : (t - (owner(t) == 1 ? 1 : 3)) / 4;

	// fixed throws from the inputs, open slots to solve
	const heights = new Array(gridPeriod).fill(null);
	const landed = new Array(gridPeriod).fill(false);
	const open = [];
	for (let t = 0; t < gridPeriod; t++) {
		const input = inputs[owner(t)];
		if (!input) {
			open.push(t);
			continue;
		}
		heights[t] = +input[ownIndex(t) % input.length];
	}
	for (let t = 0; t < gridPeriod; t++) {
		const h = heights[t];
		if (h === null || h == 0)
			continue;
		const landing = (t + h) % gridPeriod;
		// feedees only ever pass to the feeder
		if (owner(t) > 0 && owner(landing) > 0 && owner(landing) != owner(t))
			return;
		// nothing lands where nobody throws
		if (heights[landing] === 0)
			return;
		if (landed[landing])
			return; // collision within the fixed throws
		landed[landing] = true;
	}

	// slots still needing a landing: every throwing slot exactly one
	const needs = [];
	for (let t = 0; t < gridPeriod; t++) {
		if (heights[t] === 0)
			continue;
		if (!landed[t])
			needs.push(t);
	}
	if (needs.length != open.length)
		return; // cannot happen with whole open jugglers, guards partial fills

	const used = new Array(needs.length).fill(false);
	const assigned = new Array(gridPeriod).fill(null);
	let ops = 0;

	const buildResult = () => {
		const layers = Array.from({ length: 3 }, () => new Array(gridPeriod).fill('0'));
		const locals = [[], [], []];
		for (let t = 0; t < gridPeriod; t++) {
			const h = heights[t] !== null ? heights[t] : assigned[t];
			const layer = owner(t);
			let token = String(h);
			if (h > 0) {
				const landing = (t + h) % gridPeriod;
				const target = owner(landing);
				if (target != layer)
					token = tokenString(h, target, layer);
			}
			layers[layer][t] = token;
			locals[layer].push(token);
		}
		const hands = [
			'Ar _ Al _',
			'_ Br _ _ _ Bl _ _',
			'_ _ _ Cr _ _ _ Cl',
		];
		const realised = realiseFeed(layers.map(tokens => tokens.join('')), hands);
		if (!realised)
			return null;
		return {
			layers: realised.layers,
			hands: realised.hands,
			feeder: locals[0].join(' '),
			feedeeB: locals[1].join(' '),
			feedeeC: locals[2].join(' '),
		};
	};

	function* fill(position) {
		ops += 1;
		if (ops % 1000 == 0)
			yield;

		if (position == open.length) {
			const result = buildResult();
			if (result)
				yield result;
			return;
		}
		const t = open[position];
		for (let n = 0; n < needs.length; n++) {
			if (used[n])
				continue;
			const landing = needs[n];
			// feedees only pass to the feeder
			if (owner(t) > 0 && owner(landing) > 0 && owner(landing) != owner(t))
				continue;
			const base = ((landing - t) % gridPeriod + gridPeriod) % gridPeriod;
			// the same slot can be reached a full cycle later (higher throw)
			for (let h = base == 0 ? gridPeriod : base; h <= 9; h += gridPeriod) {
				used[n] = true;
				assigned[t] = h;
				yield* fill(position + 1);
				used[n] = false;
			}
		}
		assigned[t] = null;
	}

	yield* fill(0);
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
 * into two feedees with ghost hands, keeping everybody in a steady rhythm:
 * - the feeder keeps their pattern, passes alternate by landing beat
 * - the feedees take turns on the partner's beats (b on 1 mod 4, c on
 *   3 mod 4), keep the partner's passes that fall on their beats, and
 *   fill their waiting beats with the lowest selfs that juggle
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

	const finish = realiseFeed;

	// steady rhythm: feedees take regular turns and self while waiting
	const attempt = gridPeriod => {
		const height = t => heights[t % period];
		const owner = t => 1 + ((t % 4) - 1) / 2; // layer of an odd beat

		const layers = Array.from({ length: 3 }, () => new Array(gridPeriod).fill('0'));
		const feederLandings = [[], []]; // feedee beats served by the feeder

		for (let t = 0; t < gridPeriod; t += 2) {
			const h = height(t);
			if (h == 0)
				continue;
			if (h % 2 == 1) {
				const landing = (t + h) % gridPeriod;
				feederLandings[owner(landing) - 1].push(landing);
				layers[0][t] = tokenString(h, owner(landing), 0);
			} else {
				layers[0][t] = String(h);
			}
		}

		for (let m = 0; m < 2; m++) {
			const layer = 1 + m;
			const beats = [];
			for (let t = 1 + 2 * m; t < gridPeriod; t += 4)
				beats.push(t);

			// the partner's passes stay with whoever owns the beat
			const open = [];    // beats that still need a throw
			const free = [];    // beats that still need a landing
			for (const t of beats) {
				const h = height(t);
				if (h % 2 == 1 && h > 0)
					layers[layer][t] = tokenString(h, 0, layer);
				else
					open.push(t);
				if (!feederLandings[m].includes(t))
					free.push(t);
			}
			if (open.length != free.length)
				return null;

			// lowest selfs connecting the open beats to the free slots
			if (open.length) {
				let best = null;
				for (let shift = 0; shift < open.length; shift++) {
					const selfs = open.map((t, i) => {
						const landing = free[(i + shift) % free.length];
						let h = ((landing - t) % gridPeriod + gridPeriod) % gridPeriod;
						if (h == 0)
							h = gridPeriod;
						return { t, h };
					});
					if (selfs.some(self => self.h > 9))
						continue;
					const total = selfs.reduce((a, self) => a + self.h, 0);
					if (!best || total < best.total)
						best = { selfs, total };
				}
				if (!best)
					return null;
				for (const self of best.selfs)
					layers[layer][self.t] = String(self.h);
			}
		}

		// regular ghost hand rotations
		const hands = [
			'Ar _ Al _',
			'_ Br _ _ _ Bl _ _',
			'_ _ _ Cr _ _ _ Cl',
		];

		return finish(layers.map(tokens => tokens.join('')), hands);
	};

	const attemptBlocks = gridPeriod => {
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

		return finish(layers.map(tokens => tokens.join('')), hands);
	};


	// prefer steady feedees; fall back to block engagements (idle waits)
	// when the waiting selfs would not fit the notation
	for (const factor of [1, 2, 4, 8]) {
		const gridPeriod = period * factor;
		if (gridPeriod % 4)
			continue; // both feedees need whole turns
		const result = attempt(gridPeriod);
		if (result)
			return result;
	}
	for (const factor of [1, 2, 4, 8]) {
		const gridPeriod = period * factor;
		if (gridPeriod % 2)
			continue;
		const result = attemptBlocks(gridPeriod);
		if (result)
			return result;
	}
	return null;
}

export {
	feedSplitSync,
	feedSplit4hsw,
	generateFeeds,
};
