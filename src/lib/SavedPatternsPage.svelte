<script>
	import {
		savedPatterns, savedLists, syncCode, syncStatus,
		updatePattern, removePattern,
		createList, addToList,
		createSyncAccount, signIn, signOut,
		exportJson, importJson,
	} from '$lib/savedpatterns.mjs';
	import patternInfo from '$lib/patterninfo.mjs';
	import { browser } from '$app/environment';

	let filter = '';
	let kindFilter = 'all';
	let editingId = null;
	let editName = '';
	let editTags = '';
	let editNotes = '';
	let confirmingId = null;
	let signInInput = '';
	let signingIn = false;
	let fileInput;
	let importMessage = '';

	// pattern metadata is derived from the url, cache per url
	const infoCache = new Map();
	function info(url) {
		if (!infoCache.has(url))
			infoCache.set(url, patternInfo(url));
		return infoCache.get(url);
	}

	function matches(entry, filter, kindFilter) {
		if (kindFilter != 'all' && (info(entry.url) || {}).kind != kindFilter)
			return false;
		const q = filter.trim().toLowerCase().replace(/^#/, '');
		if (!q)
			return true;
		return [entry.name, entry.display, entry.notes, ...(entry.tags || [])]
			.some(text => String(text || '').toLowerCase().includes(q));
	}
	$: visible = $savedPatterns.filter(entry => matches(entry, filter, kindFilter));

	// remember which saved pattern is being opened, so the siteswap page
	// can offer to update it after edits
	function openEntry(entry) {
		if (browser === true && 'sessionStorage' in window)
			sessionStorage.setItem('editingSavedPattern', entry.id);
	}

	function openEdit(entry) {
		editingId = entry.id;
		editName = entry.name;
		editTags = (entry.tags || []).join(', ');
		editNotes = entry.notes || '';
	}
	function commitEdit() {
		updatePattern(editingId, {
			name: editName,
			tags: editTags.split(',').map(tag => tag.trim().replace(/^#/, '')).filter(Boolean),
			notes: editNotes,
		});
		editingId = null;
	}

	function confirmed(id, action) {
		if (confirmingId == id) {
			action();
			confirmingId = null;
		} else {
			confirmingId = id;
		}
	}

	function addTo(entry, listId) {
		if (!listId)
			return;
		if (listId == '+') {
			const list = createList(entry.name || 'New list');
			addToList(list.id, entry.id);
		} else {
			addToList(listId, entry.id);
		}
	}

	async function onSignIn() {
		signingIn = true;
		await signIn(signInInput);
		signingIn = false;
		if ($syncCode)
			signInInput = '';
	}

	function exportFile() {
		const blob = new Blob([exportJson()], { type: 'application/json' });
		const a = document.createElement('a');
		a.href = URL.createObjectURL(blob);
		a.download = 'passist-patterns-' + new Date().toISOString().slice(0, 10) + '.json';
		a.click();
		URL.revokeObjectURL(a.href);
	}

	async function onImportFile(e) {
		const file = e.target.files[0];
		if (!file)
			return;
		const result = importJson(await file.text());
		importMessage = result.error
			? result.error
			: `imported ${result.patterns} pattern${result.patterns == 1 ? '' : 's'}`
				+ (result.lists ? ` and ${result.lists} list${result.lists == 1 ? '' : 's'}` : '');
		e.target.value = '';
	}

	const dateString = iso => iso ? iso.slice(0, 10) : '';
	const kinds = ['all', 'solo', 'passing', 'feed'];
</script>

<style>
	.patterns { max-width:64em }
	table { border-collapse:collapse; width:100% }
	td { padding:0.4em 0.5em; border-bottom:1px solid #e9ecef; vertical-align:top }
	td.name { width:16em }
	.pattern-name { font-weight:bold }
	.notes { color:#868e96; font-size:0.85em; margin-top:0.15em; white-space:pre-line }
	a.open { color:#212529; text-decoration:none; white-space:nowrap }
	a.open:hover { text-decoration:underline }
	td.badges { white-space:nowrap }
	.badge {
		display:inline-block; font-size:0.75em; border-radius:0.8em;
		padding:0.05em 0.7em; margin-right:0.25em;
		background:#f1f3f5; color:#495057
	}
	.badge.solo    { background:#e7f5ff; color:#1971c2 }
	.badge.passing { background:#ebfbee; color:#2f9e44 }
	.badge.feed    { background:#fff4e6; color:#e8590c }
	button.tag {
		display:inline-block; font-size:0.75em; border-radius:0.8em;
		padding:0.05em 0.6em; margin:0.15em 0.25em 0 0;
		background:#f3f0ff; color:#7048e8; border:none; cursor:pointer;
		font-family:inherit
	}
	button.tag:hover { background:#e5dbff }
	td.date { color:#868e96; font-size:0.85em; white-space:nowrap }
	td.actions { text-align:right; white-space:nowrap }
	select.addto { font-size:0.85em; max-width:8em }
	button.small {
		font-family:inherit; background:#fff;
		border:1px solid #ced4da; border-radius:0.25em;
		padding:0.15em 0.5em; cursor:pointer; font-size:0.85em
	}
	button.small:hover { background:#f0f4f8 }
	button.delete { color:#c0392b }
	button.delete:hover { background:#fff5f5 }
	tr.editrow td { background:#f8f9fa }
	.editgrid { display:flex; flex-flow:row wrap; gap:0.6em; align-items:flex-start }
	.editgrid label { display:flex; flex-direction:column; font-size:0.8em; color:#868e96; gap:0.15em }
	.editgrid textarea { min-width:20em; min-height:3em; font-family:inherit }
	.filterbar { display:flex; flex-flow:row wrap; gap:0.4em; align-items:center; margin-bottom:0.8em }
	.filterbar .kind {
		font-family:inherit; font-size:0.85em; border:1px solid #ced4da;
		border-radius:0.8em; background:#fff; padding:0.1em 0.8em; cursor:pointer
	}
	.filterbar .kind.active { background:#0da35c; border-color:#0da35c; color:#fff }
	p.hint { color:#868e96 }
	p.backup { margin-top:1.5em; border-top:1px solid #e9ecef; padding-top:0.8em }
	.importmessage { color:#868e96; font-size:0.9em; margin-left:0.5em }
	.sync { border:1px solid #e9ecef; border-radius:0.4em; padding:0.6em 0.9em; margin:1em 0; max-width:44em }
	.sync code { background:#f1f3f5; padding:0.1em 0.4em; border-radius:0.25em }
	.sync .status { color:#868e96; font-size:0.9em; margin-left:0.5em }
	.sync input { max-width:18em }
</style>

<h2>Saved patterns</h2>

<div class="sync pure-form">
	{#if $syncCode}
		Synced as <code>{$syncCode}</code>
		<button class=small title="stop syncing on this device (keeps everything local)" on:click={signOut}>sign out</button>
		<span class=status>{$syncStatus}</span>
		<p class=hint>Use this code on another device to get the same patterns there. Anyone who knows it can edit your collection — treat it like a key.</p>
	{:else}
		<button class=small on:click={createSyncAccount}>create sync code</button>
		or
		<input
			type=search
			placeholder="mellow-crimson-cascade"
			bind:value={signInInput}
			on:keydown={e => { if (e.key == 'Enter') onSignIn(); }}
		>
		<button class=small disabled={signingIn} on:click={onSignIn}>sign in</button>
		<span class=status>{$syncStatus}</span>
		<p class=hint>Optional: a three word code syncs your collection across devices. Without one everything stays in this browser.</p>
	{/if}
</div>

{#if $savedPatterns.length}
	<div class="filterbar pure-form">
		<input
			type=search
			placeholder="filter by name, siteswap, #tag or notes"
			bind:value={filter}
		>
		{#each kinds as kind}
			<button class=kind class:active={kindFilter == kind} on:click={e => kindFilter = kind}>{kind}</button>
		{/each}
	</div>

	<div class="patterns pure-form">
		<table>
			{#each visible as entry (entry.id)}
				{#if editingId == entry.id}
					<tr class=editrow>
						<td colspan=5>
							<div class=editgrid>
								<label>name
									<!-- svelte-ignore a11y-autofocus -->
									<input autofocus bind:value={editName} on:keydown={e => { if (e.key == 'Enter') commitEdit(); }}>
								</label>
								<label>tags (comma separated)
									<input bind:value={editTags} placeholder="warmup, gala" on:keydown={e => { if (e.key == 'Enter') commitEdit(); }}>
								</label>
								<label>notes
									<textarea bind:value={editNotes} placeholder="start with the left, feeder counts in…"></textarea>
								</label>
								<button class=small on:click={commitEdit}>done</button>
							</div>
						</td>
					</tr>
				{:else}
					<tr>
						<td class=name>
							<span class=pattern-name>{entry.name}</span>
							{#each entry.tags || [] as tag}
								<button class=tag title="filter by this tag" on:click={e => filter = '#' + tag}>#{tag}</button>
							{/each}
							{#if entry.notes}
								<div class=notes>{entry.notes}</div>
							{/if}
						</td>
						<td>
							<a class=open href={entry.url} on:click={e => openEntry(entry)} title="open this pattern to watch or edit">
								{(info(entry.url) || {}).short || entry.display || entry.url} ▶
							</a>
						</td>
						<td class=badges>
							{#if info(entry.url)}
								<span class="badge {info(entry.url).kind}">{info(entry.url).kind}</span>
								{#if info(entry.url).sync}<span class=badge>sync</span>{/if}
								<span class=badge>{info(entry.url).props} props</span>
								{#if info(entry.url).jugglers > 1}<span class=badge>{info(entry.url).jugglers} jugglers</span>{/if}
							{/if}
						</td>
						<td class=date title="last updated">{dateString(entry.updatedAt)}</td>
						<td class=actions>
							<select
								class=addto
								title="add to a list"
								on:change={e => { addTo(entry, e.target.value); e.target.value = ''; }}
							>
								<option value="" selected disabled>+ list…</option>
								{#each $savedLists as list}
									<option value={list.id}>{list.name}</option>
								{/each}
								<option value="+">new list…</option>
							</select>
							<button class=small title="edit name, tags and notes" on:click={e => openEdit(entry)}>✎</button>
							<button
								class="small delete"
								title={confirmingId == entry.id ? 'click again to delete (also removes it from lists)' : 'delete this pattern'}
								on:click={e => confirmed(entry.id, () => removePattern(entry.id))}
								on:blur={e => confirmingId = null}
							>{confirmingId == entry.id ? 'sure?' : '×'}</button>
						</td>
					</tr>
				{/if}
			{/each}
		</table>
		{#if !visible.length}
			<p class=hint>no saved patterns match this filter</p>
		{/if}
	</div>
{:else}
	<p>
		Nothing saved yet — open a pattern on the
		<a href="/siteswap">Siteswap</a> tab and hit <b>☆ save</b>
		whenever you find one worth keeping.
	</p>
{/if}

<p class=backup>
	{#if $savedPatterns.length}
		<button class=small title="download everything as a json file" on:click={exportFile}>export JSON</button>
	{/if}
	<button class=small title="merge a json backup into your collection" on:click={e => fileInput.click()}>import JSON</button>
	<input type=file accept=".json,application/json" bind:this={fileInput} on:change={onImportFile} hidden>
	{#if importMessage}<span class=importmessage>{importMessage}</span>{/if}
</p>
