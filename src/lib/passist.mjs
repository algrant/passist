import { browser, dev } from '$app/environment';

const defaults = {
	siteswap: '86277',
	nJugglers: 2,
	propType: 'club',
	jugglingSpeed: 2.8,
	animationSpeed: 0.8,
	siteswapGeneratorParams: {
		nProps: 7,
		period: 5,
		maxThrow: 10,
		minThrow: 2,
		nJugglers: 2,
		nLayers: 1,
		symmetric: false,
		include: '',
		exclude: '3 5',
	},
};

const useLocalStorage = browser === true && 'localStorage' in window;

function U(path, query)
{
	const queryPart = Object.entries(query).map(
		([key, val]) => `${key}=${encodeURIComponent(val)}`
	).join('&');
	return path + (queryPart ? '?' + queryPart : '');
}

// layered (sync) patterns have one siteswap/hands input per layer, joined with '.'
function siteswapLayers(siteswapInput)
{
	if (Array.isArray(siteswapInput))
		return siteswapInput.map(s => String(s));
	return (typeof siteswapInput === 'string') ? siteswapInput.split('.') : null;
}

function siteswapUrl(p)
{
	const query = {
		jugglers: p.nJugglers,
	};
	if (p.fullscreen)
		query.fullscreen = 1;

	const handsLayers = Array.isArray(p.handsInput) ? p.handsInput : [p.handsInput];
	if (handsLayers.some(hands => hands))
		query.hands = handsLayers.map(hands => (hands || '').replace(/[^a-z_]+/gi, '-')).join('.');

	const layers = siteswapLayers(p.siteswapInput);
	// dots are display sugar for ghost beat zeros, urls use 0s
	const path = layers === null ? '' :
		(layers.map(s => s.replace(/\./g, '0').replace(/[^0-9a-zA-Z]+/g, '')).join('.').replace(/^\.+$/, '') || '-');
	return U('/siteswap/' + path, query);
}

function siteswapAlternativesUrl(p)
{
	return siteswapUrl(p).replace('/siteswap/', '/siteswap-alternatives/');
}

const siteswapGeneratorKeys = {
		nProps: 'props',
		period: 'period',
		maxThrow: 'max_throw',
		minThrow: 'min_throw',
		nJugglers: 'jugglers',
		nLayers: 'layers',
		symmetric: 'symmetric',
		include: 'include',
		exclude: 'exclude',
};

function siteswapGeneratorUrl(p)
{
	const urlParams = {};
	for (const [key, urlKey] of Object.entries(siteswapGeneratorKeys)) {
		if (p.hasOwnProperty(key))
			urlParams[urlKey] = p[key];
	}
	return U('/siteswap-generator', urlParams);
}

const prechacDefaults = {
	nJugglers: 2,
	objects: '7',
	lengths: '3',
	maxThrow: 4.5,
	passesMin: 1,
	passesMax: 8,
	maxResults: 42,
};

// url keys as prechacthis used them
const prechacKeys = {
		nJugglers: 'persons',
		objects: 'objects',
		lengths: 'lengths',
		maxThrow: 'max',
		passesMin: 'passesmin',
		passesMax: 'passesmax',
		maxResults: 'results',
};

function prechacUrl(p)
{
	const urlParams = {};
	for (const [key, urlKey] of Object.entries(prechacKeys)) {
		if (p.hasOwnProperty(key))
			urlParams[urlKey] = p[key];
	}
	return U('/prechac', urlParams);
}

const feedDefaults = {
	feeder: '876',
	feedee: '',
	maxResults: 42,
};

const feedKeys = {
		feeder: 'feeder',
		feedee: 'feedee',
		maxResults: 'results',
};

function feedUrl(p)
{
	const urlParams = {};
	for (const [key, urlKey] of Object.entries(feedKeys)) {
		if (p.hasOwnProperty(key))
			urlParams[urlKey] = p[key];
	}
	return U('/feed', urlParams);
}

function jugglerName(i)
{
	return String.fromCharCode(65 + i);
}

function hands2limbs(hands, nJugglers)
{
	if (!hands)
		return false;

	hands = hands.replace(/[^a-z]/gi, '').toUpperCase();
	if ((hands.length % 2) || !hands.match(/^(.(R|L))*$/i))
		return false;

	const limbs = [];
	const seen = {};
	for (let i = 0; i < hands.length / 2; i++) {
		const def = hands.slice(i * 2, i * 2 + 2);
		if (seen[def])
			return false;
		seen[def] = true;
		const juggler = def.charCodeAt(0) - 65;
		if (juggler >= nJugglers)
			return false;

		limbs.push({
			juggler,
			type: {R:'right', L:'left'}[def[1]] + ' hand',
		});
	}
	return limbs;
}

function limbs2hands(limbs)
{
	return limbs
		.map(limb => jugglerName(limb.juggler) + limb.type[0])
		.join(' ');
}

function defaultLimbs(n)
{
	const result = [];
	for (let i = 0; i < 2 * n; i++) {
		const juggler = i % n;

		// alternating right and left for an odd number of jugglers makes the patterns more symmetric (Co Stuifbergen)
		const right = (n % 2) ? !(i % 2) : i < n;
		result.push({
			juggler,
			type: (right ? 'right' : 'left') + ' hand',
		});
	}
	return result;
}

const servertype = import.meta.env.VITE_SERVERTYPE || (dev ? 'dev' : '');

const jifdev = servertype == 'dev' || servertype == 'alpha';

const baseUrl = dev ? '' :
                'https://'
                 + (import.meta.env.VITE_SERVERTYPE ? import.meta.env.VITE_SERVERTYPE + '.' : '')
                 + 'passist.org';

export {
	defaults,
	useLocalStorage,
	siteswapUrl,
	siteswapAlternativesUrl,
	siteswapGeneratorKeys,
	siteswapGeneratorUrl,
	prechacDefaults,
	prechacKeys,
	prechacUrl,
	feedDefaults,
	feedKeys,
	feedUrl,
	jugglerName,
	hands2limbs,
	limbs2hands,
	defaultLimbs,
	servertype,
	jifdev,
	baseUrl,
	U,
};
