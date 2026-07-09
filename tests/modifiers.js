import { test } from 'uvu';
import * as assert from 'uvu/assert';
import Siteswap from '../src/lib/siteswap.mjs';

test('prechacThis: one throw plus/minus a period', () => {
	const up = new Siteswap('86277').prechacThis(0, 1);
	assert.is(up.toString(), 'd6277');
	assert.is(up.isValid(), true);
	assert.is(up.nProps, 7);

	const down = new Siteswap('86277').prechacThis(0, -1);
	assert.is(down.toString(), '36277');
	assert.is(down.isValid(), true);
	assert.is(down.nProps, 5);

	assert.is(new Siteswap('86277').prechacThis(2, -1), null); // 2 - 5 < 0

	// solo: cascade plus a ball
	assert.is(new Siteswap('3').prechacThis(0, 1).toString(), '4');
});

test('swapThrows: exchange landing sites', () => {
	const swapped = new Siteswap('86277').swapThrows(0, 2);
	assert.is(swapped.toString(), '46677');
	assert.is(swapped.isValid(), true);
	assert.is(swapped.nProps, 6);

	assert.is(new Siteswap('531').swapThrows(0, 2).toString(), '333');
	assert.is(new Siteswap('504').swapThrows(1, 2), null); // negative height
	assert.is(new Siteswap('531').swapThrows(1, 1), null); // same throw
});

test('localPositions: juggler-local reading order', () => {
	// symmetric pattern: a single local row visiting every position
	const why = new Siteswap('86277');
	assert.equal(why.localPositions(2), [[0, 2, 4, 1, 3]]);
	// solo: identity
	assert.equal(new Siteswap('531').localPositions(1), [[0, 1, 2]]);
	// non-coprime: one row per distinct juggler sequence
	assert.equal(new Siteswap('86277786').localPositions(2), [[0, 2, 4, 6], [1, 3, 5, 7]]);
});

test.run();
