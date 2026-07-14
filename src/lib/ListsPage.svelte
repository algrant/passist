<script>
	import {
		savedPatterns, savedLists,
		createList, renameList, removeList,
		removeFromList, moveInList, listPatterns, listShareCode,
	} from '$lib/savedpatterns.mjs';
	import patternInfo from '$lib/patterninfo.mjs';
	import { browser } from '$app/environment';

	let editingListId = null;
	let editName = '';
	let confirmingId = null;
	let sharingListId = null;
	let shareUrl = '';
	let shareCopied = false;

	const infoCache = new Map();
	function info(url) {
		if (!infoCache.has(url))
			infoCache.set(url, patternInfo(url));
		return infoCache.get(url);
	}

	function openEntry(entry) {
		if (browser === true && 'sessionStorage' in window)
			sessionStorage.setItem('editingSavedPattern', entry.id);
	}

	function openRename(list) {
		editingListId = list.id;
		editName = list.name;
	}
	function commitRename() {
		renameList(editingListId, editName);
		editingListId = null;
	}

	function confirmed(id, action) {
		if (confirmingId == id) {
			action();
			confirmingId = null;
		} else {
			confirmingId = id;
		}
	}

	function shareList(list) {
		if (sharingListId == list.id) {
			sharingListId = null;
			return;
		}
		sharingListId = list.id;
		shareUrl = location.origin + '/list#' + listShareCode(list, $savedPatterns);
		shareCopied = false;
		if (navigator.clipboard)
			navigator.clipboard.writeText(shareUrl).then(() => shareCopied = true, () => {});
	}
</script>

<style>
	.lists { max-width:60em }
	h3 { margin:1.2em 0 0.3em 0; display:flex; align-items:center; gap:0.4em }
	h3 .count { color:#868e96; font-weight:normal; font-size:0.8em }
	table { border-collapse:collapse; width:100% }
	td { padding:0.3em 0.5em; border-bottom:1px solid #e9ecef; vertical-align:middle }
	td.name { width:16em }
	.pattern-name { font-weight:bold }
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
	td.actions { text-align:right; white-space:nowrap }
	button.small {
		font-family:inherit; background:#fff;
		border:1px solid #ced4da; border-radius:0.25em;
		padding:0.15em 0.5em; cursor:pointer; font-size:0.85em
	}
	button.small:hover { background:#f0f4f8 }
	button.small:disabled { color:#ced4da; cursor:default }
	button.delete { color:#c0392b }
	button.delete:hover { background:#fff5f5 }
	p.hint { color:#868e96 }
	p.empty-list { color:#868e96; margin:0.3em 0 }
	.share-row { margin:0.3em 0 }
	.share-row input { width:100%; max-width:44em; font-size:0.85em }
</style>

<h2>Lists</h2>

<p class=hint>
	A list gathers saved patterns for a purpose — a jam night, a workshop,
	things to learn. Fill lists from the
	<a href="/saved">Saved</a> tab; share a read-only copy with the share button.
</p>

<div class="lists pure-form">
	{#each $savedLists as list (list.id)}
		<h3>
			{#if editingListId == list.id}
				<!-- svelte-ignore a11y-autofocus -->
				<input
					autofocus
					bind:value={editName}
					on:keydown={e => { if (e.key == 'Enter') commitRename(); }}
				>
				<button class=small on:click={commitRename}>done</button>
			{:else}
				{list.name}
				<span class=count>({list.patternIds.length})</span>
				<button class=small title="rename this list" on:click={e => openRename(list)}>✎</button>
				<button class=small title="share a read-only copy of this list" on:click={e => shareList(list)}>share</button>
				<button
					class="small delete"
					title={confirmingId == list.id ? 'click again to delete this list (saved patterns stay)' : 'delete this list'}
					on:click={e => confirmed(list.id, () => removeList(list.id))}
					on:blur={e => confirmingId = null}
				>{confirmingId == list.id ? 'sure?' : '×'}</button>
			{/if}
		</h3>
		{#if sharingListId == list.id}
			<div class=share-row>
				<input readonly value={shareUrl} on:focus={e => e.target.select()}>
				{#if shareCopied}<small>copied to clipboard — anyone with this link sees the list, nobody can change yours</small>{/if}
			</div>
		{/if}
		{#if list.patternIds.length}
			<table>
				{#each listPatterns(list, $savedPatterns) as entry, index (entry.id)}
					<tr>
						<td class=name><span class=pattern-name>{entry.name}</span></td>
						<td>
							<a class=open href={entry.url} on:click={e => openEntry(entry)} title="open this pattern">
								{(info(entry.url) || {}).short || entry.display || entry.url} ▶
							</a>
						</td>
						<td class=badges>
							{#if info(entry.url)}
								<span class="badge {info(entry.url).kind}">{info(entry.url).kind}</span>
								<span class=badge>{info(entry.url).props} props</span>
							{/if}
						</td>
						<td class=actions>
							<button class=small title="move up" disabled={index == 0}
								on:click={e => moveInList(list.id, entry.id, -1)}>↑</button>
							<button class=small title="move down" disabled={index == list.patternIds.length - 1}
								on:click={e => moveInList(list.id, entry.id, 1)}>↓</button>
							<button class=small title="remove from this list (stays saved)"
								on:click={e => removeFromList(list.id, entry.id)}>×</button>
						</td>
					</tr>
				{/each}
			</table>
		{:else}
			<p class=empty-list>empty — add patterns from the <a href="/saved">Saved</a> tab</p>
		{/if}
	{/each}
</div>

<p><button class=small on:click={e => createList()}>+ new list</button></p>
