'use strict';

/*
 * shared lists travel inside the url fragment as base64url encoded
 * json - the link is the data, nothing is hosted anywhere
 */

function encodeShare(obj)
{
	const bytes = new TextEncoder().encode(JSON.stringify(obj));
	let bin = '';
	for (const b of bytes)
		bin += String.fromCharCode(b);
	const b64 = typeof btoa == 'function' ? btoa(bin) : Buffer.from(bin, 'binary').toString('base64');
	return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeShare(code)
{
	try {
		const b64 = String(code || '').replace(/-/g, '+').replace(/_/g, '/');
		const bin = typeof atob == 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
		const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
		const obj = JSON.parse(new TextDecoder().decode(bytes));
		return obj && typeof obj == 'object' ? obj : null;
	} catch (e) {
		return null;
	}
}

export {
	encodeShare,
	decodeShare,
};
