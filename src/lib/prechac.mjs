'use strict';

import Siteswap from './siteswap.mjs';
import LayeredSiteswap, { LAYER_CHARS } from './layeredsiteswap.mjs';

/*
 * port of the prechacthis generation engine
 * (github.com/prechac/prechacthis, src/pl/siteswap_engine.pl)
 *
 * a pattern is the shared local sequence of nJugglers jugglers, each
 * juggler period/nJugglers beats behind the previous one; a throw is
 *   { num, index }
 * with a height of num/nJugglers beats, index naming the catching
 * juggler relative to the thrower (0 = self)
 *
 * generation: choose a permutation of landing sites, derive the lowest
 * base throws, then distribute the missing objects - every unit added
 * to a throw raises it by period/nJugglers beats and passes it one
 * juggler further, adding exactly one object to the pattern
 */

function gcd(a, b)
{
	return b ? gcd(b, a % b) : a;
}

/**
 * "3.5p" - fractional heights are rounded to two decimals, passes to
 * jugglers further away get their index appended (p2, p3, ...)
 */
function prechacThrowString(t, nJugglers)
{
	const height = t.num / nJugglers;
	const shown = Number.isInteger(height) ? height : Math.round(height * 100) / 100;
	const pass = t.index ? 'p' + (nJugglers > 2 && t.index != 1 ? t.index : '') : '';
	return shown + pass;
}

function prechacToString(throws, nJugglers)
{
	return throws.map(t => prechacThrowString(t, nJugglers)).join(' ');
}

/**
 * express a prechac pattern in passist's world:
 * - integer juggler spacing (period divisible by jugglers): layered
 *   siteswap, one juggler per layer, shifted by period/nJugglers
 * - period coprime with jugglers: global vanilla siteswap
 * - otherwise: layers of interleaved jugglers on a finer beat grid, with
 *   heights in the n-handed siteswap reading (local height times the
 *   jugglers sharing a layer), e.g. period 6 with four jugglers becomes
 *   two layers with hands 'Ar Br Al Bl' / 'Cr Dr Cl Dl'
 * returns { siteswap, hands } (hands null when the defaults fit) or null
 */
function prechacToPassist(throws, nJugglers)
{
	const period = throws.length;
	if (nJugglers == 1 || period % nJugglers == 0) {
		const nLayers = nJugglers;
		if (nLayers == 1)
			return throws.every(t => t.num <= 35) ? { siteswap: Siteswap.heightsToString(throws.map(t => t.num)), hands: null } : null;
		const shift = period / nJugglers;
		const grid = Array.from({ length: nLayers }, () => new Array(period));
		for (let k = 0; k < nLayers; k++) {
			for (let i = 0; i < period; i++) {
				const t = throws[i];
				const height = t.num / nJugglers;
				if (!Number.isInteger(height) || height > 9)
					return null;
				const target = (k + t.index) % nLayers;
				const marker = target == k ? '' : (nLayers == 2 ? 'p' : LAYER_CHARS[target]);
				grid[k][(i + k * shift) % period] = height + marker;
			}
		}
		return { siteswap: grid.map(tokens => tokens.join('')).join('.'), hands: null };
	}
	if (gcd(period, nJugglers) == 1) {
		const global = new Array(period);
		for (let i = 0; i < period; i++) {
			if (throws[i].num > 35)
				return null;
			global[(nJugglers * i) % period] = throws[i].num;
		}
		return { siteswap: Siteswap.heightsToString(global), hands: null };
	}

	// interleaved layers: jugglers are spaced period/n beats apart, which
	// splits them into phase groups on a grid of 1/q local beats
	const g = gcd(period, nJugglers);   // layers
	const q = nJugglers / g;            // jugglers interleaved per layer
	const gridPeriod = period * q;
	const grid = Array.from({ length: g }, () => new Array(gridPeriod));

	const delay = j => j * period / g;  // juggler j's delay in grid beats
	for (let j = 0; j < nJugglers; j++) {
		const layer = Math.floor(j / q);
		for (let i = 0; i < period; i++) {
			const t = throws[i];
			const height = t.num * q / nJugglers; // n-handed reading
			if (!Number.isInteger(height) || height > 9)
				return null;
			const catcher = (j + t.index) % nJugglers;
			const targetLayer = Math.floor(catcher / q);
			const marker = targetLayer == layer ? '' : LAYER_CHARS[targetLayer];
			grid[layer][(delay(j) + i * q) % gridPeriod] = height + marker;
		}
	}

	// hand rotations: within a layer its jugglers take turns, alternating
	// their own hands; each juggler's first slot in the rotation is right
	const hands = [];
	for (let layer = 0; layer < g; layer++) {
		const rotation = [];
		for (let t = 0; t < 2 * q; t++) {
			const j = [...Array(q).keys()].map(r => layer * q + r)
				.find(j => (((t - delay(j)) % q) + q) % q == 0);
			if (j === undefined)
				return null;
			const firstSlot = ((delay(j) % q) + q) % q;
			rotation.push(String.fromCharCode(65 + j) + (t == firstSlot ? 'r' : 'l'));
		}
		hands.push(rotation.join(' '));
	}

	return { siteswap: grid.map(tokens => tokens.join('')).join('.'), hands };
}

/**
 * the inverse of prechacToPassist for layered patterns: recover the shared
 * juggler-local sequence, or null if the pattern is not in the canonical
 * prechac shape (every juggler the same sequence, period/n beats apart)
 */
function passistToPrechac(layered, limbs, layerLimbs, nJugglers)
{
	const gridPeriod = layered.period;
	const nLayers = layered.nLayers;
	if (!limbs || !layerLimbs || layerLimbs.length != nLayers || nJugglers < 2)
		return null;
	if (nJugglers % nLayers || gridPeriod % nJugglers)
		return null;
	const q = nJugglers / nLayers;       // jugglers interleaved per layer
	if (gridPeriod % q)
		return null;
	const period = gridPeriod / q;       // local period
	const spacing = gridPeriod / nJugglers;
	for (let k = 0; k < nLayers; k++) {
		if (!layerLimbs[k] || layerLimbs[k].length != layered.units[k] * q)
			return null;
	}

	const jugglerAt = (layer, beat) => {
		const rotation = layerLimbs[layer];
		const limbId = rotation[((beat % rotation.length) + rotation.length) % rotation.length];
		return limbId === null ? null : limbs[limbId].juggler;
	};
	// ghost slots put a layer outside the canonical prechac shape
	if (layerLimbs.some(rotation => rotation.some(limbId => limbId === null)))
		return null;

	let shared = null;
	for (let j = 0; j < nJugglers; j++) {
		const layer = Math.floor(j / q);
		const local = [];
		for (let i = 0; i < period; i++) {
			const t = (j * spacing + i * q) % gridPeriod;
			if (jugglerAt(layer, t) != j)
				return null;
			const token = layered.token(layer, t);
			const num = token.height * nJugglers / q;
			if (!Number.isInteger(num))
				return null;
			let index = 0;
			if (token.height > 0) {
				const targetLayer = token.target === null ? layer : token.target;
				const landing = t + token.height * layered.units[layer] / 2;
				const catcher = jugglerAt(targetLayer, landing);
				index = ((catcher - j) % nJugglers + nJugglers) % nJugglers;
			}
			local.push({ num, index });
		}
		if (!shared)
			shared = local;
		else if (!local.every((t, i) => t.num == shared[i].num && t.index == shared[i].index))
			return null;
	}

	// only trust interpretations that rebuild the very same pattern
	// (e.g. jugglers starting simultaneously extract cleanly but are not
	// spaced the prechac way)
	const back = prechacToPassist(shared, nJugglers);
	if (!back || back.siteswap.split('.').length != nLayers)
		return null;
	const rebuilt = new LayeredSiteswap(back.siteswap, layered.units);
	for (let k = 0; k < nLayers; k++) {
		for (let i = 0; i < gridPeriod; i++) {
			const a = layered.token(k, i);
			const b = rebuilt.token(k, i);
			if (a.height != b.height || (a.target === null ? k : a.target) != (b.target === null ? k : b.target))
				return null;
		}
	}
	return shared;
}

/**
 * the prechac transform on the shared local sequence: one local throw of
 * every juggler goes up/down by period/n, passed one juggler further/back
 * returns new throws or null
 */
function prechacUpDown(throws, nJugglers, position, direction)
{
	const t = throws[position];
	const num = t.num + (direction < 0 ? -throws.length : throws.length);
	const index = ((t.index + (direction < 0 ? -1 : 1)) % nJugglers + nJugglers) % nJugglers;
	if (num < 0 || (index > 0 && num < nJugglers) || (num == 0 && index != 0))
		return null;
	const result = throws.map(x => ({ ...x }));
	result[position] = { num, index };
	return result;
}

/**
 * exchange the landing sites of two local throws (of every juggler)
 * returns new throws or null
 */
function prechacSwapThrows(throws, nJugglers, position1, position2)
{
	if (position1 == position2)
		return null;
	const diff = (position2 - position1) * nJugglers;
	const num1 = throws[position2].num + diff;
	const num2 = throws[position1].num - diff;
	const index1 = throws[position2].index;
	const index2 = throws[position1].index;
	if (num1 < 0 || num2 < 0)
		return null;
	if ((index1 > 0 && num1 < nJugglers) || (index2 > 0 && num2 < nJugglers))
		return null;
	if ((num1 == 0 && index1 != 0) || (num2 == 0 && index2 != 0))
		return null;
	const result = throws.map(x => ({ ...x }));
	result[position1] = { num: num1, index: index1 };
	result[position2] = { num: num2, index: index2 };
	return result;
}

function patternKey(throws)
{
	return throws.map(t => t.num + ':' + t.index).join(',');
}

function isCanonic(throws)
{
	const period = throws.length;
	const key = patternKey(throws);
	for (let s = 1; s < period; s++) {
		if (patternKey(throws.slice(s).concat(throws.slice(0, s))) > key)
			return false;
	}
	// reject repetitions of a smaller period
	for (let p = 1; p < period; p++) {
		if (period % p)
			continue;
		if (throws.every((t, i) => t.num == throws[i % p].num && t.index == throws[i % p].index))
			return false;
	}
	return true;
}

/*
 * generate prechac patterns
 * params:
 *  nJugglers  number of jugglers
 *  nObjects   total number of objects
 *  period     local period
 *  maxThrow   maximal local throw height (may be fractional, e.g. 4.5)
 *  passesMin  minimal number of passes (ignored for one juggler)
 *  passesMax  maximal number of passes (null: no limit)
 *
 * yields { throws, prechac, passist } (and undefined regularly to let the
 * ui breathe)
 */
function* generatePrechac(params)
{
	const nJugglers = Math.max(1, Math.min(9, parseInt(params.nJugglers) || 1));
	const nObjects = Math.max(1, Math.min(35, parseInt(params.nObjects) || 0));
	const period = Math.max(1, Math.min(8, parseInt(params.period) || 0));
	const maxNum = Math.round(Math.max(1, Math.min(35, parseFloat(params.maxThrow) || 0)) * nJugglers);
	const passesMin = nJugglers > 1 ? Math.max(0, parseInt(params.passesMin) || 0) : 0;
	const passesMax = params.passesMax === null || params.passesMax === undefined || params.passesMax === ''
		? period : Math.max(0, parseInt(params.passesMax));

	const sites = new Array(period).fill(0);
	const siteUsed = new Array(period).fill(false);
	const throws = Array.from({ length: period }, () => ({ num: 0, index: 0 }));
	let ops = 0;

	// distribute the missing objects over the base throws
	function* addObjects(position, missing, passes) {
		ops += 1;
		if (ops % 1000 == 0)
			yield;

		if (position == period) {
			if (missing == 0 && passes >= passesMin && isCanonic(throws)) {
				const cloned = throws.map(t => ({ ...t }));
				const conversion = prechacToPassist(cloned, nJugglers);
				yield {
					throws: cloned,
					prechac: prechacToString(cloned, nJugglers),
					passist: conversion ? conversion.siteswap : null,
					hands: conversion ? conversion.hands : null,
				};
			}
			return;
		}

		// lowest throw with this landing site: down to (but excluding) -period
		let base = sites[position] - position;
		while (base > 0)
			base -= period;
		const baseNum = base * nJugglers;

		for (let units = 0; ; units++) {
			const num = baseNum + units * period;
			if (num > maxNum || units > missing)
				break;
			if (num < 0)
				continue;
			const index = units % nJugglers;
			if (index > 0 && num < nJugglers)
				continue; // passes are at least a 1
			const pass = index > 0 ? 1 : 0;
			if (passes + pass > passesMax)
				continue;
			throws[position].num = num;
			throws[position].index = index;
			yield* addObjects(position + 1, missing - units, passes + pass);
		}
	}

	// choose where each throw lands, then fill in the heights
	function* chooseSites(position, baseSum) {
		ops += 1;
		if (ops % 1000 == 0)
			yield;

		if (position == period) {
			// the base throws sum to a multiple of the period, every
			// unit added later is exactly one object
			const missing = nObjects - (baseSum * nJugglers) / period;
			if (missing >= 0)
				yield* addObjects(0, missing, 0);
			return;
		}
		for (let site = 0; site < period; site++) {
			if (siteUsed[site])
				continue;
			siteUsed[site] = true;
			sites[position] = site;
			let base = site - position;
			while (base > 0)
				base -= period;
			yield* chooseSites(position + 1, baseSum + base);
			siteUsed[site] = false;
		}
	}

	yield* chooseSites(0, 0);
}

export {
	generatePrechac,
	prechacThrowString,
	prechacToString,
	prechacToPassist,
	passistToPrechac,
	prechacUpDown,
	prechacSwapThrows,
};
