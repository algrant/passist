import { test } from 'uvu';
import * as assert from 'uvu/assert';
import { feedSplitSync, feedSplit4hsw } from '../src/lib/feeds.mjs';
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
	assert.equal(oneCount.layers, ['7c07b07c07b0', '07a0007a00', '0007a0007a']);
	assert.equal(oneCount.hands, ['Ar _ Al _', '_ Br _ _ _ Bl _ _', '_ _ _ Cr _ _ _ Cl']);

	// feedees idle instead of plugging: the feed keeps the two person prop count
	for (const s of ['774', '75', '86277', '966', '972']) {
		const result = feedSplit4hsw(new Siteswap(s));
		assert.ok(result !== null, s);
		const parsed = parseLayerHands(result.hands, 3, 3);
		assert.is(parsed.valid, true, s + ' hands');
		assert.equal(parsed.units, [2, 2, 2], s + ' units');
		const feed = new LayeredSiteswap(result.layers, parsed.units);
		assert.is(feed.isValid(), true, s);
		assert.is(ghostThrowConflicts(feed, parsed.layerLimbs), false, s);
		assert.is(feed.nProps, new Siteswap(s).nProps, s + ' props');
	}
});

test('repeated hands in a rotation parse with per-juggler units', () => {
	const parsed = parseLayerHands(['_ Cr _ Cl _ _ _ Cr _ _ _ Cl'], 1, 3);
	assert.is(parsed.valid, true);
	assert.equal(parsed.units, [2]); // two distinct hands, one juggler
});

test.run();
