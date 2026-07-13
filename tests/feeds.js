import { test } from 'uvu';
import * as assert from 'uvu/assert';
import { feedSplitSync, generateSharedFeeds, feedStructure, arrangeFeedJugglers } from '../src/lib/feeds.mjs';
import LayeredSiteswap, { parseLayerHands, ghostThrowConflicts } from '../src/lib/layeredsiteswap.mjs';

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
		assert.is(feed.nProps, 9, input);
	}

	// splitting needs passes towards the split juggler
	assert.is(feedSplitSync(new LayeredSiteswap(['33', '33'], [2, 2]), 1), null);
});

function collect(params, limit = 300) {
	const out = [];
	let pulls = 0;
	for (const r of generateSharedFeeds(params)) {
		pulls++;
		if (r !== undefined)
			out.push(r);
		if (out.length >= limit || pulls > 500000)
			break;
	}
	return out;
}

test('shared feeds: feeder stage', () => {
	assert.equal(collect({ feeder: '7', feedersOnly: true }).map(r => r.feeder), ['7b 7c']);

	// 677: round robin, alternating and double serving - lopsided
	// distributions cannot host a shared feedee pattern
	const feeders677 = collect({ feeder: '677', feedersOnly: true }).map(r => r.feeder).sort();
	assert.equal(feeders677, ['6 7b 7b 6 7c 7c', '6 7b 7c', '6 7b 7c 6 7c 7b']);
});

test('shared feeds: feedee stage', () => {
	const feeds = collect({ feeder: '7', lockFeeder: '7b 7c' });
	const feedees = feeds.map(r => r.feedee);
	assert.ok(feedees.includes('7a 6')); // the classic two count
	assert.ok(feedees.includes('4 7a'));
	for (const r of feeds)
		assert.is(r.feeder, '7b 7c');
});

test('shared feeds: feedees given, feeder generated', () => {
	const feeds = collect({ feedee: '76', feedersOnly: true });
	assert.ok(feeds.some(r => r.feeder == '7b 7c'));
	for (const r of feeds)
		assert.is(r.feedee, '7a 6');
});

test('shared feeds: feedee-first wizard stages', () => {
	// stage one: the given feedees read as exactly one pattern
	assert.equal(collect({ feedee: '76', feedeesOnly: true }).map(r => r.feedee), ['7a 6']);

	// stage two: feeders locked to that feedee pattern
	const feeds = collect({ feedee: '76', lockFeedee: '7a 6' });
	assert.ok(feeds.some(r => r.feeder == '7b 7c'));
	for (const r of feeds)
		assert.is(r.feedee, '7a 6');
});

test('shared feeds: every result juggles', () => {
	for (const r of collect({ feeder: '876' }, 40)) {
		const parsed = parseLayerHands(r.hands, 3, 3);
		assert.is(parsed.valid, true);
		const feed = new LayeredSiteswap(r.layers, parsed.units);
		assert.is(feed.isValid(), true, r.feeder + ' | ' + r.feedee);
		assert.is(ghostThrowConflicts(feed, parsed.layerLimbs), false);
	}
});

test('feed structure: hub juggler found, feedees arranged in a line', () => {
	const limbs = [{ juggler: 0 }, { juggler: 1 }, { juggler: 2 }];
	const feedJif = {
		jugglers: [{}, {}, {}],
		limbs,
		throws: [
			{ from: 0, to: 1 }, { from: 1, to: 0 },
			{ from: 0, to: 2 }, { from: 2, to: 0 },
			{ from: 1, to: 1 },
		],
	};
	assert.equal(feedStructure(feedJif), { feeder: 0, feedees: [1, 2] });

	assert.is(arrangeFeedJugglers(feedJif), true);
	const [a, b, c] = feedJif.jugglers.map(j => j.position);
	assert.ok(a[2] < 0);                     // the feeder across from the feedees
	assert.is(b[2], c[2]);                   // the feedees share a line
	assert.ok(b[2] > 0);
	assert.is(b[0], -c[0]);                  // shoulder to shoulder around the middle
	assert.equal(feedJif.jugglers[1].lookAt, feedJif.jugglers[0].position);

	// a triangle of passes has no feeder
	const triangle = {
		jugglers: [{}, {}, {}],
		limbs,
		throws: [{ from: 0, to: 1 }, { from: 1, to: 2 }, { from: 2, to: 0 }],
	};
	assert.is(feedStructure(triangle), null);

	// two jugglers passing, one idling: no feed either
	const idler = {
		jugglers: [{}, {}, {}],
		limbs,
		throws: [{ from: 0, to: 1 }, { from: 1, to: 0 }, { from: 2, to: 2 }],
	};
	assert.is(feedStructure(idler), null);
});

test('shared feeds: degenerate inputs give nothing', () => {
	assert.is(collect({}).length, 0);
	assert.is(collect({ feeder: '6' }).length, 0);  // no passes at all
	assert.is(collect({ feeder: '7', feedee: '4' }).length, 0); // nobody passes back
});

test.run();
