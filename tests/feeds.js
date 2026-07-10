import { test } from 'uvu';
import * as assert from 'uvu/assert';
import { feedSplitSync, generateFeeds } from '../src/lib/feeds.mjs';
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
	for (const r of generateFeeds(params)) {
		if (r !== undefined)
			out.push(r);
		if (out.length >= limit)
			break;
	}
	return out;
}

test('feed wizard: everybody at the same tempo', () => {
	const feeds = collect({ feeder: '7' });
	assert.ok(feeds.length > 0);
	// the most natural completion comes first: the classic one count feed
	// with both feedees juggling a two count
	assert.is(feeds[0].feeder, '7b 7c');
	assert.is(feeds[0].feedeeB, '7a 6');
	assert.is(feeds[0].feedeeC, '6 7a');
	// unison ghost hands, both feedees on every odd beat
	assert.equal(feeds[0].hands, ['Ar _ Al _', '_ Br _ Bl', '_ Cr _ Cl']);
	// every result engages both feedees
	for (const f of feeds) {
		assert.ok(f.feeder.includes('b') && f.feeder.includes('c'), f.feeder);
		assert.ok(f.feedeeB.includes('a') && f.feedeeC.includes('a'));
	}
});

test('feed wizard: feedees first', () => {
	const feeds = collect({ feedeeB: '76', feedeeC: '67' });
	assert.ok(feeds.some(f => f.feeder == '7b 7c'));
});

test('feed wizard: all results juggle', () => {
	for (const f of collect({ feeder: '876' }, 40)) {
		const parsed = parseLayerHands(f.hands, 3, 3);
		assert.is(parsed.valid, true);
		const feed = new LayeredSiteswap(f.layers, parsed.units);
		assert.is(feed.isValid(), true, f.feeder + ' | ' + f.feedeeB + ' | ' + f.feedeeC);
		assert.is(ghostThrowConflicts(feed, parsed.layerLimbs), false);
	}
});

test('feed wizard: degenerate inputs give nothing', () => {
	assert.is(collect({}).length, 0);
	assert.is(collect({ feeder: '6' }).length, 0);           // no passes at all
	assert.is(collect({ feeder: '7', feedeeB: '4', feedeeC: '4' }).length, 0); // nobody passes back
});

test.run();
