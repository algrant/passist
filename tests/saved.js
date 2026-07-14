import { test } from 'uvu';
import * as assert from 'uvu/assert';
import { WORDS, generateSyncCode, normalizeSyncCode, isSyncCode } from '../src/lib/words.mjs';
import { encodeShare, decodeShare } from '../src/lib/sharecodec.mjs';

test('sync code words are plentiful, unique and lowercase', () => {
	assert.ok(WORDS.length >= 300, 'at least 300 words, got ' + WORDS.length);
	assert.is(new Set(WORDS).size, WORDS.length, 'no duplicates');
	for (const word of WORDS)
		assert.ok(/^[a-z]+$/.test(word), word);
});

test('sync codes generate, normalize and validate', () => {
	for (let i = 0; i < 20; i++) {
		const code = generateSyncCode();
		assert.ok(isSyncCode(code), code);
	}
	assert.is(normalizeSyncCode('  Mellow Crimson CASCADE '), 'mellow-crimson-cascade');
	assert.ok(isSyncCode('mellow-crimson-cascade'));
	assert.not.ok(isSyncCode('two-words'));
	assert.not.ok(isSyncCode('has-4-digits'));
	assert.not.ok(isSyncCode(''));
});

test('share codec roundtrips lists and rejects junk', () => {
	const list = {
		name: 'Füttern & feeds ★',
		patterns: [
			{ name: 'two count feed', url: '/siteswap/7b07c0.07a06.0607a?jugglers=3', display: '7b07c0 | 07a06 | 0607a · 3 jugglers' },
		],
	};
	const code = encodeShare(list);
	assert.ok(/^[A-Za-z0-9_-]+$/.test(code), 'url-safe without escaping');
	assert.equal(decodeShare(code), list);

	assert.is(decodeShare('not!base64@@@'), null);
	assert.is(decodeShare(''), null);
});

test.run();
