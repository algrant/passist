import { test } from 'uvu';
import * as assert from 'uvu/assert';
import { feedSplitSync, feedSplit4hsw, generateFeeds } from '../src/lib/feeds.mjs';
import LayeredSiteswap, { parseLayerHands, ghostThrowConflicts } from '../src/lib/layeredsiteswap.mjs';
import Siteswap from '../src/lib/siteswap.mjs';

test('sync feed splits reproduce the classics', () => {
	const cases = {
		'3p3p3.3p3p3': ['3b3c3', '3a33', '33a3'],           // the classic feed
		'3p3.3p3':     ['3b33c3', '3a333', '333a3'],        // 2-count feeds 4-counts
		'4p23.4p23':   ['4b234c23', '4a23423', '4234a23'],  // heights carry over
	};
	for (const [input, expected] of Object.entries(cases)) {
		const layers = input.split('.');
		const split = feedSplitSync(new LayeredSiteswap(layers, [2, 2]), 1);
		assert.equal(split, expected, input);
		const feed = new LayeredSiteswap(split, [2, 2, 2]);
		assert.is(feed.isValid(), true, input);
		assert.is(feed.nProps, 9, input); // plugs add a club per skipped pass pair
	}

	// splitting needs passes towards the split juggler
	assert.is(feedSplitSync(new LayeredSiteswap(['33', '33'], [2, 2]), 1), null);
});

test('four-handed feed splits', () => {
	// the seven club one-count feed is the split of the 4hsw one-count
	const oneCount = feedSplit4hsw(new Siteswap('7'));
	assert.equal(oneCount.layers, ['7c07b0', '07a00', '0007a']);
	assert.equal(oneCount.hands, ['Ar _ Al _', '_ Br _ _ _ Bl _ _', '_ _ _ Cr _ _ _ Cl']);

	// steady rhythm: the feedees fill their waiting beats with low selfs
	// (the feeder plays 867 towards alternating feedees, both feedees
	// juggle 2 3.5p 2)
	const feed867 = feedSplit4hsw(new Siteswap('867'));
	assert.equal(feed867.layers, ['807b060807c060', '040007a000400', '000400040007a']);

	// every split juggles (prop counts vary with the waiting selfs chosen)
	for (const s of ['774', '75', '86277', '966', '972']) {
		const result = feedSplit4hsw(new Siteswap(s));
		assert.ok(result !== null, s);
		const parsed = parseLayerHands(result.hands, 3, 3);
		assert.is(parsed.valid, true, s + ' hands');
		assert.equal(parsed.units, [2, 2, 2], s + ' units');
		const feed = new LayeredSiteswap(result.layers, parsed.units);
		assert.is(feed.isValid(), true, s);
		assert.is(ghostThrowConflicts(feed, parsed.layerLimbs), false, s);
		assert.ok(Number.isInteger(feed.nProps) && feed.nProps > 0, s + ' props');
	}
});

test('86277 feed falls back to block engagements and animates', () => {
	// the why not feed needs waiting selfs taller than the notation allows,
	// so it falls back to block engagements with idle waits; rotations
	// revisiting hands must pass the jif consistency check (regression)
	const result = feedSplit4hsw(new Siteswap('86277'));
	assert.ok(result !== null);
	const parsed = parseLayerHands(result.hands, 3, 3);
	const feed = new LayeredSiteswap(result.layers, parsed.units);
	assert.is(feed.isValid(), true);
	assert.is(feed.nProps, 6);
	const jif = feed.toJif({
		jugglers: [{}, {}, {}],
		limbs: parsed.limbs,
		layerLimbs: parsed.layerLimbs,
		props: [],
	});
	assert.ok(jif.throws && jif.throws.length > 0); // used to come out bare
});

test('repeated hands in a rotation parse with per-juggler units', () => {
	const parsed = parseLayerHands(['_ Cr _ Cl _ _ _ Cr _ _ _ Cl'], 1, 3);
	assert.is(parsed.valid, true);
	assert.equal(parsed.units, [2]); // two distinct hands, one juggler
});

function collect(params, limit = 200) {
	const out = [];
	for (const r of generateFeeds(params)) {
		if (r !== undefined)
			out.push(r);
		if (out.length >= limit)
			break;
	}
	return out;
}

test('feed wizard: feeder first', () => {
	// splitting 7 by hand: all compatible feedee pairs, including the
	// seven club one-count feed
	const feeds = collect({ feeder: '7' });
	assert.is(feeds.length, 13);
	assert.ok(feeds.some(f => f.feedeeB == '7a' && f.feedeeC == '7a'));

	// 876 offers the steady 867 feed among others
	const feeds876 = collect({ feeder: '876' });
	assert.ok(feeds876.some(f => f.feedeeB == '4 7a 4' && f.feedeeC == '4 4 7a'));
	for (const f of feeds876)
		assert.is(f.feeder, '8 7b 6 8 7c 6');
});

test('feed wizard: feedees first', () => {
	const feeds = collect({ feedeeB: '474', feedeeC: '447' });
	assert.ok(feeds.length > 0);
	assert.ok(feeds.some(f => f.feeder == '8 7b 6 8 7c 6'));
});

test('feed wizard: fully specified and impossible inputs', () => {
	// a complete valid feed round-trips as exactly one result
	const exact = collect({ feeder: '876', feedeeB: '474', feedeeC: '447' });
	assert.is(exact.length, 1);
	assert.equal(exact[0].layers, ['807b060807c060', '040007a000400', '000400040007a']);

	// feedees passing on colliding beats: no results
	assert.is(collect({ feeder: '7', feedeeB: '4', feedeeC: '4' }).length, 0);
	// nothing given: no results
	assert.is(collect({}).length, 0);
});

test.run();
