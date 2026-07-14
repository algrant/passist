import { sveltekit } from '@sveltejs/kit/vite';

/** @type {import('vite').UserConfig} */
const config = {
	plugins: [sveltekit()],
	server: {
		proxy: {
			// saved-patterns sync backend; run it locally with
			// PASSIST_SYNC_DIR=/tmp/passist-sync python3 deploy/dreamhost/serve-cgi.py
			'/api/sync': {
				target: 'http://127.0.0.1:8199',
				rewrite: () => '/',
			},
		},
	},
};

export default config;
