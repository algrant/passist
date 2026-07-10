import { feedKeys } from '$lib/passist.mjs';

export function load({ url }) {
	const props = {};

	// naming any juggler means the absent ones are to be generated
	const anyJuggler = ['feeder', 'feedee'].some(urlKey => url.searchParams.get(urlKey));

	for (const [key, urlKey] of Object.entries(feedKeys)) {
		const val = url.searchParams.get(urlKey)
		if (val) {
			if (key == 'maxResults') {
				const valInt = parseInt(val);
				if (!isNaN(valInt))
					props[key] = valInt;
			} else {
				props[key] = val;
			}
		} else if (anyJuggler && key != 'maxResults') {
			props[key] = '';
		}
	}

	return props;
}
