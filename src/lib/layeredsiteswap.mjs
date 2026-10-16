'use strict';

/*
 * layered (synchronous) siteswap
 *
 * a pattern consists of several layers thrown simultaneously on a common
 * beat grid, one layer beat every two time units
 *
 * heights are local to their layer's hand rotation: a height h thrown by a
 * layer with R hands stays in the air for h * R time units (h of the layer's
 * own "hand cycles")
 *  - single-hand layers read like classic sync notation: (4,2x) is
 *    layers '42x' / '2x4', only even heights, a sync 4 flies like an async 4
 *  - a layer holding one juggler's both hands ('Ar Al') reads like that
 *    juggler's own async siteswap: odd heights change hands, and
 *    '3p3.3p3' is two jugglers running 3s with a pass every other throw
 *
 * crossing:
 *  'x' / 'p'  throw lands in the other layer (two-layer patterns; p is
 *             customary when the layers belong to different jugglers)
 *  'a'-'i'    throw lands in the named layer (three or more layers)
 */

const LAYER_CHARS = 'abcdefghi';

function gcd2(a, b)
{
	return b ? gcd2(b, a % b) : a;
}

function lcm2(a, b)
{
	return a / gcd2(a, b) * b;
}

function lcmArray(array)
{
	return array.reduce(lcm2, 1);
}

function jugglerName(i)
{
	return String.fromCharCode(65 + i);
}

function allPermutations(items)
{
	if (items.length <= 1)
		return [items];
	const result = [];
	for (let i = 0; i < items.length; i++) {
		const rest = items.slice(0, i).concat(items.slice(i + 1));
		for (const perm of allPermutations(rest))
			result.push([items[i], ...perm]);
	}
	return result;
}

/**
 * default hand assignment: deal [Ar, Al, Br, Bl, ...] to the layers in
 * contiguous chunks, so each juggler's hands stay together when possible
 * two layers, one juggler:   [Ar] / [Al]        (solo sync)
 * two layers, two jugglers:  [Ar Al] / [Br Bl]  (one juggler per layer)
 * four layers, two jugglers: [Ar] / [Al] / [Br] / [Bl]  (sync passing)
 * returns per layer an array of limb descriptors { juggler, type }
 */
function defaultLayerHands(nLayers, nJugglers)
{
	const pool = [];
	for (let i = 0; i < 2 * nJugglers; i++) {
		pool.push({
			juggler: Math.floor(i / 2),
			type: (i % 2 ? 'left' : 'right') + ' hand',
		});
	}
	const layers = [];
	const base = Math.floor(pool.length / nLayers);
	let extra = pool.length % nLayers;
	let pos = 0;
	for (let k = 0; k < nLayers; k++) {
		const size = base + (extra-- > 0 ? 1 : 0);
		layers.push(pool.slice(pos, pos + size));
		pos += size;
	}
	return layers;
}

function layerHandsString(descs)
{
	return descs.map(desc => jugglerName(desc.juggler) + desc.type[0]).join(' ');
}

/**
 * parse per-layer hands inputs (e.g. ['Ar Al', 'Br Bl']), empty inputs get defaults
 *
 * a '_' is a ghost slot: the layer has no thrower on that beat (used for
 * patterns where a juggler's hands cycle slower than the beat grid, e.g.
 * four-handed siteswap feeds)
 *
 * returns:
 *  limbs:      global limb list for jif
 *  layerLimbs: per layer the hand rotation as indices into limbs
 *              (null entries are ghost slots)
 *  units:      per layer the height unit (hands per juggler in the rotation)
 *  valid:      false on malformed input, unknown jugglers, duplicates within
 *              a layer, a rotation not evenly shared between its jugglers,
 *              or the same hand throwing in two layers at the same beat
 */
function parseLayerHands(handsInputs, nLayers, nJugglers)
{
	const defaults = defaultLayerHands(nLayers, nJugglers);
	let valid = true;

	const layerDescs = [];
	for (let k = 0; k < nLayers; k++) {
		const input = (handsInputs && handsInputs[k] ? String(handsInputs[k]) : '').replace(/[^a-z_]/gi, '').toUpperCase();
		let descs = defaults[k];
		if (!input) {
			if (!descs.length)
				valid = false; // more layers than hands
		} else {
			const tokens = input.match(/[A-Z][RL]|_/g) || [];
			if (tokens.join('') != input) {
				valid = false;
			} else {
				descs = [];
				for (const def of tokens) {
					if (def == '_') {
						descs.push(null); // ghost slot
						continue;
					}
					const juggler = def.charCodeAt(0) - 65;
					if (juggler >= nJugglers)
						valid = false;
					// the same hand may appear several times: irregular
					// schedules (ghost slots) revisit hands within a rotation
					descs.push({
						juggler,
						type: { R: 'right', L: 'left' }[def[1]] + ' hand',
					});
				}
				if (!descs.some(desc => desc))
					valid = false; // ghosts only
			}
		}
		layerDescs.push(descs);
	}

	const limbs = [];
	const limbIndex = {};
	const layerLimbs = layerDescs.map(descs => descs.map(desc => {
		if (!desc)
			return null;
		const key = desc.juggler + '|' + desc.type;
		if (!(key in limbIndex)) {
			limbIndex[key] = limbs.length;
			limbs.push({ juggler: desc.juggler, type: desc.type });
		}
		return limbIndex[key];
	}));

	// heights are read per juggler: every juggler must contribute the same
	// number of distinct hands to the rotation. ghost slots mean the layer
	// interleaves with others on a shared grid, where heights always count
	// grid beats (the four handed reading) - no matter whose hands throw
	const units = layerDescs.map(descs => {
		const real = descs.filter(desc => desc);
		if (!real.length)
			return 1;
		if (real.length < descs.length)
			return 2; // ghosts: shared grid
		const distinctHands = new Set(real.map(desc => desc.juggler + '|' + desc.type)).size;
		const unit = distinctHands / new Set(real.map(desc => desc.juggler)).size;
		if (!Number.isInteger(unit))
			valid = false;
		return Number.isInteger(unit) ? unit : 1;
	});

	// the same hand must not throw in two layers at the same beat
	if (valid && nLayers > 1) {
		const cycle = lcmArray(layerLimbs.map(rotation => rotation.length || 1));
		for (let i = 0; i < cycle && valid; i++) {
			const used = {};
			for (const rotation of layerLimbs) {
				if (!rotation.length)
					continue;
				const limb = rotation[i % rotation.length];
				if (limb === null)
					continue;
				if (used[limb])
					valid = false;
				used[limb] = true;
			}
		}
	}

	return { limbs, layerLimbs, layerDescs, units, valid };
}

/**
 * ghost slots must not throw: true if any null rotation entry of
 * layerLimbs coincides with a nonzero token
 */
function ghostThrowConflicts(layered, layerLimbs)
{
	if (!layerLimbs)
		return false;
	for (let k = 0; k < layered.nLayers; k++) {
		const rotation = layerLimbs[k];
		if (!rotation || !rotation.length)
			continue;
		for (let i = 0; i < layered.period; i++) {
			if (rotation[i % rotation.length] === null && layered.token(k, i).height > 0)
				return true;
		}
	}
	return false;
}

/**
 * fill in the cross layer targets that the ghost structure makes
 * unambiguous: a plain height landing on a ghost slot of its own layer
 * goes to the single layer with a real hand on that beat - no need to
 * call the landing shot when only one hand can catch. targets stay
 * required where several layers could catch (a feeder's passes).
 */
function resolveGhostTargets(layered, layerLimbs)
{
	if (!layerLimbs || !layerLimbs.some(rotation => rotation && rotation.includes(null)))
		return layered;
	const period = layered.period;
	const realAt = (k, beat) => {
		const rotation = layerLimbs[k];
		return !rotation || !rotation.length || rotation[beat % rotation.length] !== null;
	};
	let changed = false;
	const layerStrings = layered.layerStrings.map((_, k) => {
		const tokens = layered.layers[k];
		return tokens.map((token, i) => {
			let target = token.target;
			const duration = token.height * layered.units[k];
			if (token.height > 0 && target === null && duration % 2 == 0) {
				const landing = (i + duration / 2) % period;
				if (!realAt(k, landing)) {
					const candidates = [];
					for (let m = 0; m < layered.nLayers; m++) {
						if (m != k && realAt(m, landing))
							candidates.push(m);
					}
					if (candidates.length == 1) {
						target = candidates[0];
						changed = true;
					}
				}
			}
			return LayeredSiteswap.tokenToString({ ...token, target }, k, layered.nLayers);
		}).join('');
	});
	return changed ? new LayeredSiteswap(layerStrings, layered.units) : layered;
}

/**
 * ghost beat zeros read as dots: '7b07c0' with hands 'Ar _ Al _'
 * shows as '7b.7c.' - display sugar only, urls and parsing use 0s
 */
function dottedLayerString(layerString, handsInput)
{
	if (!handsInput || !handsInput.includes('_'))
		return layerString;
	const ghosts = String(handsInput).trim().split(/\s+/).map(entry => entry == '_');
	if (!ghosts.length)
		return layerString;
	const tokens = String(layerString).match(/\d[a-z]*/gi) || [];
	return tokens.map((token, i) => token == '0' && ghosts[i % ghosts.length] ? '.' : token).join('');
}

/**
 * pretty string with ghost beat zeros as dots (needs the parsed
 * layerLimbs to know where the ghosts are)
 */
function ghostDottedString(layered, layerLimbs, separator = ' | ')
{
	return layered.layerStrings.map((_, k) => {
		const rotation = layerLimbs && layerLimbs[k] || [];
		const parts = [];
		for (let i = 0; i < layered.layers[k].length; i++) {
			const token = layered.token(k, i);
			parts.push(token.height == 0 && rotation.length && rotation[i % rotation.length] === null
				? '.'
				: LayeredSiteswap.tokenToString(token, k, layered.nLayers));
		}
		return parts.join('');
	}).join(separator);
}

/**
 * standard solo sync notation '(6x,4)(4,6x)' or '(6x,4)*' as two
 * classic sync layers ['6x4', '46x'] - returns null if it does not
 * parse ('*' repeats with the hands exchanged)
 */
function syncNotationToLayers(input)
{
	const s = String(input || '').replace(/\s+/g, '').toLowerCase();
	const m = s.match(/^((?:\(\dx?,\dx?\))+)(\*?)$/);
	if (!m)
		return null;
	const pairs = [...m[1].matchAll(/\((\dx?),(\dx?)\)/g)].map(p => [p[1], p[2]]);
	if (m[2] == '*')
		pairs.push(...pairs.map(([a, b]) => [b, a]));
	return [pairs.map(p => p[0]).join(''), pairs.map(p => p[1]).join('')];
}

/**
 * two classic sync layers as standard notation '(6x,4)*' - the most
 * common way solo sync patterns are written; null when the pattern
 * is not a plain solo sync siteswap (two layers, unit 1, even heights)
 */
function layersToSyncNotation(layered)
{
	if (layered.nLayers != 2 || !layered.units.every(unit => unit == 1))
		return null;
	const period = layered.period;
	const pairs = [];
	for (let i = 0; i < period; i++) {
		const parts = [0, 1].map(k => {
			const token = layered.token(k, i);
			const target = token.target === null ? k : token.target;
			if (token.height % 2 || token.height > 9)
				return null;
			return token.height + (target == k ? '' : 'x');
		});
		if (parts.includes(null))
			return null;
		pairs.push(parts);
	}
	// '*': the second half repeats the first with the hands exchanged
	let star = '';
	if (period % 2 == 0) {
		const half = period / 2;
		if (pairs.slice(0, half).every(([a, b], i) =>
				pairs[half + i][0] == b && pairs[half + i][1] == a)) {
			pairs.length = half;
			star = '*';
		}
	}
	return pairs.map(([a, b]) => '(' + a + ',' + b + ')').join('') + star;
}

export default class LayeredSiteswap {

/**
 * input:     array of layer strings (or one dot-joined string)
 * units:     height unit per layer: the hands each juggler contributes to
 *            the layer's rotation (1 = classic sync, 2 = a juggler's own
 *            async siteswap or the n-handed reading of interleaved jugglers;
 *            defaults to 1 per layer)
 */
constructor(input, units)
{
	this.layerStrings = (Array.isArray(input) ? input : String(input).split('.')).map(s => String(s));
	this.nLayers = this.layerStrings.length;
	this.units = this.layerStrings.map((_, k) => Math.max(1, (units && units[k]) || 1));
	this.parseError = false;

	this.layers = this.layerStrings.map((str, k) => {
		const tokens = [];
		str = str.replace(/[^0-9a-z]/gi, '').toLowerCase();
		for (const match of str.matchAll(/([0-9])([a-z]?)|(.)/g)) {
			if (match[3] !== undefined) { // letter without preceding height digit
				this.parseError = true;
				continue;
			}
			const height = +match[1];
			const marker = match[2];
			let target = null; // null: lands in its own layer
			if (marker == 'x' || marker == 'p') {
				if (this.nLayers == 2)
					target = 1 - k;
				else
					this.parseError = true;
			} else if (marker) {
				target = LAYER_CHARS.indexOf(marker);
				if (target < 0 || target >= this.nLayers)
					this.parseError = true;
				else if (target == k)
					target = null;
			}
			tokens.push({ height, target, marker: target === null ? '' : marker });
		}
		return tokens;
	});

	const periods = this.layers.map(tokens => tokens.length);
	this.period = periods.every(p => p > 0) ? lcmArray(periods) : 0;

	let sum = 0;
	if (this.period > 0) {
		this.layers.forEach((tokens, k) => {
			sum += tokens.reduce((a, t) => a + t.height, 0) * this.units[k] * this.period / tokens.length;
		});
	}
	this.nProps = this.period > 0 ? sum / (2 * this.period) : 0;
}

token(layer, beat)
{
	const tokens = this.layers[layer];
	return tokens[beat % tokens.length];
}

/**
 * flight time in time units: local height times the layer's height unit
 * (the hands each juggler contributes to the rotation)
 */
duration(layer, beat)
{
	return this.token(layer, beat).height * this.units[layer];
}

targetLayer(layer, beat)
{
	const target = this.token(layer, beat).target;
	return target === null ? layer : target;
}

/**
 * a 2 staying in its own layer: the hand keeps the prop for the beat
 */
isHold(layer, beat)
{
	return this.duration(layer, beat) == 2 && this.targetLayer(layer, beat) == layer;
}

/**
 * held sync: classic sync (one hand per layer) with the holds written
 * out - three count as <(4x,2)(2,4x)(4p,2)|...>, say. Such a pattern is
 * an async siteswap in disguise at a layer beat per solo beat: a club
 * thrown as a 4 lands two beats later and rests through the hold, so it
 * is a 3 (async height = (duration + hold) / 2), a 6 is a 4, and a hand
 * across 2 is a 1. The jif then plays at that tempo with the holds as
 * the dwell, a 4 flying and flipping like a 3.
 *
 * criteria: single-hand layers without ghosts, at least one hold (the
 * box has none and plays at sync tempo), and per juggler and beat at
 * most one throw of 4 or more (a fountain has two)
 */
heldSync(limbs, layerLimbs)
{
	if (!this.isValid() || !limbs || !layerLimbs || layerLimbs.length != this.nLayers)
		return false;
	if (!layerLimbs.every(rotation => rotation && rotation.length == 1 && rotation[0] !== null))
		return false;
	if (!this.units.every(unit => unit == 1))
		return false;

	let holds = 0;
	for (let i = 0; i < this.period; i++) {
		const busy = new Set(); // jugglers with a real throw this beat
		for (let k = 0; k < this.nLayers; k++) {
			const duration = this.duration(k, i);
			if (!duration)
				continue;
			if (this.isHold(k, i)) {
				holds++;
				continue;
			}
			if (duration < 4)
				continue; // hand across
			const juggler = limbs[layerLimbs[k][0]].juggler;
			if (busy.has(juggler))
				return false;
			busy.add(juggler);
		}
	}
	return holds > 0;
}

static tokenToString(token, layer, nLayers)
{
	let marker = '';
	if (token.target !== null && token.target != layer)
		marker = nLayers == 2 ? (token.marker == 'p' ? 'p' : 'x') : LAYER_CHARS[token.target];
	return token.height + marker;
}

isValid()
{
	if (this.parseError || this.period <= 0 || this.nLayers < 1)
		return false;
	if (!Number.isInteger(this.nProps))
		return false;

	const period = this.period;
	const landing = this.layers.map(() => new Array(period).fill(0));
	for (let k = 0; k < this.nLayers; k++) {
		for (let i = 0; i < period; i++) {
			const duration = this.duration(k, i);
			if (duration % 2)
				return false; // would land between beats
			if (duration > 0)
				landing[this.targetLayer(k, i)][(i + duration / 2) % period]++;
		}
	}
	for (let k = 0; k < this.nLayers; k++) {
		for (let i = 0; i < period; i++) {
			if (landing[k][i] != (this.token(k, i).height > 0 ? 1 : 0))
				return false;
		}
	}
	return true;
}

toString(separator = '.')
{
	return this.layers.map(
		(tokens, k) => tokens.map(t => LayeredSiteswap.tokenToString(t, k, this.nLayers)).join('')
	).join(separator);
}

prettyString()
{
	return this.toString(' | ');
}

shift(times)
{
	if (typeof times === "undefined")
		times = 1;
	const layerStrings = this.layers.map((tokens, k) => {
		const len = tokens.length;
		const s = ((times % len) + len) % len;
		return tokens.slice(s).concat(tokens.slice(0, s))
			.map(t => LayeredSiteswap.tokenToString(t, k, this.nLayers)).join('');
	});
	return new LayeredSiteswap(layerStrings, this.units);
}

allShifts()
{
	const shifts = [];
	for (let i = 0; i < this.period; i++)
		shifts.push(this.shift(i));
	return shifts;
}

/**
 * build a new instance with some tokens replaced
 * changes: array of { layer, beat, token }
 */
withTokens(changes)
{
	const layers = this.layers.map(tokens => tokens.map(t => ({ ...t })));
	for (const change of changes)
		layers[change.layer][change.beat % layers[change.layer].length] = change.token;
	return new LayeredSiteswap(
		layers.map((tokens, k) => tokens.map(t => LayeredSiteswap.tokenToString(t, k, this.nLayers)).join('')),
		this.units
	);
}

/*
 * the prechacthis operation: one throw plus/minus a full period lands on
 * the same site one cycle later/earlier, adding/removing one prop
 * returns a new LayeredSiteswap or null
 */
prechacThis(layer, beat, direction)
{
	const token = this.token(layer, beat);
	const periodUnits = 2 * this.period / this.units[layer];
	if (!Number.isInteger(periodUnits))
		return null;
	const height = token.height + (direction < 0 ? -periodUnits : periodUnits);
	if (height < 0 || height > 9)
		return null;
	return this.withTokens([{ layer, beat, token: { ...token, height } }]);
}

/*
 * token changes for exchanging the landing sites of two throws,
 * or null if the exchange is arithmetically impossible
 */
swapChanges(layer1, beat1, layer2, beat2)
{
	if (layer1 == layer2 && (beat1 % this.layers[layer1].length) == (beat2 % this.layers[layer2].length))
		return null;
	const token1 = this.token(layer1, beat1);
	const token2 = this.token(layer2, beat2);
	const diff = 2 * (beat2 - beat1); // in time units
	const duration1 = this.duration(layer2, beat2) + diff;
	const duration2 = this.duration(layer1, beat1) - diff;
	const height1 = duration1 / this.units[layer1];
	const height2 = duration2 / this.units[layer2];
	if (height1 < 0 || height2 < 0 || height1 > 9 || height2 > 9)
		return null;
	if (!Number.isInteger(height1) || !Number.isInteger(height2))
		return null;

	const target = (token, ownLayer) => token.target === null ? ownLayer : token.target;
	const marker = (targetLayer, ownLayer, oldToken) =>
		targetLayer == ownLayer ? '' : (this.nLayers == 2 ? (oldToken.marker || 'x') : LAYER_CHARS[targetLayer]);

	const target1 = target(token2, layer2);
	const target2 = target(token1, layer1);
	return [
		{ layer: layer1, beat: beat1, token: {
			height: height1,
			target: target1 == layer1 ? null : target1,
			marker: marker(target1, layer1, token2),
		} },
		{ layer: layer2, beat: beat2, token: {
			height: height2,
			target: target2 == layer2 ? null : target2,
			marker: marker(target2, layer2, token1),
		} },
	];
}

/*
 * exchange the landing sites of two throws (keeps the pattern valid and
 * the number of props); returns a new LayeredSiteswap or null
 */
swapThrows(layer1, beat1, layer2, beat2)
{
	const changes = this.swapChanges(layer1, beat1, layer2, beat2);
	if (!changes)
		return null;
	const swapped = this.withTokens(changes);
	return swapped.isValid() ? swapped : null;
}

/**
 * uniform cyclic symmetry ("prechac land"): every layer plays the
 * previous layer's sequence `shift` beats later, passing one layer
 * further; returns all shifts that fit (empty if not symmetric)
 */
symmetricShifts()
{
	if (this.nLayers < 2 || this.parseError || this.period <= 0)
		return [];
	if (!this.units.every(unit => unit == this.units[0]))
		return [];
	const relativeTarget = (k, i) => {
		const token = this.token(k, i);
		return ((token.target === null ? k : token.target) - k + this.nLayers) % this.nLayers;
	};
	const shifts = [];
	for (let s = 0; s < this.period; s++) {
		let ok = true;
		for (let k = 0; ok && k < this.nLayers; k++) {
			const k1 = (k + 1) % this.nLayers;
			for (let i = 0; ok && i < this.period; i++) {
				if (this.token(k, i).height != this.token(k1, (i + s) % this.period).height
					|| relativeTarget(k, i) != relativeTarget(k1, (i + s) % this.period))
					ok = false;
			}
		}
		if (ok)
			shifts.push(s);
	}
	return shifts;
}

/**
 * the shift the symmetric modifiers work with, preferring the prechac
 * spacing period/nLayers; null if the pattern is not symmetric
 */
prechacShift()
{
	const shifts = this.symmetricShifts();
	if (!shifts.length)
		return null;
	const prechator = this.period / this.nLayers;
	if (Number.isInteger(prechator) && shifts.includes(prechator))
		return prechator;
	const usable = shifts.filter(s => s > 0 && (s * this.nLayers) % this.period == 0);
	return usable.length ? usable[0] : shifts[0];
}

/*
 * prechac transform in symmetric mode: the same local throw of every
 * juggler (shift beats apart) gets height +- shift and passes one layer
 * further/back, adding/removing nLayers*shift/period props
 * returns a new LayeredSiteswap or null
 */
prechacTransform(beat, direction, shift)
{
	const changes = [];
	for (let k = 0; k < this.nLayers; k++) {
		const kBeat = (beat + k * shift) % this.period;
		const token = this.token(k, kBeat);
		const height = token.height + (direction < 0 ? -shift : shift);
		if (height < 0 || height > 9)
			return null;
		const relative = ((token.target === null ? k : token.target) - k + this.nLayers) % this.nLayers;
		const newRelative = (relative + (direction < 0 ? -1 : 1) + this.nLayers) % this.nLayers;
		const target = (k + newRelative) % this.nLayers;
		changes.push({ layer: k, beat: kBeat, token: {
			height,
			target: target == k ? null : target,
			marker: target == k ? '' : (this.nLayers == 2 ? (token.marker || 'p') : LAYER_CHARS[target]),
		} });
	}
	const transformed = this.withTokens(changes);
	return transformed.isValid() ? transformed : null;
}

/*
 * symmetric landing site exchange: the swap of two local throws,
 * applied to every layer; returns a new LayeredSiteswap or null
 */
prechacSwap(beat1, beat2, shift)
{
	const changes = [];
	for (let k = 0; k < this.nLayers; k++) {
		// beats stay unwrapped so the landing site distance is the same
		// in every layer (token lookups wrap on their own)
		const layerChanges = this.swapChanges(k, beat1 + k * shift, k, beat2 + k * shift);
		if (!layerChanges)
			return null;
		changes.push(...layerChanges);
	}
	const swapped = this.withTokens(changes);
	return swapped.isValid() ? swapped : null;
}

/**
 * prop orbits: cycles a prop travels through the (layer, beat) grid,
 * returned as each orbit's cycle length in layer beats
 */
orbitPeriods()
{
	const period = this.period;
	const visited = this.layers.map(() => new Array(period).fill(false));
	const result = [];
	for (let k = 0; k < this.nLayers; k++) {
		for (let i = 0; i < period; i++) {
			if (visited[k][i] || !this.token(k, i).height)
				continue;
			let sum = 0;
			let ck = k, ci = i;
			while (!visited[ck][ci]) {
				visited[ck][ci] = true;
				const duration = this.duration(ck, ci);
				sum += duration;
				[ck, ci] = [this.targetLayer(ck, ci), (ci + duration / 2) % period];
			}
			result.push(sum / 2);
		}
	}
	return result;
}

/**
 * canonic representative: maximum string over all beat shifts and
 * reorderings of layers with equal hand counts
 */
canonicString()
{
	const identity = [...Array(this.nLayers).keys()];
	const perms = (this.nLayers <= 4 ? allPermutations(identity) : [identity])
		.filter(perm => perm.every((p, i) => this.units[p] == this.units[i]));
	let best = null;
	for (const perm of perms) {
		const inverse = [];
		perm.forEach((p, i) => inverse[p] = i);
		const layerStrings = perm.map(p => this.layers[p].map(t => LayeredSiteswap.tokenToString(
			{ height: t.height, target: t.target === null ? null : inverse[t.target], marker: t.marker },
			inverse[p], this.nLayers
		)).join(''));
		for (const shifted of new LayeredSiteswap(layerStrings, this.units).allShifts()) {
			const str = shifted.toString();
			if (best === null || str > best)
				best = str;
		}
	}
	return best;
}

toJif(options)
{
	const limbs = options.limbs;
	const layerLimbs = options.layerLimbs;

	const jif = {
		jif: '0.01',
		meta: {
			name: options.name ? options.name : 'sync siteswap ' + this.prettyString(),
			generator: options.generator,
		},
		highLevelDescription: {
			type: 'layeredSiteswap',
			description: this.toString(),
		},
		jugglers: options.jugglers,
		limbs:    limbs,
		props:    options.props,

		// hands throw at solo tempo when heights are read per juggler
		timeStretchFactor: layerLimbs && layerLimbs.length && layerLimbs.every(rotation => rotation && rotation.length)
			? layerLimbs.map(rotation => rotation.length).reduce(gcd2)
			: this.units.reduce(gcd2),
	};

	// held sync plays a layer beat per solo beat (see heldSync)
	const held = this.heldSync(limbs, layerLimbs);
	if (held)
		jif.timeStretchFactor = 2;

	const expectedUnit = rotation => {
		// ghost slots put the layer on the shared grid: heights count grid beats
		if (rotation.includes(null))
			return 2;
		const real = rotation.filter(limbId => limbId !== null);
		// distinct hands: irregular schedules revisit hands within a rotation
		return new Set(real).size / new Set(real.map(limbId => limbs[limbId].juggler)).size;
	};
	if (!this.isValid() || !layerLimbs || layerLimbs.length != this.nLayers
		|| layerLimbs.some((rotation, k) => !rotation || !rotation.length || expectedUnit(rotation) != this.units[k])
		|| ghostThrowConflicts(this, layerLimbs))
		return jif;

	// enough beats for all hand rotations to come around and all prop
	// orbits to close (the animation replays the throws of one repetition
	// without applying prop permutations)
	const steps = lcmArray([this.period, ...layerLimbs.map(rotation => rotation.length), ...this.orbitPeriods()]);
	jif.repetition = {
		period: 2 * steps,
	};
	jif.throws = [];

	for (let i = 0; i < steps; i++) {
		for (let k = 0; k < this.nLayers; k++) {
			const token = this.token(k, i);
			const duration = this.duration(k, i);
			if (!duration)
				continue;
			const targetLayer = this.targetLayer(k, i);
			const targetRotation = layerLimbs[targetLayer];
			const from = layerLimbs[k][i % layerLimbs[k].length];
			const to = targetRotation[(i + duration / 2) % targetRotation.length];
			if (from === null || to === null)
				continue; // ghost slots never throw or catch
			const t = {
				time: 2 * i,
				duration,
				from,
				to,
				label: LayeredSiteswap.tokenToString(token, k, this.nLayers),
				layer: k,
				targetLayer,
			};
			if (held) {
				// the animation reads the async equivalent height
				// (flight plus the hold after the catch, in layer beats)
				const landsOnHold = this.isHold(targetLayer, i + duration / 2);
				if (this.isHold(k, i)) {
					t.hold = true; // the hand keeps the prop: no flight
				} else if (duration == 2) {
					t.soloHeight = 1; // hand across: a quick half beat zip
					t.spins = 0;
					t.dwell = 1;
				} else {
					// a 4 is a single, a 6 a double; the hold after the
					// catch is the dwell - a club the catching hand throws
					// straight on comes down half a beat early instead
					// (zero dwell would put the catch on the hand's own
					// throw, a quarter beat looked snatchy)
					t.soloHeight = duration / 2 + 1;
					t.spins = duration / 2 - 1;
					t.dwell = landsOnHold ? 0 : 1;
				}
			} else if (
				options.flipTwos
				&& (limbs[t.from].juggler == limbs[t.to].juggler) // throw is a self
				&& token.height == 2
			) {
				t.spins = 1;
			}
			jif.throws.push(t);
		}
	}

	return jif;
}

/**
 * initial prop distribution and per-juggler local throws for the local table
 * limbs/layerLimbs as produced by parseLayerHands
 */
startConfigurations(limbs, layerLimbs)
{
	const nJugglers = Math.max(...limbs.map(limb => limb.juggler + 1));
	const startLimbs = new Array(limbs.length).fill(0);

	if (this.isValid()) {
		const hasProp = this.layers.map(() => []);
		let missing = this.nProps;
		for (let i = 0; missing > 0 && i < 10000; i++) {
			for (let k = 0; k < this.nLayers; k++) {
				const duration = this.duration(k, i);
				if (!duration)
					continue;
				const limb = layerLimbs[k][i % layerLimbs[k].length];
				if (limb === null)
					continue; // ghost slot with a throw: caught by handsValid
				if (!hasProp[k][i]) {
					startLimbs[limb]++;
					missing--;
				}
				hasProp[this.targetLayer(k, i)][i + duration / 2] = true;
			}
		}
	}

	// how many grid beats make one notational local beat: interleaved
	// jugglers and ghost slots refine the grid, and every juggler reads
	// heights on the coarse grid (a four-handed 7 is a local 3.5)
	const refinement = layerLimbs
		.map((rotation, k) => rotation.length && Number.isInteger(rotation.length / this.units[k])
			? rotation.length / this.units[k] : 1)
		.reduce(gcd2);

	const result = [];
	for (let j = 0; j < nJugglers; j++) {
		const local = [];
		for (let i = 0; i < this.period; i++) {
			const beatThrows = [];
			for (let k = 0; k < this.nLayers; k++) {
				const rotation = layerLimbs[k];
				const fromLimbId = rotation[i % rotation.length];
				if (fromLimbId === null)
					continue; // ghost slot
				const fromLimb = limbs[fromLimbId];
				if (fromLimb.juggler != j)
					continue;
				const token = this.token(k, i);
				const duration = this.duration(k, i);
				let desc = '';
				if (duration > 0) {
					const targetRotation = layerLimbs[this.targetLayer(k, i)];
					const toLimbId = targetRotation[(i + duration / 2) % targetRotation.length];
					const toLimb = toLimbId === null ? fromLimb : limbs[toLimbId];
					if (fromLimb.juggler != toLimb.juggler) {
						if (nJugglers > 2)
							desc += jugglerName(toLimb.juggler);
						desc += fromLimb.type == toLimb.type ? 'X' : '||';
						desc = '<sub>' + desc + '</sub>';
					}
				}
				const localHeight = token.height / refinement;
				beatThrows.push({
					height: token.height,
					siteswap: refinement > 1
						? String(Number.isInteger(localHeight) ? localHeight : Math.round(localHeight * 100) / 100)
						: LayeredSiteswap.tokenToString(token, k, this.nLayers),
					desc,
				});
			}
			local.push(beatThrows);
		}
		result.push({
			local,
			name: jugglerName(j),
			startProps: {},
		});
	}
	for (let i = 0; i < limbs.length; i++) {
		const limb = limbs[i];
		result[limb.juggler].startProps[limb.type] = (result[limb.juggler].startProps[limb.type] || 0) + startLimbs[i];
	}
	return result;
}

/*
 * generate layered siteswaps (with default hand assignment)
 * params:
 *  nLayers    number of layers (>= 2)
 *  minThrow   minimal local throw height
 *  maxThrow   maximal local throw height (<= 9)
 *  nProps     number of props
 *  period     period in layer beats
 *  nJugglers  at least one throw must change juggler under default hands (if > 1)
 *  symmetric  layer b is layer a shifted by some number of beats (two layers)
 */
static *generate(params)
{
	const nLayers = Math.max(2, Math.min(9, parseInt(params.nLayers) || 0));
	const period = Math.max(1, Math.min(15, parseInt(params.period) || 0));
	const nProps = Math.max(1, Math.min(35, parseInt(params.nProps) || 0));
	const nJugglers = Math.max(1, Math.min(9, parseInt(params.nJugglers) || 1));
	const min = Math.max(0, Math.min(9, parseInt(params.minThrow) || 0));
	const max = Math.max(0, Math.min(9, parseInt(params.maxThrow) || 0));
	const symmetric = !!params.symmetric && nLayers == 2;

	const deal = defaultLayerHands(nLayers, nJugglers);
	if (deal.some(descs => !descs.length))
		return; // more layers than hands

	const units = deal.map(descs => descs.length / new Set(descs.map(desc => desc.juggler)).size);
	if (units.some(unit => !Number.isInteger(unit)))
		return; // jugglers unevenly split over the layers
	const targetSum = 2 * period * nProps; // in time units
	const nSlots = nLayers * period;

	// per layer: allowed local heights (durations must be even), as durations
	const durationChoices = units.map(unit => {
		const choices = [];
		for (let h = min; h <= max; h++) {
			if ((h * unit) % 2 == 0)
				choices.push(h * unit);
		}
		return choices;
	});
	const minDuration = Math.min(...durationChoices.map(choices => choices.length ? choices[0] : Infinity));
	const maxDuration = Math.max(...durationChoices.map(choices => choices.length ? choices[choices.length - 1] : 0));
	if (!isFinite(minDuration) || targetSum > nSlots * maxDuration)
		return;

	const grid = Array.from({ length: nLayers }, () => new Array(period).fill(null));
	const landing = Array.from({ length: nLayers }, () => new Array(period).fill(0));
	let sum = 0;
	let ops = 0;

	function marker(k, m, i, duration) {
		if (m == k)
			return '';
		if (nLayers > 2)
			return LAYER_CHARS[m];
		const from = deal[k][i % deal[k].length].juggler;
		const to = deal[m][(i + duration / 2) % deal[m].length].juggler;
		return from == to ? 'x' : 'p';
	}

	function stringify() {
		return grid.map(
			(tokens, k) => tokens.map(t => LayeredSiteswap.tokenToString(t, k, nLayers)).join('')
		).join('.');
	}

	function hasPass() {
		if (nJugglers < 2)
			return true;
		for (let k = 0; k < nLayers; k++) {
			for (let i = 0; i < period; i++) {
				const t = grid[k][i];
				if (!t.height)
					continue;
				const duration = t.height * units[k];
				const m = t.target === null ? k : t.target;
				const from = deal[k][i % deal[k].length].juggler;
				const to = deal[m][(i + duration / 2) % deal[m].length].juggler;
				if (from != to)
					return true;
			}
		}
		return false;
	}

	function isRepeated() {
		for (let p = 1; p < period; p++) {
			if (period % p)
				continue;
			let same = true;
			for (let k = 0; same && k < nLayers; k++) {
				for (let i = 0; same && i < period; i++) {
					const a = grid[k][i];
					const b = grid[k][(i + p) % period];
					if (a.height != b.height || a.target !== b.target)
						same = false;
				}
			}
			if (same)
				return true;
		}
		return false;
	}

	const seenCanonic = new Set(); // several shifts can build the same pattern

	function* finalize() {
		// a beat without a throw must not receive a landing
		for (let k = 0; k < nLayers; k++) {
			for (let i = 0; i < period; i++) {
				if (!grid[k][i].height && landing[k][i])
					return;
			}
		}
		if (!hasPass() || isRepeated())
			return;
		const str = stringify();
		if (new LayeredSiteswap(str, units).canonicString() == str && !seenCanonic.has(str)) {
			seenCanonic.add(str);
			yield str;
		}
	}

	// symmetric: assign layer a beat by beat, mirroring onto layer b some beats later
	let symmetricShift = 0;
	function* fillSymmetric(i) {
		ops += 1;
		if (ops % 1000 == 0)
			yield; // need to yield regularly so we have a chance to switch to the ui thread from time to time

		if (i == period) {
			yield* finalize();
			return;
		}

		const bi = (i + symmetricShift) % period;
		const remaining = period - i - 1;
		for (const duration of durationChoices[0]) {
			const newSum = sum + 2 * duration;
			if (newSum + remaining * 2 * minDuration > targetSum || newSum + remaining * 2 * maxDuration < targetSum)
				continue;
			const height = duration / units[0];
			if (duration == 0) {
				grid[0][i] = { height, target: null, marker: '' };
				grid[1][bi] = { height, target: null, marker: '' };
				sum = newSum;
				yield* fillSymmetric(i + 1);
				sum -= 2 * duration;
				continue;
			}
			for (let m = 0; m < 2; m++) {
				const landingBeatA = (i + duration / 2) % period;
				const landingBeatB = (bi + duration / 2) % period;
				const mB = 1 - m;
				if (landing[m][landingBeatA])
					continue;
				landing[m][landingBeatA] = 1;
				if (landing[mB][landingBeatB]) {
					landing[m][landingBeatA] = 0;
					continue;
				}
				landing[mB][landingBeatB] = 1;
				grid[0][i] = { height, target: m == 0 ? null : 1, marker: marker(0, m, i, duration) };
				grid[1][bi] = { height, target: mB == 1 ? null : 0, marker: marker(1, mB, bi, duration) };
				sum = newSum;
				yield* fillSymmetric(i + 1);
				sum -= 2 * duration;
				landing[m][landingBeatA] = 0;
				landing[mB][landingBeatB] = 0;
			}
		}
		grid[0][i] = null;
		grid[1][bi] = null;
	}

	function* fill(slot) {
		ops += 1;
		if (ops % 1000 == 0)
			yield; // need to yield regularly so we have a chance to switch to the ui thread from time to time

		if (slot == nSlots) {
			yield* finalize();
			return;
		}

		const i = Math.floor(slot / nLayers); // beat
		const k = slot % nLayers;             // layer
		const remaining = nSlots - slot - 1;
		for (const duration of durationChoices[k]) {
			const newSum = sum + duration;
			if (newSum + remaining * minDuration > targetSum || newSum + remaining * maxDuration < targetSum)
				continue;
			const height = duration / units[k];
			if (duration == 0) {
				grid[k][i] = { height, target: null, marker: '' };
				sum = newSum;
				yield* fill(slot + 1);
				sum -= duration;
				continue;
			}
			for (let m = 0; m < nLayers; m++) {
				const landingBeat = (i + duration / 2) % period;
				if (landing[m][landingBeat])
					continue;
				landing[m][landingBeat] = 1;
				grid[k][i] = { height, target: m == k ? null : m, marker: marker(k, m, i, duration) };
				sum = newSum;
				yield* fill(slot + 1);
				sum -= duration;
				landing[m][landingBeat] = 0;
			}
		}
		grid[k][i] = null;
	}

	if (symmetric) {
		// juggler b may start at any offset (duplicates are deduped by canonic form)
		for (symmetricShift = 0; symmetricShift < period; symmetricShift++)
			yield* fillSymmetric(0);
	} else {
		yield* fill(0);
	}
}

}

export {
	defaultLayerHands,
	layerHandsString,
	parseLayerHands,
	ghostThrowConflicts,
	resolveGhostTargets,
	dottedLayerString,
	ghostDottedString,
	syncNotationToLayers,
	layersToSyncNotation,
	LAYER_CHARS,
};
