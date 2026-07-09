import { test } from 'uvu';
import * as assert from 'uvu/assert';
import { generatePrechac, prechacToString, prechacToPassist } from '../src/lib/prechac.mjs';
import Siteswap from '../src/lib/siteswap.mjs';
import LayeredSiteswap from '../src/lib/layeredsiteswap.mjs';

function gen(params) {
	return Array.from(generatePrechac(params)).filter(x => x !== undefined);
}

test('classic seven club patterns, period two', () => {
	const result = gen({ nJugglers: 2, nObjects: 7, period: 2, maxThrow: 4, passesMin: 1 });
	assert.equal(result.map(r => r.prechac).sort(), ['4 3p', '4p 3']);
	assert.equal(result.map(r => r.passist).sort(), ['43p.3p4', '4p3.34p']);
});

test('classic seven club patterns, period three', () => {
	const result = gen({ nJugglers: 2, nObjects: 7, period: 3, maxThrow: 4.5, passesMin: 1 });
	const byPrechac = Object.fromEntries(result.map(r => [r.prechac, r.passist]));
	assert.is(byPrechac['4.5p 3 3'], '966');
	assert.is(byPrechac['4 3.5p 3'], '867');
	assert.is(byPrechac['4 4 2.5p'], '858');
});

test('three jugglers include the wild example', () => {
	const result = gen({ nJugglers: 3, nObjects: 10, period: 3, maxThrow: 4, passesMin: 1 });
	const byPrechac = Object.fromEntries(result.map(r => [r.prechac, r.passist]));
	assert.is(byPrechac['3p2 3p2 4'], '3c3c4.43a3a.3b43b');
});

test('solo mode generates plain siteswaps', () => {
	const result = gen({ nJugglers: 1, nObjects: 3, period: 3, maxThrow: 5 });
	assert.ok(result.map(r => r.passist).includes('531'));
});

test('every result is valid in its passist representation', () => {
	for (const params of [
		{ nJugglers: 2, nObjects: 6, period: 4, maxThrow: 4, passesMin: 1 },
		{ nJugglers: 2, nObjects: 7, period: 5, maxThrow: 4, passesMin: 1 },
		{ nJugglers: 3, nObjects: 9, period: 2, maxThrow: 4, passesMin: 1 },
	]) {
		for (const r of gen(params)) {
			if (r.passist === null)
				continue;
			if (r.passist.includes('.')) {
				const ls = new LayeredSiteswap(r.passist, new Array(params.nJugglers).fill(2));
				assert.is(ls.isValid(), true, r.prechac + ' -> ' + r.passist);
				assert.is(ls.nProps, params.nObjects, r.prechac + ' props');
			} else {
				const ss = new Siteswap(r.passist);
				assert.is(ss.isValid(), true, r.prechac + ' -> ' + r.passist);
				assert.is(ss.nProps, params.nObjects, r.prechac + ' props');
			}
		}
	}
});

test('passes bounds are respected', () => {
	for (const r of gen({ nJugglers: 2, nObjects: 6, period: 3, maxThrow: 4, passesMin: 2, passesMax: 2 }))
		assert.is(r.throws.filter(t => t.index).length, 2, r.prechac);
	assert.is(gen({ nJugglers: 2, nObjects: 7, period: 2, maxThrow: 4, passesMin: 0, passesMax: 0 }).length, 0);
});

test.run();
