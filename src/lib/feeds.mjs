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
 * feed wizard: generate four-handed feeds where everybody juggles at the
 * same tempo - the feeder on the even beats, both feedees together on the
 * odd beats (half a beat behind the feeder), ghost hands
 *   Ar _ Al _  |  _ Br _ Bl  |  _ Cr _ Cl
 *
 * params: feeder / feedeeB / feedeeC - each juggler's own throw sequence
 * in four-handed heights (digits; odd heights are passes), or '' to be
 * generated; at least one must be given
 *
 * which feedee a feeder pass goes to is part of the search: both feedees
 * have a hand on every landing beat, the pass letter decides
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

	let gridPeriod = 4;
	for (const input of inputs) {
		if (input)
			gridPeriod = lcm(gridPeriod, 2 * input.length);
	}
	if (gridPeriod > 48)
		return;

	// slots: layer 0 on the even beats, layers 1 and 2 both on the odd beats
	const slotKey = (layer, t) => layer * gridPeriod + t;
	const slots = [];
	for (let t = 0; t < gridPeriod; t += 2)
		slots.push({ layer: 0, t });
	for (let layer = 1; layer <= 2; layer++) {
		for (let t = 1; t < gridPeriod; t += 2)
			slots.push({ layer, t });
	}

	// fixed throws from the inputs
	const heights = {};      // slotKey -> height
	const landed = {};       // slotKey -> true
	const open = [];
	const feederPasses = []; // fixed feeder passes: the target is a choice
	for (const slot of slots) {
		const input = inputs[slot.layer];
		if (!input) {
			open.push(slot);
			continue;
		}
		const index = slot.layer == 0 ? slot.t / 2 : (slot.t - 1) / 2;
		const h = +input[index % input.length];
		heights[slotKey(slot.layer, slot.t)] = h;
		if (h == 0)
			continue;
		const landing = (slot.t + h) % gridPeriod;
		if (slot.layer == 0 && h % 2 == 1) {
			feederPasses.push({ t: slot.t, landing });
		} else {
			// selfs stay in their layer, feedee passes go to the feeder
			const target = h % 2 == 0 ? slot.layer : 0;
			const key = slotKey(target, landing);
			if (landed[key])
				return; // collision within the fixed throws
			landed[key] = true;
		}
	}
	// nothing may land on a fixed zero
	const throwsAt = key => !(key in heights) || heights[key] > 0;
	for (const key of Object.keys(landed)) {
		if (!throwsAt(+key))
			return;
	}

	// enumerate the target assignments of the fixed feeder passes first,
	// then round robin between them, so every feeder variant appears early
	// instead of the first one hogging the result budget
	const passTargets = new Array(feederPasses.length).fill(0);
	const assignments = [];
	const symmetric = !inputs[1] && !inputs[2];
	const collectTargets = index => {
		if (index == feederPasses.length) {
			// a fixed feeder with several passes must reach both feedees
			if (feederPasses.length >= 2 && (!passTargets.includes(1) || !passTargets.includes(2)))
				return;
			assignments.push({ passTargets: passTargets.slice(), landed: { ...landed } });
			return;
		}
		const lastTarget = index == 0 && symmetric ? 1 : 2;
		for (let target = 1; target <= lastTarget; target++) {
			const key = slotKey(target, feederPasses[index].landing);
			if (landed[key])
				continue;
			if (!throwsAt(key))
				continue;
			landed[key] = true;
			passTargets[index] = target;
			collectTargets(index + 1);
			delete landed[key];
		}
	};
	collectTargets(0);

	// locals repeat with the grid, show the smallest period
	const reduceTokens = tokens => {
		for (let p = 1; p < tokens.length; p++) {
			if (tokens.length % p)
				continue;
			if (tokens.every((token, i) => token == tokens[i % p]))
				return tokens.slice(0, p);
		}
		return tokens;
	};

	function* runAssignment(assignment) {
		const myLanded = assignment.landed;
		const needs = slots.filter(slot => {
			const key = slotKey(slot.layer, slot.t);
			if (key in heights && heights[key] == 0)
				return false;
			return !myLanded[key];
		});
		if (needs.length != open.length)
			return;
		const usedNeed = new Array(needs.length).fill(false);
		const assigned = {};
		let ops = 0;

		const buildResult = () => {
			const layers = Array.from({ length: 3 }, () => new Array(gridPeriod).fill('0'));
			const locals = [[], [], []];
			let passNo = 0;
			for (const slot of slots) {
				const key = slotKey(slot.layer, slot.t);
				const h = key in heights ? heights[key] : assigned[key];
				let token = String(h);
				if (h > 0) {
					let target = slot.layer;
					if (slot.layer == 0 && h % 2 == 1)
						target = key in heights ? assignment.passTargets[passNo++] : assigned[key + '_target'];
					else if (slot.layer > 0 && h % 2 == 1)
						target = 0;
					if (target != slot.layer)
						token = tokenString(h, target, slot.layer);
				}
				layers[slot.layer][slot.t] = token;
				locals[slot.layer].push(token);
			}
			// a feed needs both feedees engaged: fed by the feeder and passing back
			for (let m = 1; m <= 2; m++) {
				if (!locals[0].some(token => token.includes(LAYER_CHARS[m])))
					return null;
				if (!locals[m].some(token => token.includes('a')))
					return null;
			}
			const hands = [
				'Ar _ Al _',
				'_ Br _ Bl',
				'_ Cr _ Cl',
			];
			const realised = realiseFeed(layers.map(tokens => tokens.join('')), hands);
			if (!realised)
				return null;
			return {
				layers: realised.layers,
				hands: realised.hands,
				feeder: reduceTokens(locals[0]).join(' '),
				feedeeB: reduceTokens(locals[1]).join(' '),
				feedeeC: reduceTokens(locals[2]).join(' '),
			};
		};

		function* fillOpen(position) {
			ops += 1;
			if (ops % 1000 == 0)
				yield;

			if (position == open.length) {
				const result = buildResult();
				if (result)
					yield result;
				return;
			}
			const slot = open[position];
			// most natural throws first: selfs around a local 3, passes around 3.5
			const candidates = [];
			for (let n = 0; n < needs.length; n++) {
				if (usedNeed[n])
					continue;
				const need = needs[n];
				// feedees only self or pass to the feeder
				if (slot.layer > 0 && need.layer != slot.layer && need.layer != 0)
					continue;
				const pass = need.layer != slot.layer;
				const base = ((need.t - slot.t) % gridPeriod + gridPeriod) % gridPeriod;
				for (let h = base == 0 ? gridPeriod : base; h <= 9; h += gridPeriod)
					candidates.push({ n, h, score: Math.abs(h - (pass ? 7 : 6)) });
			}
			candidates.sort((a, b) => a.score - b.score);
			for (const candidate of candidates) {
				const need = needs[candidate.n];
				usedNeed[candidate.n] = true;
				assigned[slotKey(slot.layer, slot.t)] = candidate.h;
				if (slot.layer == 0 && candidate.h % 2 == 1)
					assigned[slotKey(slot.layer, slot.t) + '_target'] = need.layer;
				yield* fillOpen(position + 1);
				usedNeed[candidate.n] = false;
			}
			delete assigned[slotKey(slot.layer, slot.t)];
		}

		yield* fillOpen(0);
	}

	const runners = assignments.map(assignment => runAssignment(assignment));
	const seen = new Set();
	let alive = runners.length;
	while (alive > 0) {
		for (let i = 0; i < runners.length; i++) {
			if (!runners[i])
				continue;
			const next = runners[i].next();
			if (next.done) {
				runners[i] = null;
				alive--;
				continue;
			}
			if (next.value === undefined) {
				yield; // let the ui breathe, then continue with the next runner
				continue;
			}
			const key = next.value.feeder + '|' + next.value.feedeeB + '|' + next.value.feedeeC;
			if (!seen.has(key)) {
				seen.add(key);
				yield next.value;
			}
		}
	}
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

export {
	feedSplitSync,
	generateFeeds,
};
