import node from '@sveltejs/adapter-node';
import staticAdapter from '@sveltejs/adapter-static';

// PASSIST_STATIC=1 builds a static spa (e.g. for dreamhost, where the
// sync api runs as a cgi script instead - see deploy/dreamhost/)
const adapter = process.env.PASSIST_STATIC
	? staticAdapter({ fallback: 'index.html', strict: false })
	: node();

export default {
	kit: {
		adapter,
	},
};
