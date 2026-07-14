import { test } from 'uvu';
import * as assert from 'uvu/assert';
import patternInfo from '../src/lib/patterninfo.mjs';

test('pattern info derives kind, props and jugglers from saved urls', () => {
	assert.equal(patternInfo('/siteswap/645?jugglers=1'),
		{ jugglers: 1, props: 5, sync: false, kind: 'solo' });
	assert.equal(patternInfo('/siteswap/645'),
		{ jugglers: 1, props: 5, sync: false, kind: 'solo' });

	assert.equal(patternInfo('/siteswap/86277?jugglers=2'),
		{ jugglers: 2, props: 6, sync: false, kind: 'passing' });

	// the wizard's two count feed: three jugglers, ghost hands
	const feed = patternInfo('/siteswap/7b07c0.07a06.0607a?jugglers=3&hands=Ar-_-Al-_._-Br-_-Bl._-Cr-_-Cl');
	assert.equal(feed, { jugglers: 3, props: 10, sync: true, kind: 'feed' });

	// layered two person pattern: sync passing, not a feed
	// (each juggler runs a six prop sync pattern, crossers pass)
	const sync = patternInfo('/siteswap/6x6.6x6?jugglers=2&hands=Ar-Al.Br-Bl');
	assert.is(sync.kind, 'passing');
	assert.is(sync.sync, true);
	assert.is(sync.props, 12);
});

test('pattern info returns null for junk', () => {
	assert.is(patternInfo('/siteswap/543?jugglers=2'), null); // invalid pattern (5 and 4 collide)
	assert.is(patternInfo('/feed?feeder=77'), null);        // not a siteswap link
	assert.is(patternInfo(''), null);
	assert.is(patternInfo('https://evil.example/siteswap/3'), null);
});

test.run();
