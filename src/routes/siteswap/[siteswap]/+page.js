import { defaults, hands2limbs, limbs2hands } from '$lib/passist.mjs';
import { dottedLayerString } from '$lib/layeredsiteswap.mjs';

export async function load({ url, params }) {
	let nJugglers = parseInt(url.searchParams.get('jugglers'));
	if (!nJugglers)
		nJugglers = defaults.nJugglers;
	// layered (sync) patterns have one siteswap/hands input per layer, joined with '.'
	const siteswapInputs = (params.siteswap == '-' ? '' : params.siteswap).split('.');

	const handsInputs = (url.searchParams.get('hands') || '').split('.').map(handsInput => {
		// ghost slots ('_') are not vanilla hands, keep them verbatim
		if ((handsInput || '').includes('_'))
			return handsInput.replace(/[^a-zA-Z_]+/g, ' ').trim();
		const limbs = hands2limbs(handsInput, nJugglers);
		return limbs ? limbs2hands(limbs) : (handsInput || '');
	});
	while (handsInputs.length < siteswapInputs.length)
		handsInputs.push('');
	handsInputs.length = siteswapInputs.length;

	// ghost beat zeros show as dots in the inputs
	const dottedInputs = siteswapInputs.map((s, k) => dottedLayerString(s, handsInputs[k]));

	return {
		siteswapInputs: dottedInputs,
		nJugglers,
		handsInputs,
		fullscreen: parseInt(url.searchParams.get('fullscreen')),
	};
}
