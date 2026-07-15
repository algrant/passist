<script>
	import {
		savedPatterns, savedLists, syncCode,
		savePattern, removePattern,
		createList, renameList,
		addToList, removeFromList, moveInList,
		listPatterns, listShareCode,
	} from '$lib/savedpatterns.mjs';
	import patternInfo from '$lib/patterninfo.mjs';
	import { knownSiteswaps } from '$lib/patterns.mjs';
	import { siteswapUrl } from '$lib/passist.mjs';
	import BottomSheet from '$lib/BottomSheet.svelte';

	let query = '';
	let chip = 'all';          // 'all' | 'saved' | 'classics' | a tag
	let activeListId = null;   // list mode
	let adding = false;        // list mode: show non-members to add
	let shareStatus = '';

	// a saved-pattern url opens on the mobile pattern page
	const mobileUrl = url => url.startsWith('/siteswap/') ? '/mobile/pattern' + url.slice('/siteswap'.length) : url;

	// bottom sheet for naming/renaming lists
	let sheetOpen = false, sheetTitle = '', sheetValue = '', sheetAction = null;
	function askName(title, value, action) {
		sheetTitle = title; sheetValue = value; sheetAction = action; sheetOpen = true;
	}
	function onSheetConfirm(e) {
		const name = String(e.detail || '').trim();
		if (name && sheetAction) sheetAction(name);
	}

	// the canon, in library rows (computed once) - several named entries
	// can canonicalize to the same url, so keep the first of each
	const classics = [];
	{
		const seen = new Set();
		for (const [siteswap, name] of knownSiteswaps) {
			const url = siteswapUrl({ siteswapInput: siteswap, nJugglers: 2, handsInput: '' });
			if (seen.has(url))
				continue;
			seen.add(url);
			classics.push({ classic: true, name, url, display: siteswap });
		}
	}

	const infoCache = new Map();
	function info(url) {
		if (!infoCache.has(url))
			infoCache.set(url, patternInfo(url));
		return infoCache.get(url);
	}

	function matches(entry, q) {
		if (!q)
			return true;
		return [entry.name, entry.display, entry.notes, ...(entry.tags || [])]
			.some(text => String(text || '').toLowerCase().includes(q));
	}

	// a plain function: loop variables inside reactive blocks confuse svelte
	function collectRows(pool, lists, activeList, chip, query, adding) {
		const q = query.trim().toLowerCase().replace(/^#/, '');
		if (activeList) {
			const members = listPatterns(activeList, pool).map(entry => ({ ...entry, saved: true, member: true }));
			if (!adding)
				return members;
			const memberIds = new Set(activeList.patternIds);
			const others = pool.filter(entry => !memberIds.has(entry.id) && matches(entry, q))
				.map(entry => ({ ...entry, saved: true, addable: true }));
			return [...members, ...others];
		}
		const savedUrls = new Set(pool.map(entry => entry.url));
		let rows = [];
		if (chip != 'classics')
			rows = pool.filter(entry => matches(entry, q)
				&& (!chip || chip == 'all' || chip == 'saved' || (entry.tags || []).includes(chip)))
				.map(entry => ({ ...entry, saved: true }));
		if (chip == 'all' || chip == 'classics') {
			const fromCanon = classics.filter(c => !savedUrls.has(c.url) && matches(c, q));
			rows = [...rows, ...(chip == 'classics' || q ? fromCanon : fromCanon.slice(0, 10))];
		}
		return rows;
	}
	$: activeList = activeListId ? $savedLists.find(list => list.id == activeListId) || null : null;
	$: rows = collectRows($savedPatterns, $savedLists, activeList, chip, query, adding);
	$: allTags = [...new Set($savedPatterns.flatMap(entry => entry.tags || []))].slice(0, 8);

	function toggleStar(row) {
		if (row.saved) {
			removePattern(row.id);
		} else {
			const meta = info(row.url);
			savePattern({
				name: row.name,
				url: row.url,
				display: (meta ? meta.short : row.display) + ' · ' + (meta ? meta.jugglers : 2) + ' jugglers',
			});
		}
	}

	function openList(id) {
		activeListId = id;
		adding = false;
		shareStatus = '';
	}
	function closeList() {
		activeListId = null;
		adding = false;
	}
	function shareList() {
		const url = location.origin + '/list#' + listShareCode(activeList, $savedPatterns);
		if (navigator.clipboard)
			navigator.clipboard.writeText(url).then(
				() => shareStatus = 'link copied ✓',
				() => shareStatus = url);
		else
			shareStatus = url;
	}
	function renameActive() {
		askName('Rename list', activeList.name, name => renameList(activeList.id, name));
	}
	function newList() {
		askName('New list', '', name => openList(createList(name).id));
	}
</script>

<style>
	.top { position:sticky; top:0; z-index:5; background:#19b85b; color:#fff; padding:0.7em 0.9em 0.6em }
	.top .row { display:flex; gap:0.5em; align-items:center }
	.top h1 { font-size:1.1em; flex:1; margin:0 }
	.top .sync { font-size:0.75em; opacity:0.85 }
	.top input { width:100%; margin-top:0.5em; padding:0.55em 0.8em; font-size:1em;
		border:none; border-radius:0.5em; box-sizing:border-box }
	.filters { display:flex; gap:0.4em; margin-top:0.5em; overflow-x:auto; padding-bottom:0.2em }
	.filters button { flex-shrink:0; border:none; border-radius:1em; padding:0.25em 0.9em;
		font-size:0.8em; background:rgba(255,255,255,0.2); color:#fff; font-family:inherit }
	.filters button.active { background:#fff; color:#0b5637; font-weight:700 }

	.cards { padding:0.7em; max-width:34em; margin:0 auto }
	.listbar { display:flex; align-items:center; gap:0.45em; margin:0.2em 0 0.6em;
		background:#0b5637; color:#fff; border-radius:0.6em; padding:0.5em 0.8em; font-size:0.85em }
	.listbar b { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
	.listbar button { border:none; border-radius:0.4em; background:rgba(255,255,255,0.18);
		color:#fff; padding:0.3em 0.6em; font-family:inherit; font-size:0.85em }
	.listbar button.on { background:#fff; color:#0b5637 }
	.sharestatus { font-size:0.8em; color:#0b5637; margin:-0.3em 0 0.5em; word-break:break-all }

	.pat { background:#fff; border-radius:0.8em; box-shadow:0 1px 4px rgba(0,0,0,0.07);
		margin-bottom:0.6em; padding:0.75em 0.9em; display:flex; align-items:center; gap:0.7em }
	.pat .star { border:none; background:none; font-size:1.4em; color:#adb5bd; padding:0 }
	.pat .star.on { color:#f08c00 }
	.pat .info { flex:1; min-width:0 }
	.pat .info a { color:#0b5637; text-decoration:none; font-weight:700 }
	.pat .short { font-family:ui-monospace, Menlo, monospace; font-size:0.9em; color:#495057;
		white-space:nowrap; overflow:hidden; text-overflow:ellipsis }
	.meta { margin-top:0.25em; display:flex; gap:0.3em; flex-wrap:wrap }
	.badge { font-size:0.68em; border-radius:0.8em; padding:0.05em 0.6em; background:#f1f3f5; color:#495057 }
	.badge.feed { background:#fff4e6; color:#e8590c }
	.badge.passing { background:#ebfbee; color:#2f9e44 }
	.badge.solo { background:#e7f5ff; color:#1971c2 }
	.tag { font-size:0.68em; border-radius:0.8em; padding:0.05em 0.6em; background:#f3f0ff; color:#7048e8 }
	.listctl { display:flex; flex-direction:column; gap:0.2em }
	.listctl button { border:1px solid #dee2e6; background:#f8f9fa; border-radius:0.4em;
		width:2.2em; height:1.7em; color:#0b5637; font-size:0.9em }
	.pat .play { font-size:1.5em; color:#19b85b; text-decoration:none; padding:0.2em }
	.footer { text-align:center; color:#868e96; font-size:0.85em; padding:0.6em 0 1em }
	.footer button { border:none; background:none; color:#0da35c; font-family:inherit; font-size:1em }
</style>

<svelte:head>
	<title>passist - Library</title>
</svelte:head>

<div class=top>
	<div class=row>
		<h1>Library</h1>
		{#if $syncCode}<span class=sync>synced ✓</span>{/if}
	</div>
	<input type=search placeholder="name, siteswap or #tag" bind:value={query}>
	<div class=filters>
		<button class:active={chip == 'all' && !activeListId} on:click={e => { chip = 'all'; closeList(); }}>all</button>
		<button class:active={chip == 'saved' && !activeListId} on:click={e => { chip = 'saved'; closeList(); }}>★ saved</button>
		<button class:active={chip == 'classics' && !activeListId} on:click={e => { chip = 'classics'; closeList(); }}>📚 classics</button>
		{#each $savedLists as list (list.id)}
			<button class:active={activeListId == list.id} on:click={e => openList(list.id)}>📋 {list.name}</button>
		{/each}
		{#each allTags as tag}
			<button class:active={chip == tag && !activeListId} on:click={e => { chip = tag; closeList(); }}>#{tag}</button>
		{/each}
	</div>
</div>

<div class=cards>
	{#if activeList}
		<div class=listbar>
			<b>📋 {activeList.name} · {activeList.patternIds.length}</b>
			<button on:click={shareList}>share</button>
			<button on:click={renameActive}>rename</button>
			<button class:on={adding} on:click={e => adding = !adding}>+ add</button>
			<button on:click={closeList}>✕</button>
		</div>
		{#if shareStatus}<div class=sharestatus>{shareStatus}</div>{/if}
	{/if}

	{#each rows as row, i (row.id || 'c:' + row.url)}
		<div class=pat>
			<button class=star class:on={row.saved} title={row.saved ? 'remove from saved' : 'save this pattern'}
				on:click={e => toggleStar(row)}>{row.saved ? '★' : '☆'}</button>
			<div class=info>
				<a href={mobileUrl(row.url)}>{row.name || (info(row.url) || {}).short || row.display}</a>
				{#each row.tags || [] as tag}<span class=tag>#{tag}</span>{/each}
				<div class=short>{(info(row.url) || {}).short || row.display}</div>
				<div class=meta>
					{#if info(row.url)}
						<span class="badge {info(row.url).kind}">{info(row.url).kind}</span>
						<span class=badge>{info(row.url).props} props</span>
						{#if info(row.url).jugglers > 1}<span class=badge>{info(row.url).jugglers} jugglers</span>{/if}
						{#if info(row.url).sync}<span class=badge>sync</span>{/if}
					{/if}
				</div>
			</div>
			{#if row.member}
				<div class=listctl>
					<button on:click={e => moveInList(activeList.id, row.id, -1)}>↑</button>
					<button on:click={e => moveInList(activeList.id, row.id, 1)}>↓</button>
					<button title="remove from list" on:click={e => removeFromList(activeList.id, row.id)}>✕</button>
				</div>
			{:else if row.addable}
				<div class=listctl>
					<button title="add to list" on:click={e => addToList(activeList.id, row.id)}>＋</button>
				</div>
			{/if}
			<a class=play href={mobileUrl(row.url)} title="open pattern">▶</a>
		</div>
	{:else}
		<div class=footer>nothing here yet — star patterns anywhere, or search the classics</div>
	{/each}

	<div class=footer>
		<button on:click={newList}>+ new list</button>
		{#if !activeList && chip == 'all' && !query.trim()}
			· showing saved + a taste of the classics — search or tap 📚 for all
		{/if}
	</div>
</div>

<BottomSheet bind:open={sheetOpen} title={sheetTitle} bind:value={sheetValue}
	placeholder="list name" confirmLabel="Save" on:confirm={onSheetConfirm} />
