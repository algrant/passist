import { prechacKeys } from '$lib/passist.mjs';

export function load({ url }) {
	const props = {};

	// get props from url searchParams (numbers except the list fields)
	for (const [key, urlKey] of Object.entries(prechacKeys)) {
		const val = url.searchParams.get(urlKey)
		if (val) {
			if (['objects', 'lengths'].includes(key)) {
				props[key] = val;
			} else {
				const valFloat = parseFloat(val);
				if (!isNaN(valFloat))
					props[key] = valFloat;
			}
		}
	}

	return props;
}
