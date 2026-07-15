import { defaults, hands2limbs, limbs2hands } from '$lib/passist.mjs';
import { dottedLayerString } from '$lib/layeredsiteswap.mjs';

// same parsing as the classic route, so mobile and classic urls are interchangeable
export async function load({ url, params }) {
	let nJugglers = parseInt(url.searchParams.get('jugglers')) || defaults.nJugglers;
	const siteswapInputs = (params.siteswap == '-' ? '' : params.siteswap).split('.');

	const handsInputs = (url.searchParams.get('hands') || '').split('.').map(handsInput => {
		if ((handsInput || '').includes('_'))
			return handsInput.replace(/[^a-zA-Z_]+/g, ' ').trim();
		const limbs = hands2limbs(handsInput, nJugglers);
		return limbs ? limbs2hands(limbs) : (handsInput || '');
	});
	while (handsInputs.length < siteswapInputs.length)
		handsInputs.push('');
	handsInputs.length = siteswapInputs.length;

	const dottedInputs = siteswapInputs.map((s, k) => dottedLayerString(s, handsInputs[k]));
	return { siteswapInputs: dottedInputs, nJugglers, handsInputs };
}
