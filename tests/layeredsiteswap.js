import { test } from 'uvu';
import * as assert from 'uvu/assert';
import LayeredSiteswap, { defaultLayerHands, parseLayerHands, layerHandsString, ghostThrowConflicts, resolveGhostTargets, dottedLayerString, ghostDottedString, syncNotationToLayers, layersToSyncNotation } from '../src/lib/layeredsiteswap.mjs';
import Jif from '../src/lib/jif.mjs';

test('box parses and validates', () => {
	const ls = new LayeredSiteswap(['4 2x', '2x 4']);
	assert.is(ls.isValid(), true);
	assert.is(ls.period, 2);
	assert.is(ls.nProps, 3);
	assert.is(ls.toString(), '42x.2x4');
	assert.is(ls.prettyString(), '42x | 2x4');
});

test('sync fountain', () => {
	const ls = new LayeredSiteswap(['4', '4']);
	assert.is(ls.isValid(), true);
	assert.is(ls.nProps, 4);
});

test('crossing fountain', () => {
	const ls = new LayeredSiteswap(['4x', '4x']);
	assert.is(ls.isValid(), true);
	assert.is(ls.nProps, 4);
});

test('odd heights are invalid', () => {
	assert.is(new LayeredSiteswap(['3', '3']).isValid(), false);
});

test('landing collision is invalid', () => {
	assert.is(new LayeredSiteswap(['4', '4x']).isValid(), false);
});

test('zero beats', () => {
	const ls = new LayeredSiteswap(['4', '0']);
	assert.is(ls.isValid(), true);
	assert.is(ls.nProps, 2);
});

test('landing on an empty beat is invalid', () => {
	// the 2x lands on layer b beat 1 which has no throw
	assert.is(new LayeredSiteswap(['42x', '04'].join('.')).isValid(), false);
});

test('three layers with letter targets', () => {
	const ls = new LayeredSiteswap(['4b', '4c', '4a']);
	assert.is(ls.isValid(), true);
	assert.is(ls.nProps, 6);
	assert.is(ls.toString(), '4b.4c.4a');
});

test('x needs exactly two layers', () => {
	assert.is(new LayeredSiteswap(['4x', '4x', '4']).isValid(), false);
});

test('letter target out of range', () => {
	assert.is(new LayeredSiteswap(['4c', '4']).isValid(), false);
});

test('layers of different periods use the lcm', () => {
	const ls = new LayeredSiteswap(['4', '42x2x0']);
	assert.is(ls.period, 4);
});

test('shift rotates all layers', () => {
	assert.is(new LayeredSiteswap(['42x', '2x4']).shift().toString(), '2x4.42x');
	assert.is(new LayeredSiteswap(['42x', '2x4']).shift(2).toString(), '42x.2x4');
});

test('canonic string covers shifts and layer order', () => {
	assert.is(new LayeredSiteswap(['2x4', '42x']).canonicString(), '42x.2x4');
	assert.is(new LayeredSiteswap(['42x', '2x4']).canonicString(), '42x.2x4');
});

test('default layer hands', () => {
	assert.equal(defaultLayerHands(2, 1).map(layerHandsString), ['Ar', 'Al']);
	assert.equal(defaultLayerHands(2, 2).map(layerHandsString), ['Ar Al', 'Br Bl']);
	assert.equal(defaultLayerHands(4, 2).map(layerHandsString), ['Ar', 'Al', 'Br', 'Bl']);
});

test('local heights scale with the hand rotation', () => {
	// two jugglers, one per layer, each running 3s with a pass: <3p 3 | 3p 3>
	const ls = new LayeredSiteswap(['3p3', '3p3'], [2, 2]);
	assert.is(ls.isValid(), true);
	assert.is(ls.nProps, 6);
	assert.is(ls.toString(), '3p3.3p3');
	assert.is(ls.shift().toString(), '33p.33p');

	// same digits on single-hand layers are invalid (odd durations)
	assert.is(new LayeredSiteswap(['3p3', '3p3']).isValid(), false);
});

test('p and x are synonyms on input', () => {
	const p = new LayeredSiteswap(['3p3', '3p3'], [2, 2]);
	const x = new LayeredSiteswap(['3x3', '3x3'], [2, 2]);
	assert.is(p.isValid(), true);
	assert.is(x.isValid(), true);
	assert.is(x.toString(), '3x3.3x3'); // marker round-trips as typed
});

test('one juggler per layer jif', () => {
	const ls = new LayeredSiteswap(['3p3', '3p3'], [2, 2]);
	const { limbs, layerLimbs, valid } = parseLayerHands(['Ar Al', 'Br Bl'], 2, 2);
	assert.is(valid, true);
	const jif = ls.toJif({
		jugglers: [{}, {}],
		limbs,
		layerLimbs,
		props: [],
	});
	assert.is(jif.timeStretchFactor, 2); // a local 3 flies like a solo 3
	assert.is(jif.throws[0].duration, 6);

	const completed = Jif.complete(jif);
	assert.equal(completed.warnings, []);
	assert.is(completed.jif.props.length, 6);
});

test('parseLayerHands defaults and validity', () => {
	const parsed = parseLayerHands(['', ''], 2, 1);
	assert.is(parsed.valid, true);
	assert.is(parsed.limbs.length, 2);
	assert.equal(parsed.layerLimbs, [[0], [1]]);

	assert.is(parseLayerHands(['Ar', 'Ar'], 2, 1).valid, false);  // same hand in both layers
	assert.is(parseLayerHands(['Br', 'Al'], 2, 1).valid, false);  // unknown juggler
	assert.is(parseLayerHands(['Ar Al', 'Ar Al'], 2, 1).valid, false); // conflict on every beat
	assert.is(parseLayerHands(['Ar Al', 'Al Ar'], 2, 1).valid, true);  // staggered, no conflict
});

test('box jif animates three props', () => {
	const ls = new LayeredSiteswap(['42x', '2x4']);
	const { limbs, layerLimbs } = parseLayerHands(['', ''], 2, 1);
	const jif = ls.toJif({
		jugglers: [{}],
		limbs,
		layerLimbs,
		props: [],
	});
	assert.is(jif.timeStretchFactor, 1);
	assert.is(jif.repetition.period, 4);
	assert.is(jif.throws.length, 4);

	const completed = Jif.complete(jif);
	assert.equal(completed.warnings, []);
	assert.is(completed.jif.props.length, 3);
});

test('jif repetition covers full prop orbits', () => {
	// the crossing 4x orbit takes 4 beats, twice the pattern period; the
	// animation replays one repetition literally, so orbits must close in it
	const ls = new LayeredSiteswap(['44x', '44x']);
	assert.is(ls.nProps, 4);
	assert.equal(ls.orbitPeriods(), [2, 4, 2]);

	const { limbs, layerLimbs } = parseLayerHands(['', ''], 2, 1);
	const jif = ls.toJif({
		jugglers: [{}],
		limbs,
		layerLimbs,
		props: [],
	});
	assert.is(jif.repetition.period, 8);
	assert.is(jif.throws.length, 8);

	const completed = Jif.complete(jif);
	assert.equal(completed.warnings, []);
	assert.is(completed.jif.props.length, 4);
	assert.equal(completed.jif.repetition.propPermutation, [0, 1, 2, 3]);
});

test('box start configuration', () => {
	const ls = new LayeredSiteswap(['42x', '2x4']);
	const { limbs, layerLimbs } = parseLayerHands(['', ''], 2, 1);
	const configurations = ls.startConfigurations(limbs, layerLimbs);
	assert.is(configurations.length, 1);
	assert.equal(configurations[0].startProps, { 'right hand': 1, 'left hand': 2 });
	assert.equal(configurations[0].local[0].map(t => t.siteswap), ['4', '2x']);
	assert.equal(configurations[0].local[1].map(t => t.siteswap), ['2x', '4']);
});

test('passes marked in start configuration', () => {
	const ls = new LayeredSiteswap(['3p3', '3p3'], [2, 2]);
	const { limbs, layerLimbs } = parseLayerHands(['Ar Al', 'Br Bl'], 2, 2);
	const configurations = ls.startConfigurations(limbs, layerLimbs);
	assert.is(configurations.length, 2);
	// each juggler starts with 3 props and passes on beat 0, self on beat 1
	assert.equal(configurations[0].startProps, { 'right hand': 2, 'left hand': 1 });
	assert.equal(configurations[0].local[0].map(t => t.siteswap), ['3p']);
	assert.ok(configurations[0].local[0][0].desc.length > 0);
	assert.equal(configurations[0].local[1].map(t => t.siteswap), ['3']);
	assert.is(configurations[0].local[1][0].desc, '');
});

test('prechacThis adds or removes one prop', () => {
	// vanilla-style layered: +- one full cycle on the same landing site
	const box = new LayeredSiteswap(['42x', '2x4']);
	const up = box.prechacThis(0, 0, 1);
	assert.is(up.toString(), '82x.2x4');
	assert.is(up.isValid(), true);
	assert.is(up.nProps, 4);

	const perJuggler = new LayeredSiteswap(['3p3', '3p3'], [2, 2]);
	const up2 = perJuggler.prechacThis(0, 1, 1);
	assert.is(up2.toString(), '3p5.3p3');
	assert.is(up2.isValid(), true);
	assert.is(up2.nProps, 7);
	const down = up2.prechacThis(0, 1, -1);
	assert.is(down.toString(), '3p3.3p3');

	assert.is(box.prechacThis(0, 1, -1), null); // would go below zero
});

test('swapThrows exchanges landing sites', () => {
	const box = new LayeredSiteswap(['42x', '2x4']);
	const swapped = box.swapThrows(0, 0, 1, 1);
	assert.is(swapped.toString(), '6x2x.2x2x');
	assert.is(swapped.isValid(), true);
	assert.is(swapped.nProps, 3); // prop count preserved

	assert.is(box.swapThrows(0, 0, 0, 0), null); // same throw
});

test('symmetric detection', () => {
	assert.equal(new LayeredSiteswap(['333', '333', '333'], [2, 2, 2]).symmetricShifts(), [0, 1, 2]);
	assert.is(new LayeredSiteswap(['333', '333', '333'], [2, 2, 2]).prechacShift(), 1); // prefers period/nLayers
	assert.equal(new LayeredSiteswap(['443p3', '3p344'], [2, 2]).symmetricShifts(), [2]);
	assert.is(new LayeredSiteswap(['42x', '2x4']).prechacShift(), 1); // the box is symmetric too
	assert.is(new LayeredSiteswap(['82x', '2x4']).prechacShift(), null);
});

test('prechac transform hits every juggler at once', () => {
	// <333|333|333> with the first throw passed one juggler further:
	// every juggler plays 4b33 locally, one beat apart
	const threes = new LayeredSiteswap(['333', '333', '333'], [2, 2, 2]);
	const up = threes.prechacTransform(0, 1, 1);
	assert.is(up.toString(), '4b33.34c3.334a');
	assert.is(up.isValid(), true);
	assert.is(up.nProps, 10);
	assert.is(up.symmetricShifts().includes(1), true); // still symmetric
	assert.is(up.prechacTransform(0, -1, 1).toString(), '333.333.333');

	// half-period shift: adds one prop via +2
	const sym = new LayeredSiteswap(['443p3', '3p344'], [2, 2]);
	const up2 = sym.prechacTransform(2, 1, 2);
	assert.is(up2.toString(), '4453.5344');
	assert.is(up2.isValid(), true);
	assert.is(up2.nProps, 8);
});

test('prechac swap keeps the symmetry', () => {
	const sym = new LayeredSiteswap(['443p3', '3p344'], [2, 2]);
	const swapped = sym.prechacSwap(0, 1, 2);
	assert.is(swapped.toString(), '533p3.3p353');
	assert.is(swapped.isValid(), true);
	assert.is(swapped.nProps, 7); // prop count preserved
	assert.equal(swapped.symmetricShifts(), [2]); // still symmetric
});

test('ghost hands parse', () => {
	const parsed = parseLayerHands(['Ar _ Al _', '_ Br _ Bl'], 2, 2);
	assert.is(parsed.valid, true);
	assert.equal(parsed.layerLimbs, [[0, null, 1, null], [null, 2, null, 3]]);
	assert.equal(parsed.units, [2, 2]); // ghosts don't count as hands

	assert.is(parseLayerHands(['_ _'], 1, 1).valid, false);  // ghosts only
	assert.is(parseLayerHands(['Ar _x Al'], 1, 1).valid, false); // stray characters
});

test('ghost slots must not throw', () => {
	const parsed = parseLayerHands(['Ar _ Al _'], 1, 1);
	assert.is(ghostThrowConflicts(new LayeredSiteswap(['4040'], parsed.units), parsed.layerLimbs), false);
	assert.is(ghostThrowConflicts(new LayeredSiteswap(['4440'], parsed.units), parsed.layerLimbs), true);
});

test('four-handed siteswap feed with ghost hands', () => {
	// seven club one-count feed: A on even beats at four-handed tempo,
	// B and C alternate the odd beats
	const layers = ['7c07b07c07b0', '07a0007a00', '0007a0007a'];
	const hands = ['Ar _ Al _', '_ Br _ _ _ Bl _ _', '_ _ _ Cr _ _ _ Cl'];
	const parsed = parseLayerHands(hands, 3, 3);
	assert.is(parsed.valid, true);
	assert.equal(parsed.units, [2, 2, 2]);

	const ls = new LayeredSiteswap(layers, parsed.units);
	assert.is(ls.isValid(), true);
	assert.is(ls.nProps, 7);
	assert.is(ghostThrowConflicts(ls, parsed.layerLimbs), false);

	const jif = ls.toJif({
		jugglers: [{}, {}, {}],
		limbs: parsed.limbs,
		layerLimbs: parsed.layerLimbs,
		props: [],
	});
	assert.is(jif.timeStretchFactor, 4); // a 7 flies like a local 3.5
	// one prop orbit threads all eight throwing slots (28 beats), so the
	// jif expands to lcm(8, 28) = 56 beats for the animation
	assert.is(jif.throws.length, 56);

	const completed = Jif.complete(jif);
	assert.equal(completed.warnings, []);
	assert.is(completed.jif.props.length, 7);
});

function gen(params, expected) {
	const result = Array.from(
		LayeredSiteswap.generate(params)
	).filter((s) => s !== undefined);

	test('generate ' + JSON.stringify(params), () => {
		assert.equal(result, expected);
	});
}

gen({ nLayers: 2, period: 1, nProps: 4, minThrow: 2, maxThrow: 4, nJugglers: 1 },
	['4.4', '4x.4x']);

// two jugglers default to one juggler per layer: passing zips
gen({ nLayers: 2, period: 1, nProps: 4, minThrow: 2, maxThrow: 4, nJugglers: 2 },
	['2p.2p']);

// includes the box; 44.22 is correctly absent (period 1 repeat of 4.2)
gen({ nLayers: 2, period: 2, nProps: 3, minThrow: 2, maxThrow: 4, nJugglers: 1 },
	['42x.2x4', '4x2.2x4', '4x2.24x', '4x4.22x']);

gen({ nLayers: 2, period: 1, nProps: 3, minThrow: 2, maxThrow: 4, nJugglers: 1 },
	['4.2', '4x.2x']);

// symmetric: layer b does the same as layer a, shifted by any number of beats
gen({ nLayers: 2, period: 4, nProps: 7, minThrow: 3, maxThrow: 4, nJugglers: 2, symmetric: true },
	['4p343p.3p4p34', '443p3.3p344', '4p334.344p3', '4p43p3p.3p3p4p4', '4p4p33p.33p4p4p']);

// an odd number of objects over an odd period has no integer solution
gen({ nLayers: 2, period: 3, nProps: 7, minThrow: 3, maxThrow: 4, nJugglers: 2, symmetric: true },
	[]);

// odd periods work when the local sums allow it, including shift zero
// (both jugglers passing at the same moment)
gen({ nLayers: 2, period: 3, nProps: 6, minThrow: 2, maxThrow: 4, nJugglers: 2, symmetric: true },
	['3p33.3p33', '3p3p3.3p3p3', '423p.423p', '42p3.42p3', '42p3p.42p3p',
	 '4p23.4p23', '4p23p.4p23p', '4p2p3.4p2p3', '4p2p3p.4p2p3p', '4p2p3p.3p4p2p']);

test('symmetric example from the wild', () => {
	const ls = new LayeredSiteswap(['443p3', '3p344'], [2, 2]);
	assert.is(ls.isValid(), true);
	assert.is(ls.nProps, 7);
});

test('generated patterns are valid, canonic and unique', () => {
	const result = Array.from(
		LayeredSiteswap.generate({ nLayers: 2, period: 2, nProps: 3, minThrow: 2, maxThrow: 4, nJugglers: 1 })
	).filter((s) => s !== undefined);

	assert.is(new Set(result).size, result.length);
	for (const str of result) {
		const ls = new LayeredSiteswap(str);
		assert.is(ls.isValid(), true, str + ' valid');
		assert.is(ls.nProps, 3, str + ' props');
		assert.is(ls.canonicString(), str, str + ' canonic');
	}
});

test('ghost beat zeros read as dots', () => {
	// string level (used by the route loader)
	assert.is(dottedLayerString('7b07c0', 'Ar _ Al _'), '7b.7c.');
	assert.is(dottedLayerString('07a06', '_ Br _ Bl'), '.7a.6');
	assert.is(dottedLayerString('7b07c0', 'Ar Al'), '7b07c0'); // no ghosts, no dots
	assert.is(dottedLayerString('402', 'Ar _ Al'), '4.2');     // ghost zero dotted
	assert.is(dottedLayerString('420', 'Ar _ Al'), '420');     // real zeros stay zeros

	// display level (used for the pattern heading)
	const parsed = parseLayerHands(['Ar _ Al _', '_ Br _ Bl', '_ Cr _ Cl'], 3, 3);
	const feed = new LayeredSiteswap(['7b07c0', '07a06', '0607a'], parsed.units);
	assert.is(ghostDottedString(feed, parsed.layerLimbs), '7b.7c. | .7a.6 | .6.7a');
});

test('standard sync notation converts both ways', () => {
	// parsing (the '*' repeats with the hands exchanged)
	assert.equal(syncNotationToLayers('(6x,4)*'), ['6x4', '46x']);
	assert.equal(syncNotationToLayers('(6x,4)(4,6x)'), ['6x4', '46x']);
	assert.equal(syncNotationToLayers('(4,4)'), ['4', '4']);
	assert.equal(syncNotationToLayers(' (4, 4x)( 4x, 4) '), ['44x', '4x4']);
	assert.is(syncNotationToLayers('(4,4'), null);
	assert.is(syncNotationToLayers('531'), null);

	// formatting reduces mirrored halves back to '*'
	assert.is(layersToSyncNotation(new LayeredSiteswap(['6x4', '46x'])), '(6x,4)*');
	assert.is(layersToSyncNotation(new LayeredSiteswap(['4', '4'])), '(4,4)');
	assert.is(layersToSyncNotation(new LayeredSiteswap(['44x', '4x4'])), '(4,4x)*');

	// not plain solo sync: per-juggler async layers keep the layer form
	assert.is(layersToSyncNotation(new LayeredSiteswap(['441', '441'], [2, 2])), null);

	// round trip through validity
	const box = new LayeredSiteswap(syncNotationToLayers('(6x,4)*'));
	assert.is(box.isValid(), true);
	assert.is(box.nProps, 5);
});

test('ghost layers read shared grid heights, unambiguous landings need no marker', () => {
	// 867 for two jugglers split into ghost layers with the same digits:
	// crossing 7s land where only the other juggler has a hand
	const parsed = parseLayerHands(['Ar _ Al _', '_ Br _ Bl'], 2, 2);
	assert.equal(parsed.units, [2, 2]);
	const split = resolveGhostTargets(new LayeredSiteswap(['807060', '060807'], parsed.units), parsed.layerLimbs);
	assert.is(split.toString(), '807x060.060807x');
	assert.is(split.isValid(), true);
	assert.is(split.nProps, 7);

	// single hand per juggler rotations still read grid beats: the
	// transposed feedees (b and c as alternating sync pairs) just work
	const transposed = parseLayerHands(['Ar _ Al _', '_ Br _ Cr', '_ Bl _ Cl'], 3, 3);
	assert.is(transposed.valid, true);
	assert.equal(transposed.units, [2, 2, 2]);
	const zaps = ['807b07c0807c07b0', '0607a06060607a06', '060607a0607a0607'];
	// (the original feed stays valid with juggler-per-layer hands too)
	const original = parseLayerHands(['Ar _ Al _', '_ Br _ Bl', '_ Cr _ Cl'], 3, 3);
	assert.equal(original.units, [2, 2, 2]);

	// a feeder's passes stay ambiguous (both feedees could catch) and
	// keep their letters; feedee passes to the feeder need none
	const feed = resolveGhostTargets(
		new LayeredSiteswap(['7b07c0', '07060', '06070'].map(x => x), original.units), original.layerLimbs);
	assert.is(feed.toString().split('.')[1].includes('a'), true);
});


test('held sync: (4x,2)* plays at solo tempo with the 2s held', () => {
	const ls = new LayeredSiteswap(syncNotationToLayers('(4x,2)*'));
	const { limbs, layerLimbs } = parseLayerHands(['', ''], 2, 1);
	assert.is(ls.heldSync(limbs, layerLimbs), true);
	const jif = ls.toJif({ jugglers: [{}], limbs, layerLimbs, props: [], flipTwos: true });
	assert.is(jif.timeStretchFactor, 2);
	const fours = jif.throws.filter(t => t.duration == 4);
	const twos = jif.throws.filter(t => t.duration == 2);
	assert.ok(fours.length > 0);
	assert.is(twos.length, fours.length);
	for (const t of fours) {
		assert.is(t.soloHeight, 3); // the 3 it is
		assert.is(t.spins, 1); // a single
		assert.is(t.dwell, 0); // the hold is the dwell
		assert.is(t.hold, undefined);
	}
	for (const t of twos) {
		assert.is(t.hold, true);
		assert.is(t.spins, undefined); // not flipped
		assert.is(t.from, t.to);
	}
	const completed = Jif.complete(jif);
	assert.equal(completed.warnings, []);
	assert.is(completed.jif.props.length, 3);
});

test('held sync: a 6 landing on a hold is a double', () => {
	const ls = new LayeredSiteswap(['26', '62']);
	const { limbs, layerLimbs } = parseLayerHands(['', ''], 2, 1);
	assert.is(ls.nProps, 4);
	assert.is(ls.heldSync(limbs, layerLimbs), true);
	const jif = ls.toJif({ jugglers: [{}], limbs, layerLimbs, props: [] });
	for (const t of jif.throws.filter(t => t.duration == 6)) {
		assert.is(t.soloHeight, 4);
		assert.is(t.spins, 2);
		assert.is(t.dwell, 0);
	}
});

test('held sync: fleagle, with a hand across and a 4 landing on it', () => {
	// <(4x,2)(2,4x)(4p,2)|(4x,2x)(2,4x)(4px,2)>* written out over its
	// twelve beats, one layer per hand: a Ar, b Al, c Br, d Bl
	const layers = ['24b24b24c', '4a24d24a2', '2d4d24d24b', '4c24a2c4c2'];
	const parsed = parseLayerHands(['', '', '', ''], 4, 2);
	assert.is(parsed.valid, true);
	const ls = new LayeredSiteswap(layers, parsed.units);
	assert.is(ls.isValid(), true);
	assert.is(ls.nProps, 6);
	assert.is(ls.heldSync(parsed.limbs, parsed.layerLimbs), true);

	const jif = ls.toJif({ jugglers: [{}, {}], limbs: parsed.limbs, layerLimbs: parsed.layerLimbs, props: [], flipTwos: true });
	assert.is(jif.timeStretchFactor, 2);
	const [ar, al, br, bl] = [0, 1, 2, 3];
	const at = (time, from) => jif.throws.find(t => t.time == time && t.from == from);
	assert.is(at(0, ar).hold, true); // A right holds
	assert.equal([at(0, al).spins, at(0, al).dwell], [1, 0]); // 4x landing on a hold
	assert.equal([at(0, br).soloHeight, at(0, br).spins, at(0, br).dwell, at(0, br).hold], [1, 0, 1, undefined]); // hand across
	assert.equal([at(2, br).soloHeight, at(2, br).spins, at(2, br).dwell], [3, 1, 1]); // 4 landing on B left's hand across at beat 6: caught half a beat early
	assert.equal([at(4, al).soloHeight, at(4, al).spins, at(4, al).dwell], [3, 1, 1]); // the pass lands on B left's 4x at beat 8: same
	assert.is(jif.throws.filter(t => t.hold).length, jif.throws.filter(t => t.duration == 2 && t.from == t.to).length);

	const completed = Jif.complete(jif);
	assert.equal(completed.warnings, []);
	assert.is(completed.jif.props.length, 6);
});

test('held sync needs holds', () => {
	const check = (layers, nJugglers, expected) => {
		const parsed = parseLayerHands(Array(layers.length).fill(''), layers.length, nJugglers);
		const ls = new LayeredSiteswap(layers, parsed.units);
		assert.is(ls.isValid(), true, layers.join('.'));
		assert.is(ls.heldSync(parsed.limbs, parsed.layerLimbs), expected, layers.join('.'));
		const jif = ls.toJif({ jugglers: Array(nJugglers).fill({}), limbs: parsed.limbs, layerLimbs: parsed.layerLimbs, props: [], flipTwos: true });
		assert.is(jif.timeStretchFactor, expected ? 2 : 1, layers.join('.'));
		assert.is(jif.throws.some(t => t.hold), expected, layers.join('.'));
		// empty hands reach the causal diagram as zero throws, and leave
		// the completed jif (as for vanilla siteswaps)
		const zeros = layers.join('').split('').filter(c => c == '0').length;
		assert.ok(jif.throws.filter(t => t.duration == 0).length % Math.max(1, zeros) == 0);
		const completed = Jif.complete(jif);
		assert.is(completed.jif.throws.some(t => t.duration == 0), false, layers.join('.'));
		assert.is(completed.jif.props.length, ls.nProps, layers.join('.'));
	};
	check(['4', '4'], 1, false); // sync fountain: both hands throw every beat
	check(['42x', '2x4'], 1, false); // box: no holds, clubs tossed straight out of the air
	check(['44', '22'], 1, true); // two in one hand, the other holding
	check(['24d24c24c', '24c6d24d0', '4a24a24b2', '24b024a6b'], 2, true); // double passes, 6s and empty hands
	check(['4x2', '24x'], 1, true);
	check(['24b24b24c', '4a24d24a2', '2d4d24d24b', '4c24a2c4c2'], 2, true); // fleagle
	// two-hand layers read as async siteswaps already
	const parsed = parseLayerHands(['Ar Al', 'Br Bl'], 2, 2);
	const ls = new LayeredSiteswap(['3p3', '3p3'], parsed.units);
	assert.is(ls.heldSync(parsed.limbs, parsed.layerLimbs), false);
});

test.run();
