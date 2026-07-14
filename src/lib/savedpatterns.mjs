'use strict';

import { writable, get } from 'svelte/store';
import { browser } from '$app/environment';
import { encodeShare, decodeShare } from './sharecodec.mjs';
import { generateSyncCode, normalizeSyncCode, isSyncCode } from './words.mjs';

/*
 * saved patterns live in named lists, kept in browser local storage:
 *   { version: 2, lists: [{ id, name, patterns, createdAt, updatedAt }] }
 * every pattern: { id, name, url, display, createdAt, updatedAt }
 *
 * optional sync: a three word code names an account on the server
 * (POST /api/sync, a python cgi script in production). local changes
 * push the whole snapshot after a short debounce; signing in pulls and
 * merges by id, newest updatedAt wins.
 *
 * sharing needs no server at all: a list travels base64url encoded in
 * the url fragment of /list#... - the link is the data, read only by
 * construction.
 */

const STORAGE_KEY = 'savedPatterns';
const SYNC_CODE_KEY = 'savedPatternsSyncCode';
const LAST_LIST_KEY = 'savedPatternsLastList';
const API = '/api/sync';
const useLocalStorage = browser === true && 'localStorage' in window;

const now = () => new Date().toISOString();

function newId(prefix)
{
	return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function defaultList()
{
	return { id: newId('l'), name: 'My patterns', patterns: [], createdAt: now(), updatedAt: now() };
}

function load()
{
	if (!useLocalStorage)
		return [];
	try {
		const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
		if (Array.isArray(parsed)) // version 1 was a flat array of patterns
			return parsed.length ? [{ ...defaultList(), patterns: parsed }] : [];
		return Array.isArray(parsed.lists) ? parsed.lists : [];
	} catch (e) {
		return [];
	}
}

const savedLists = writable(load());
const syncCode = writable(useLocalStorage && localStorage.getItem(SYNC_CODE_KEY) || '');
const syncStatus = writable('');

let syncReady = false; // hold pushes back until the initial pull has merged
let pushTimer;

if (useLocalStorage) {
	savedLists.subscribe(lists => {
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 2, lists }));
		} catch (e) {
			// quota exceeded - keep the in-memory state
		}
		if (syncReady && get(syncCode))
			schedulePush();
	});
	// follow changes made in other tabs
	window.addEventListener('storage', e => {
		if (e.key == STORAGE_KEY)
			savedLists.set(load());
	});
	if (get(syncCode))
		pullAndMerge(get(syncCode)).finally(() => { syncReady = true; });
	else
		syncReady = true;
}

/* ------------------------------------------------- lists and patterns */

function lastListId(id)
{
	if (!useLocalStorage)
		return null;
	if (id !== undefined)
		localStorage.setItem(LAST_LIST_KEY, id);
	return localStorage.getItem(LAST_LIST_KEY);
}

function createList(name)
{
	const list = { ...defaultList(), name: name || 'New list' };
	savedLists.update(lists => [...lists, list]);
	return list;
}

function renameList(id, name)
{
	savedLists.update(lists => lists.map(list =>
		list.id == id ? { ...list, name, updatedAt: now() } : list));
}

function removeList(id)
{
	savedLists.update(lists => lists.filter(list => list.id != id));
}

function savePattern({ name, url, display }, listId)
{
	const entry = { id: newId('p'), name, url, display, createdAt: now(), updatedAt: now() };
	savedLists.update(lists => {
		if (!lists.length)
			lists = [defaultList()];
		const target = lists.find(list => list.id == (listId || lastListId())) || lists[0];
		lastListId(target.id);
		return lists.map(list => list.id == target.id
			? { ...list, patterns: [entry, ...list.patterns], updatedAt: now() }
			: list);
	});
	return entry;
}

function updatePattern(id, changes)
{
	savedLists.update(lists => lists.map(list =>
		list.patterns.some(entry => entry.id == id)
			? {
				...list,
				updatedAt: now(),
				patterns: list.patterns.map(entry => entry.id == id
					? { ...entry, ...changes, updatedAt: now() }
					: entry),
			}
			: list));
}

function removePattern(id)
{
	savedLists.update(lists => lists.map(list =>
		list.patterns.some(entry => entry.id == id)
			? { ...list, updatedAt: now(), patterns: list.patterns.filter(entry => entry.id != id) }
			: list));
}

function movePattern(id, toListId)
{
	savedLists.update(lists => {
		const found = findPattern(lists, entry => entry.id == id);
		if (!found || found.list.id == toListId || !lists.some(list => list.id == toListId))
			return lists;
		return lists.map(list => {
			if (list.id == found.list.id)
				return { ...list, updatedAt: now(), patterns: list.patterns.filter(entry => entry.id != id) };
			if (list.id == toListId)
				return { ...list, updatedAt: now(), patterns: [found.entry, ...list.patterns] };
			return list;
		});
	});
}

function findPattern(lists, test)
{
	for (const list of lists) {
		for (const entry of list.patterns) {
			if (test(entry))
				return { list, entry };
		}
	}
	return null;
}

/* ------------------------------------------------------ shared lists */

function listShareCode(list)
{
	return encodeShare({
		name: list.name,
		patterns: list.patterns.map(({ name, url, display }) => ({ name, url, display })),
	});
}

function decodeSharedList(code)
{
	const obj = decodeShare(code);
	if (!obj || typeof obj.name != 'string' || !Array.isArray(obj.patterns))
		return null;
	const patterns = obj.patterns
		.filter(p => p && typeof p.url == 'string' && p.url.startsWith('/')) // app-relative links only
		.map(p => ({ name: String(p.name || ''), url: p.url, display: String(p.display || '') }));
	return { name: obj.name, patterns };
}

function importList(shared)
{
	const list = {
		...defaultList(),
		name: shared.name || 'Shared list',
		patterns: shared.patterns.map(p => ({ ...p, id: newId('p'), createdAt: now(), updatedAt: now() })),
	};
	savedLists.update(lists => [...lists, list]);
	return list;
}

/* ---------------------------------------------------- json backups */

function exportJson()
{
	return JSON.stringify({ version: 2, lists: get(savedLists) }, null, '\t');
}

function sanitizePatterns(raw)
{
	return raw
		.filter(p => p && typeof p.url == 'string' && p.url.startsWith('/')) // app-relative links only
		.map(p => ({
			id: typeof p.id == 'string' ? p.id : newId('p'),
			name: String(p.name || ''),
			url: p.url,
			display: String(p.display || ''),
			createdAt: p.createdAt || now(),
			updatedAt: p.updatedAt || now(),
		}));
}

function sanitizeLists(raw)
{
	const lists = [];
	for (const item of raw) {
		if (!item || typeof item != 'object' || !Array.isArray(item.patterns))
			continue;
		lists.push({
			id: typeof item.id == 'string' ? item.id : newId('l'),
			name: String(item.name || 'Imported list'),
			patterns: sanitizePatterns(item.patterns),
			createdAt: item.createdAt || now(),
			updatedAt: item.updatedAt || now(),
		});
	}
	return lists;
}

// accepts our export format, a bare array of lists, or a version 1
// flat array of patterns; merges by id so importing a backup twice
// changes nothing
function importJson(text)
{
	let parsed;
	try {
		parsed = JSON.parse(text);
	} catch (e) {
		return { error: 'not valid json' };
	}
	let raw = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.lists) ? parsed.lists : []);
	if (raw.length && !raw.some(item => item && Array.isArray(item.patterns)))
		raw = [{ name: 'Imported patterns', patterns: raw }];
	const lists = sanitizeLists(raw);
	if (!lists.length || !lists.some(list => list.patterns.length))
		return { error: 'no patterns found in this file' };
	savedLists.update(local => mergeLists(lists, local));
	return {
		lists: lists.length,
		patterns: lists.reduce((n, list) => n + list.patterns.length, 0),
	};
}

/* -------------------------------------------------------------- sync */

async function api(body)
{
	const res = await fetch(API, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body),
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok)
		throw new Error(data.error || ('http ' + res.status));
	return data;
}

function schedulePush()
{
	clearTimeout(pushTimer);
	pushTimer = setTimeout(push, 1500);
}

async function push()
{
	const code = get(syncCode);
	if (!code)
		return;
	syncStatus.set('saving…');
	try {
		await api({ action: 'save', code, lists: get(savedLists) });
		syncStatus.set('synced');
	} catch (e) {
		syncStatus.set('sync failed: ' + e.message);
	}
}

// union by id, newer updatedAt wins - used once when signing in, after
// that the local snapshot simply overwrites the server copy
function mergeLists(remote, local)
{
	const byId = new Map();
	for (const list of [...remote, ...local]) {
		const seen = byId.get(list.id);
		if (!seen) {
			byId.set(list.id, { ...list, patterns: [...list.patterns] });
			continue;
		}
		const merged = (seen.updatedAt || '') >= (list.updatedAt || '') ? { ...seen } : { ...list };
		const patterns = new Map(seen.patterns.map(entry => [entry.id, entry]));
		for (const entry of list.patterns) {
			const known = patterns.get(entry.id);
			if (!known || (entry.updatedAt || '') > (known.updatedAt || ''))
				patterns.set(entry.id, entry);
		}
		merged.patterns = [...patterns.values()];
		byId.set(list.id, merged);
	}
	return [...byId.values()];
}

async function pullAndMerge(code)
{
	syncStatus.set('syncing…');
	try {
		const remote = await api({ action: 'fetch', code });
		savedLists.set(mergeLists(Array.isArray(remote.lists) ? remote.lists : [], get(savedLists)));
		syncStatus.set('synced');
		return true;
	} catch (e) {
		syncStatus.set('sync failed: ' + e.message);
		return false;
	}
}

async function createSyncAccount()
{
	syncStatus.set('creating…');
	for (let tries = 0; tries < 5; tries++) {
		const code = generateSyncCode();
		try {
			await api({ action: 'create', code, lists: get(savedLists) });
			syncCode.set(code);
			localStorage.setItem(SYNC_CODE_KEY, code);
			syncReady = true;
			syncStatus.set('synced');
			return code;
		} catch (e) {
			if (e.message != 'code taken') {
				syncStatus.set('sync failed: ' + e.message);
				return null;
			}
		}
	}
	syncStatus.set('sync failed: could not find a free code');
	return null;
}

async function signIn(input)
{
	const code = normalizeSyncCode(input);
	if (!isSyncCode(code)) {
		syncStatus.set('a sync code is three words, like mellow-crimson-cascade');
		return false;
	}
	if (!await pullAndMerge(code))
		return false;
	syncCode.set(code);
	localStorage.setItem(SYNC_CODE_KEY, code);
	syncReady = true;
	schedulePush();
	return true;
}

function signOut()
{
	clearTimeout(pushTimer);
	syncCode.set('');
	if (useLocalStorage)
		localStorage.removeItem(SYNC_CODE_KEY);
	syncStatus.set('');
}

export {
	savedLists,
	syncCode,
	syncStatus,
	createList,
	renameList,
	removeList,
	savePattern,
	updatePattern,
	removePattern,
	movePattern,
	findPattern,
	listShareCode,
	decodeSharedList,
	importList,
	exportJson,
	importJson,
	createSyncAccount,
	signIn,
	signOut,
};
