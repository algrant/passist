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
 * shared-feedee four-handed feeds: both feedees juggle the same local
 * pattern, feedee c starting sigma beats after feedee b - so a feed is
 * described by just two sequences, the feeder's and the feedees'.
 * everybody at the same tempo, the feeder on the even beats, both
 * feedees on the odd beats, ghost hands Ar _ Al _ | _ Br _ Bl | _ Cr _ Cl
 *
 * params:
 *  feeder      the feeder's own throws (four-handed digits, odd = pass), or ''
 *  feedee      the feedees' shared throws, or ''
 *  lockFeeder  only yield feeds whose feeder reads exactly like this
 *  lockFeedee  only yield feeds whose feedee reads exactly like this
 *  feedersOnly one result per distinct feeder is enough (stage one of
 *              the wizard)
 *  feedeesOnly one result per distinct feedee is enough (stage one when
 *              starting from the feedees)
 *
 * yields { feeder, feedee, layers, hands } and undefined regularly
 */
function* generateSharedFeeds(params)
{
	const feederInput = String(params.feeder || '').replace(/[^0-9]/g, '');
	const feedeeInput = String(params.feedee || '').replace(/[^0-9]/g, '');
	const lockFeeder = params.lockFeeder || null;
	const lockFeedee = params.lockFeedee || null;
	const feedersOnly = !!params.feedersOnly;
	const feedeesOnly = !!params.feedeesOnly;
	if (!feederInput && !feedeeInput)
		return;
	if (feederInput.length > 12 || feedeeInput.length > 12)
		return;

	let gridPeriod = 4;
	if (feederInput)
		gridPeriod = lcm(gridPeriod, 2 * feederInput.length);
	if (feedeeInput)
		gridPeriod = lcm(gridPeriod, 2 * feedeeInput.length);
	if (gridPeriod > 48)
		return;

	const feederBeats = [];
	for (let t = 0; t < gridPeriod; t += 2)
		feederBeats.push(t);
	const feedeeBeats = [];
	for (let t = 1; t < gridPeriod; t += 2)
		feedeeBeats.push(t);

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

	const seenFeeders = new Set();
	const seenFeedees = new Set();
	const seenFeeds = new Set();

	// assemble a full grid from the feeder tokens and feedee b's tokens
	// (feedee c plays the same sigma beats later), check it juggles
	function* finish(feederTokens, bTokens, sigma) {
		const layers = Array.from({ length: 3 }, () => new Array(gridPeriod).fill('0'));
		const feederLocal = [];
		const feedeeLocal = [];
		for (const t of feederBeats) {
			layers[0][t] = feederTokens[t];
			feederLocal.push(feederTokens[t]);
		}
		for (const t of feedeeBeats) {
			layers[1][t] = bTokens[t];
			layers[2][t] = bTokens[((t - sigma) % gridPeriod + gridPeriod) % gridPeriod];
			feedeeLocal.push(bTokens[t]);
		}
		const feeder = reduceTokens(feederLocal).join(' ');
		const feedee = reduceTokens(feedeeLocal).join(' ');
		if (lockFeeder && feeder != lockFeeder)
			return;
		if (lockFeedee && feedee != lockFeedee)
			return;
		if (feedersOnly && seenFeeders.has(feeder))
			return;
		if (feedeesOnly && seenFeedees.has(feedee))
			return;
		const feedKey = feeder + '|' + feedee;
		if (seenFeeds.has(feedKey))
			return;
		// a feed engages both feedees, fed and passing back
		if (!feederLocal.some(token => token.includes('b')) || !feederLocal.some(token => token.includes('c')))
			return;
		if (!feedeeLocal.some(token => token.includes('a')))
			return;
		const hands = [
			'Ar _ Al _',
			'_ Br _ Bl',
			'_ Cr _ Cl',
		];
		const realised = realiseFeed(layers.map(tokens => tokens.join('')), hands);
		if (!realised)
			return;
		seenFeeders.add(feeder);
		seenFeedees.add(feedee);
		seenFeeds.add(feedKey);
		yield { feeder, feedee, layers: realised.layers, hands: realised.hands };
	}

	let ops = 0;
	function* breathe() {
		ops += 1;
		if (ops % 500 == 0)
			yield;
	}

	// natural throws first, all cycle wraps up to height 9
	const heightOptions = (from, to, pass) => {
		const base = ((to - from) % gridPeriod + gridPeriod) % gridPeriod;
		const options = [];
		for (let h = base == 0 ? gridPeriod : base; h <= 9; h += gridPeriod)
			options.push(h);
		options.sort((a, b) => Math.abs(a - (pass ? 7 : 6)) - Math.abs(b - (pass ? 7 : 6)));
		return options;
	};

	if (feederInput) {
		// the feeder is given: enumerate which feedee gets which pass, the
		// shift between the feedees, and (unless given) the feedees' pattern
		const feederHeights = {};
		const passBeats = [];
		const selfLandings = new Set();
		for (const t of feederBeats) {
			const h = +feederInput[(t / 2) % feederInput.length];
			feederHeights[t] = h;
			if (h == 0)
				continue;
			if (h % 2 == 1)
				passBeats.push(t);
			else
				selfLandings.add((t + h) % gridPeriod);
		}
		if (passBeats.length < 2)
			return; // cannot engage two feedees

		// feeder slots that need a feedee pass
		const unserved = feederBeats.filter(t => !selfLandings.has(t));

		const targets = new Array(passBeats.length).fill(1);
		const chooseTargets = function* (index) {
			yield* breathe();
			if (index < passBeats.length) {
				// the first pass always goes to b, feedees are interchangeable
				const choices = index == 0 ? [1] : [1, 2];
				for (const target of choices) {
					targets[index] = target;
					yield* chooseTargets(index + 1);
				}
				return;
			}
			if (!targets.includes(1) || !targets.includes(2))
				return;
			// landing beats per feedee must not collide
			const fedByTarget = [[], []];
			const collision = {};
			let clash = false;
			passBeats.forEach((t, i) => {
				const landing = (t + feederHeights[t]) % gridPeriod;
				const key = targets[i] + ':' + landing;
				if (collision[key])
					clash = true;
				collision[key] = true;
				fedByTarget[targets[i] - 1].push(landing);
			});
			if (clash)
				return;
			const bFed = fedByTarget[0].sort((x, y) => x - y);
			const cFed = fedByTarget[1].sort((x, y) => x - y);
			if (bFed.length != cFed.length)
				return; // shared pattern needs an even share

			// the shift between the feedees: c is fed like b, sigma later
			for (let sigma = 2; sigma < gridPeriod; sigma += 2) {
				const shifted = bFed.map(t => (t + sigma) % gridPeriod).sort((x, y) => x - y);
				if (!shifted.every((t, i) => t == cFed[i]))
					continue;
				yield* trySigma(sigma);
			}

			function* trySigma(sigma) {
				const feederTokens = {};
				passBeats.forEach((t, i) => {
					feederTokens[t] = tokenString(feederHeights[t], targets[i], 0);
				});
				for (const t of feederBeats) {
					if (!(t in feederTokens))
						feederTokens[t] = String(feederHeights[t]);
				}

				if (feedeeInput) {
					// everything fixed: just check it
					const bTokens = {};
					for (const t of feedeeBeats) {
						const h = +feedeeInput[((t - 1) / 2) % feedeeInput.length];
						bTokens[t] = h > 0 && h % 2 == 1 ? tokenString(h, 0, 1) : String(h);
					}
					yield* finish(feederTokens, bTokens, sigma);
					return;
				}

				// b's unserved beats and b's share of the feeder's needs:
				// chains of unserved feeder slots sigma apart alternate
				// between the feedees
				const inUnserved = new Set(unserved);
				const visited = new Set();
				const chains = [];
				let broken = false;
				for (const u of unserved) {
					if (visited.has(u))
						continue;
					// walk to the start of the chain
					let start = u;
					const guard = new Set();
					while (inUnserved.has(((start - sigma) % gridPeriod + gridPeriod) % gridPeriod)) {
						start = ((start - sigma) % gridPeriod + gridPeriod) % gridPeriod;
						if (guard.has(start))
							break; // full cycle
						guard.add(start);
					}
					const chain = [];
					let t = start;
					while (inUnserved.has(t) && !visited.has(t)) {
						visited.add(t);
						chain.push(t);
						t = (t + sigma) % gridPeriod;
					}
					const cyclic = t == start && chain.length > 1;
					if (chain.length % 2)
						broken = true;
					chains.push({ chain, cyclic });
				}
				if (broken)
					return;

				// cyclic chains offer two alternations, open chains start with b
				const cyclicChains = chains.filter(c => c.cyclic);
				const totalChoices = 1 << cyclicChains.length;
				for (let mask = 0; mask < totalChoices; mask++) {
					const uB = [];
					let cyclicIndex = 0;
					for (const { chain, cyclic } of chains) {
						const offset = cyclic ? ((mask >> cyclicIndex++) & 1) : 0;
						for (let i = offset; i < chain.length; i += 2)
							uB.push(chain[i]);
					}
					yield* solveFeedee(feederTokens, sigma, uB);
				}
			}

			function* solveFeedee(feederTokens, sigma, uB) {
				// feedee b: every beat throws; needs are b's beats not fed by
				// the feeder plus b's share of the feeder's needs
				const fed = new Set(bFed);
				const needs = [];
				for (const t of feedeeBeats) {
					if (!fed.has(t))
						needs.push({ t, pass: false });
				}
				for (const u of uB)
					needs.push({ t: u, pass: true });
				if (needs.length != feedeeBeats.length)
					return;

				const used = new Array(needs.length).fill(false);
				const bTokens = {};
				const fill = function* (position) {
					yield* breathe();
					if (position == feedeeBeats.length) {
						yield* finish(feederTokens, { ...bTokens }, sigma);
						return;
					}
					const t = feedeeBeats[position];
					const candidates = [];
					for (let n = 0; n < needs.length; n++) {
						if (used[n])
							continue;
						for (const h of heightOptions(t, needs[n].t, needs[n].pass))
							candidates.push({ n, h, score: Math.abs(h - (needs[n].pass ? 7 : 6)) });
					}
					candidates.sort((a, b) => a.score - b.score);
					for (const candidate of candidates) {
						used[candidate.n] = true;
						bTokens[t] = needs[candidate.n].pass
							? tokenString(candidate.h, 0, 1)
							: String(candidate.h);
						yield* fill(position + 1);
						used[candidate.n] = false;
					}
					delete bTokens[t];
				};
				yield* fill(0);
			}
		};
		yield* chooseTargets(0);
		return;
	}

	// the feedees are given, the feeder is generated: for every shift the
	// feeder's open beats are matched with everything still unserved
	for (let sigma = 2; sigma < gridPeriod; sigma += 2) {
		const bTokens = {};
		const landedFeedee = [new Set(), new Set()]; // per feedee layer
		let feederNeedsFromFeedees = [];
		for (const t of feedeeBeats) {
			const h = +feedeeInput[((t - 1) / 2) % feedeeInput.length];
			bTokens[t] = h > 0 && h % 2 == 1 ? tokenString(h, 0, 1) : String(h);
			if (h == 0)
				continue;
			if (h % 2 == 0) {
				landedFeedee[0].add((t + h) % gridPeriod);
				landedFeedee[1].add((t + h + sigma) % gridPeriod);
			} else {
				feederNeedsFromFeedees.push((t + h) % gridPeriod, (t + h + sigma) % gridPeriod);
			}
		}
		// feeder slots each get exactly one landing (feedee passes cover some)
		const feederLanded = new Set(feederNeedsFromFeedees);
		if (feederLanded.size != feederNeedsFromFeedees.length)
			continue; // the feedees' passes collide in the feeder's hands

		const needs = [];
		for (const t of feederBeats) {
			if (!feederLanded.has(t))
				needs.push({ layer: 0, t });
		}
		// feedee slots not covered by their own selfs need a feeder pass
		for (const t of feedeeBeats) {
			if (!landedFeedee[0].has(t))
				needs.push({ layer: 1, t });
			if (!landedFeedee[1].has(t))
				needs.push({ layer: 2, t });
		}
		if (needs.length != feederBeats.length)
			continue;

		const used = new Array(needs.length).fill(false);
		const feederTokens = {};
		const fill = function* (position) {
			yield* breathe();
			if (position == feederBeats.length) {
				yield* finish({ ...feederTokens }, bTokens, sigma);
				return;
			}
			const t = feederBeats[position];
			const candidates = [];
			for (let n = 0; n < needs.length; n++) {
				if (used[n])
					continue;
				const pass = needs[n].layer > 0;
				for (const h of heightOptions(t, needs[n].t, pass))
					candidates.push({ n, h, score: Math.abs(h - (pass ? 7 : 6)) });
			}
			candidates.sort((a, b) => a.score - b.score);
			for (const candidate of candidates) {
				const need = needs[candidate.n];
				used[candidate.n] = true;
				feederTokens[t] = need.layer > 0
					? tokenString(candidate.h, need.layer, 0)
					: String(candidate.h);
				yield* fill(position + 1);
				used[candidate.n] = false;
			}
			delete feederTokens[t];
		};
		yield* fill(0);
	}
}

function tokenString(height, target, ownLayer)
{
	return height + (target == ownLayer ? '' : LAYER_CHARS[target]);
}

/*
 * detect a feed in a jif: one juggler (the feeder) takes part in every
 * pass, everybody passes - returns { feeder, feedees } (juggler indices)
 * or null
 */
function feedStructure(jif)
{
	const nJugglers = jif && Array.isArray(jif.jugglers) ? jif.jugglers.length : 0;
	if (nJugglers < 3 || !Array.isArray(jif.throws) || !Array.isArray(jif.limbs))
		return null;
	let candidates = null;
	const passing = new Set();
	for (const t of jif.throws) {
		const from = jif.limbs[t.from];
		const to = jif.limbs[t.to];
		if (!from || !to || from.juggler == to.juggler)
			continue;
		passing.add(from.juggler);
		passing.add(to.juggler);
		const pair = new Set([from.juggler, to.juggler]);
		candidates = candidates === null ? pair : new Set([...candidates].filter(j => pair.has(j)));
	}
	if (!candidates || passing.size != nJugglers || candidates.size != 1)
		return null;
	const feeder = [...candidates][0];
	const feedees = [...Array(nJugglers).keys()].filter(j => j != feeder);
	return { feeder, feedees };
}

/*
 * arrange feed jugglers: feedees shoulder to shoulder in a line, all
 * facing the feeder across from them; returns true if arranged
 */
function arrangeFeedJugglers(jif)
{
	const structure = feedStructure(jif);
	if (!structure)
		return false;
	const { feeder, feedees } = structure;
	const spacing = 1.8;
	const distance = 1.6;
	jif.jugglers[feeder].position = [0, 0, -distance];
	jif.jugglers[feeder].lookAt = [0, 0, distance];
	feedees.forEach((j, i) => {
		const x = Math.round((i - (feedees.length - 1) / 2) * spacing * 1000) / 1000;
		jif.jugglers[j].position = [x, 0, distance];
		jif.jugglers[j].lookAt = [0, 0, -distance];
	});
	return true;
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
	generateSharedFeeds,
	feedStructure,
	arrangeFeedJugglers,
};
