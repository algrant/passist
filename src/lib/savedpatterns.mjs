'use strict';

import { writable } from 'svelte/store';
import { browser } from '$app/environment';

/*
 * saved patterns, kept in browser local storage for now
 *
 * every entry: { id, name, url, display, createdAt, updatedAt }
 * url is the app-relative link that reproduces the pattern, display a
 * human-readable summary. ids and timestamps are kept so a future
 * backend can sync by id and merge by updatedAt.
 */

const STORAGE_KEY = 'savedPatterns';
const useLocalStorage = browser === true && 'localStorage' in window;

function load()
{
	if (!useLocalStorage)
		return [];
	try {
		const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
		return Array.isArray(parsed) ? parsed : [];
	} catch (e) {
		return [];
	}
}

const savedPatterns = writable(load());

if (useLocalStorage) {
	savedPatterns.subscribe(list => {
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
		} catch (e) {
			// quota exceeded - keep the in-memory state
		}
	});
	// follow changes made in other tabs
	window.addEventListener('storage', e => {
		if (e.key == STORAGE_KEY)
			savedPatterns.set(load());
	});
}

function savePattern({ name, url, display })
{
	const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
	const now = new Date().toISOString();
	const entry = { id, name, url, display, createdAt: now, updatedAt: now };
	savedPatterns.update(list => [entry, ...list]);
	return entry;
}

function updatePattern(id, changes)
{
	savedPatterns.update(list => list.map(entry =>
		entry.id == id
			? { ...entry, ...changes, updatedAt: new Date().toISOString() }
			: entry));
}

function removePattern(id)
{
	savedPatterns.update(list => list.filter(entry => entry.id != id));
}

export {
	savedPatterns,
	savePattern,
	updatePattern,
	removePattern,
};
