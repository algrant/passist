'use strict';

import { writable, derived, get } from 'svelte/store';
import { browser } from '$app/environment';
import { encodeShare, decodeShare } from './sharecodec.mjs';
import { generateSyncCode, normalizeSyncCode, isSyncCode } from './words.mjs';

/*
 * two separate ideas:
 *  - saved patterns: one flat pool of everything worth keeping
 *      { id, name, url, display, tags, notes, createdAt, updatedAt }
 *  - lists: named selections of pool patterns for a purpose (a jam
 *      night, a workshop): { id, name, patternIds, createdAt, updatedAt }
 *
 * both live under one local storage key as { version: 3, patterns,
 * lists }. optional sync pushes that snapshot to the server (a three
 * word code names the account); sharing a list needs no server: a
 * snapshot travels base64url encoded in the /list#... url fragment.
 *
 * deletions leave tombstones ({ id, deleted: true, updatedAt }) so
 * they win the union merges used by sync and the cross tab storage
 * listener - without them a deleted pattern resurrects from any older
 * copy (another tab, the server before the next push). the app only
 * ever sees live entries through the derived stores; tombstones prune
 * themselves after 90 days.
 */

const STORAGE_KEY = 'savedPatterns';
const SYNC_CODE_KEY = 'savedPatternsSyncCode';
const API = '/api/sync';
const TOMBSTONE_DAYS = 90;
const useLocalStorage = browser === true && 'localStorage' in window;

const now = () => new Date().toISOString();

function newId(prefix)
{
	return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function pruneTombstones(items)
{
	const cutoff = Date.now() - TOMBSTONE_DAYS * 24 * 3600 * 1000;
	return items.filter(item => !item.deleted
		|| (Date.parse(item.updatedAt || '') || 0) > cutoff);
}

function load()
{
	if (!useLocalStorage)
		return { patterns: [], lists: [] };
	try {
		const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
		if (Array.isArray(parsed)) // version 1: a flat array of patterns
			return { patterns: parsed, lists: [] };
		if (Array.isArray(parsed.patterns)) // version 3
			return {
				patterns: pruneTombstones(parsed.patterns),
				lists: pruneTombstones(Array.isArray(parsed.lists) ? parsed.lists : []),
			};
		if (Array.isArray(parsed.lists)) {
			// version 2 kept patterns inside lists: flatten into the pool,
			// several lists survive as references
			const patterns = parsed.lists.flatMap(list => list.patterns || []);
			const lists = parsed.lists.length > 1
				? parsed.lists.map(list => ({
					id: list.id,
					name: list.name,
					patternIds: (list.patterns || []).map(entry => entry.id),
					createdAt: list.createdAt || now(),
					updatedAt: list.updatedAt || now(),
				}))
				: [];
			return { patterns, lists };
		}
	} catch (e) {
		// fall through
	}
	return { patterns: [], lists: [] };
}

const loaded = load();
const patternsRaw = writable(loaded.patterns);
const listsRaw = writable(loaded.lists);

// what the app sees: live entries only, tombstones stay internal
const savedPatterns = derived(patternsRaw, items => items.filter(item => !item.deleted));
const savedLists = derived(listsRaw, items => items.filter(item => !item.deleted));

const syncCode = writable(useLocalStorage && localStorage.getItem(SYNC_CODE_KEY) || '');
const syncStatus = writable('');

let syncReady = false; // hold pushes back until the initial pull has merged
let pushTimer;

function persist()
{
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify({
			version: 3,
			patterns: get(patternsRaw),
			lists: get(listsRaw),
		}));
	} catch (e) {
		// quota exceeded - keep the in-memory state
	}
}

if (useLocalStorage) {
	for (const store of [patternsRaw, listsRaw]) {
		store.subscribe(() => {
			persist();
			if (syncReady && get(syncCode))
				schedulePush();
		});
	}
	// follow changes made in other tabs - merged, not overwritten, so a
	// stale tab running old code can never wipe this one's state
	window.addEventListener('storage', e => {
		if (e.key == STORAGE_KEY) {
			const data = load();
			patternsRaw.set(mergeById(data.patterns, get(patternsRaw)));
			listsRaw.set(mergeById(data.lists, get(listsRaw)));
		}
	});
	if (get(syncCode))
		pullAndMerge(get(syncCode)).finally(() => { syncReady = true; });
	else
		syncReady = true;
}

/* ----------------------------------------------------- pool patterns */

function savePattern({ name, url, display, tags, notes })
{
	const entry = {
		id: newId('p'), name, url, display,
		tags: tags || [],
		notes: notes || '',
		createdAt: now(), updatedAt: now(),
	};
	patternsRaw.update(patterns => [entry, ...patterns]);
	return entry;
}

function updatePattern(id, changes)
{
	patternsRaw.update(patterns => patterns.map(entry =>
		entry.id == id && !entry.deleted
			? { ...entry, ...changes, updatedAt: now() }
			: entry));
}

function removePattern(id)
{
	patternsRaw.update(patterns => patterns.map(entry =>
		entry.id == id ? { id, deleted: true, updatedAt: now() } : entry));
	listsRaw.update(lists => lists.map(list =>
		!list.deleted && list.patternIds.includes(id)
			? { ...list, patternIds: list.patternIds.filter(x => x != id), updatedAt: now() }
			: list));
}

/* -------------------------------------------------------------- lists */

function createList(name)
{
	const list = { id: newId('l'), name: name || 'New list', patternIds: [], createdAt: now(), updatedAt: now() };
	listsRaw.update(lists => [...lists, list]);
	return list;
}

function renameList(id, name)
{
	listsRaw.update(lists => lists.map(list =>
		list.id == id && !list.deleted ? { ...list, name, updatedAt: now() } : list));
}

function removeList(id)
{
	listsRaw.update(lists => lists.map(list =>
		list.id == id ? { id, deleted: true, patternIds: [], updatedAt: now() } : list));
}

function addToList(listId, patternId)
{
	listsRaw.update(lists => lists.map(list =>
		list.id == listId && !list.deleted && !list.patternIds.includes(patternId)
			? { ...list, patternIds: [...list.patternIds, patternId], updatedAt: now() }
			: list));
}

function removeFromList(listId, patternId)
{
	listsRaw.update(lists => lists.map(list =>
		list.id == listId && !list.deleted
			? { ...list, patternIds: list.patternIds.filter(x => x != patternId), updatedAt: now() }
			: list));
}

function moveInList(listId, patternId, delta)
{
	listsRaw.update(lists => lists.map(list => {
		if (list.id != listId || list.deleted)
			return list;
		const ids = [...list.patternIds];
		const from = ids.indexOf(patternId);
		const to = from + delta;
		if (from < 0 || to < 0 || to >= ids.length)
			return list;
		ids.splice(from, 1);
		ids.splice(to, 0, patternId);
		return { ...list, patternIds: ids, updatedAt: now() };
	}));
}

// resolve a list's pattern references against the pool
function listPatterns(list, patterns)
{
	return list.patternIds
		.map(id => patterns.find(entry => entry.id == id && !entry.deleted))
		.filter(Boolean);
}

/* ------------------------------------------------------ shared lists */

function sanitizeTags(raw)
{
	return Array.isArray(raw)
		? raw.map(tag => String(tag).trim().replace(/^#/, '')).filter(Boolean).slice(0, 20)
		: [];
}

function listShareCode(list, patterns)
{
	return encodeShare({
		name: list.name,
		patterns: listPatterns(list, patterns).map(({ name, url, display, tags, notes }) =>
			({ name, url, display, tags, notes })),
	});
}

function decodeSharedList(code)
{
	const obj = decodeShare(code);
	if (!obj || typeof obj.name != 'string' || !Array.isArray(obj.patterns))
		return null;
	const patterns = obj.patterns
		.filter(p => p && typeof p.url == 'string' && p.url.startsWith('/')) // app-relative links only
		.map(p => ({
			name: String(p.name || ''),
			url: p.url,
			display: String(p.display || ''),
			tags: sanitizeTags(p.tags),
			notes: String(p.notes || '').slice(0, 2000),
		}));
	return { name: obj.name, patterns };
}

// pool patterns with the same url are reused instead of duplicated
function importSharedList(shared)
{
	const ids = [];
	patternsRaw.update(patterns => {
		const added = [];
		for (const p of shared.patterns) {
			const known = patterns.find(entry => !entry.deleted && entry.url == p.url)
				|| added.find(entry => entry.url == p.url);
			if (known) {
				ids.push(known.id);
			} else {
				const entry = { ...p, id: newId('p'), createdAt: now(), updatedAt: now() };
				added.push(entry);
				ids.push(entry.id);
			}
		}
		return [...added, ...patterns];
	});
	const list = { id: newId('l'), name: shared.name || 'Shared list', patternIds: ids, createdAt: now(), updatedAt: now() };
	listsRaw.update(lists => [...lists, list]);
	return list;
}

/* ---------------------------------------------------- json backups */

function exportJson()
{
	// includes tombstones on purpose: restoring a backup must not
	// resurrect patterns deleted since
	return JSON.stringify({ version: 3, patterns: get(patternsRaw), lists: get(listsRaw) }, null, '\t');
}

function sanitizePatterns(raw)
{
	return raw
		.map(p => {
			if (!p || typeof p != 'object')
				return null;
			if (p.deleted && typeof p.id == 'string')
				return { id: p.id, deleted: true, updatedAt: p.updatedAt || now() };
			if (typeof p.url != 'string' || !p.url.startsWith('/'))
				return null;
			return {
				id: typeof p.id == 'string' ? p.id : newId('p'),
				name: String(p.name || ''),
				url: p.url,
				display: String(p.display || ''),
				tags: sanitizeTags(p.tags),
				notes: String(p.notes || '').slice(0, 2000),
				createdAt: p.createdAt || now(),
				updatedAt: p.updatedAt || now(),
			};
		})
		.filter(Boolean);
}

function sanitizeLists(raw, knownIds)
{
	return raw
		.map(list => {
			if (!list || typeof list != 'object')
				return null;
			if (list.deleted && typeof list.id == 'string')
				return { id: list.id, deleted: true, patternIds: [], updatedAt: list.updatedAt || now() };
			if (!Array.isArray(list.patternIds))
				return null;
			return {
				id: typeof list.id == 'string' ? list.id : newId('l'),
				name: String(list.name || 'Imported list'),
				patternIds: list.patternIds.filter(id => knownIds.has(id)),
				createdAt: list.createdAt || now(),
				updatedAt: list.updatedAt || now(),
			};
		})
		.filter(Boolean);
}

// accepts the version 3 export, version 2 (patterns inside lists) and
// version 1 (a flat pattern array); merges by id so importing a backup
// twice changes nothing
function importJson(text)
{
	let parsed;
	try {
		parsed = JSON.parse(text);
	} catch (e) {
		return { error: 'not valid json' };
	}
	let rawPatterns = [];
	let rawLists = [];
	if (Array.isArray(parsed)) {
		rawPatterns = parsed;
	} else if (parsed && Array.isArray(parsed.patterns)) {
		rawPatterns = parsed.patterns;
		rawLists = Array.isArray(parsed.lists) ? parsed.lists : [];
	} else if (parsed && Array.isArray(parsed.lists)) {
		rawPatterns = parsed.lists.flatMap(list => list.patterns || []);
		rawLists = parsed.lists.map(list => ({
			...list,
			patternIds: (list.patterns || []).map(entry => entry && entry.id).filter(Boolean),
		}));
	}
	const patterns = sanitizePatterns(rawPatterns);
	const live = patterns.filter(p => !p.deleted);
	if (!live.length)
		return { error: 'no patterns found in this file' };
	const knownIds = new Set([...patterns, ...get(patternsRaw)].map(entry => entry.id));
	const lists = sanitizeLists(rawLists, knownIds);
	patternsRaw.update(local => mergeById(patterns, local));
	if (lists.length)
		listsRaw.update(local => mergeById(lists, local));
	return {
		patterns: live.length,
		lists: lists.filter(list => !list.deleted).length,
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

function snapshot()
{
	return { patterns: get(patternsRaw), lists: get(listsRaw) };
}

async function push()
{
	const code = get(syncCode);
	if (!code)
		return;
	syncStatus.set('saving…');
	try {
		await api({ action: 'save', code, data: snapshot() });
		syncStatus.set('synced');
	} catch (e) {
		syncStatus.set('sync failed: ' + e.message);
	}
}

// union by id, newer updatedAt wins - tombstones beat older live
// entries, so deletions propagate instead of resurrecting
function mergeById(remote, local)
{
	const byId = new Map();
	for (const item of [...remote, ...local]) {
		const seen = byId.get(item.id);
		if (!seen || (item.updatedAt || '') > (seen.updatedAt || ''))
			byId.set(item.id, item);
	}
	return pruneTombstones([...byId.values()]);
}

async function pullAndMerge(code)
{
	syncStatus.set('syncing…');
	try {
		const remote = await api({ action: 'fetch', code });
		const data = remote.data || {};
		patternsRaw.set(mergeById(Array.isArray(data.patterns) ? data.patterns : [], get(patternsRaw)));
		listsRaw.set(mergeById(Array.isArray(data.lists) ? data.lists : [], get(listsRaw)));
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
			await api({ action: 'create', code, data: snapshot() });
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
	savedPatterns,
	savedLists,
	syncCode,
	syncStatus,
	savePattern,
	updatePattern,
	removePattern,
	createList,
	renameList,
	removeList,
	addToList,
	removeFromList,
	moveInList,
	listPatterns,
	listShareCode,
	decodeSharedList,
	importSharedList,
	exportJson,
	importJson,
	createSyncAccount,
	signIn,
	signOut,
};
