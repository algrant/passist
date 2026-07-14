<script>
	import {
		savedLists, syncCode, syncStatus,
		createList, renameList, removeList,
		updatePattern, removePattern, movePattern,
		listShareCode, createSyncAccount, signIn, signOut,
		exportJson, importJson,
	} from '$lib/savedpatterns.mjs';
	import { browser } from '$app/environment';

	let confirming = null;      // id of the pattern or list awaiting delete confirmation
	let sharingListId = null;   // list whose share link is shown
	let shareUrl = '';
	let shareCopied = false;
	let signInInput = '';
	let signingIn = false;
	let fileInput;
	let importMessage = '';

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
			: `imported ${result.patterns} pattern${result.patterns == 1 ? '' : 's'} in ${result.lists} list${result.lists == 1 ? '' : 's'}`;
		e.target.value = '';
	}

	// remember which saved pattern is being opened, so the siteswap page
	// can offer to update it after edits
	function openEntry(entry) {
		if (browser === true && 'sessionStorage' in window)
			sessionStorage.setItem('editingSavedPattern', entry.id);
	}

	function confirmed(id, action) {
		if (confirming == id) {
			action();
			confirming = null;
		} else {
			confirming = id;
		}
	}

	function shareList(list) {
		if (sharingListId == list.id) {
			sharingListId = null;
			return;
		}
		sharingListId = list.id;
		shareUrl = location.origin + '/list#' + listShareCode(list);
		shareCopied = false;
		if (navigator.clipboard)
			navigator.clipboard.writeText(shareUrl).then(() => shareCopied = true, () => {});
	}

	async function onSignIn() {
		signingIn = true;
		await signIn(signInInput);
		signingIn = false;
		if ($syncCode)
			signInInput = '';
	}

	const dateString = iso => iso ? iso.slice(0, 10) : '';
</script>

<style>
	.lists { max-width:60em }
	h3 { margin:1.2em 0 0.3em 0; display:flex; align-items:center; gap:0.4em }
	input.listname { font-size:1.1em; font-weight:bold; border:1px solid transparent; border-radius:0.25em; padding:0.1em 0.3em; background:transparent; max-width:14em }
	input.listname:hover, input.listname:focus { border-color:#ced4da; background:#fff }
	table { border-collapse:collapse; width:100% }
	td { padding:0.3em 0.5em; border-bottom:1px solid #e9ecef; vertical-align:middle }
	td.name { width:14em }
	input.name { width:100%; box-sizing:border-box }
	a.open { color:#212529; text-decoration:none }
	a.open:hover { text-decoration:underline }
	td.date { color:#868e96; font-size:0.85em; white-space:nowrap }
	td.actions { text-align:right; white-space:nowrap }
	select.move { font-size:0.85em; max-width:9em }
	button.small {
		font-family:inherit; background:#fff;
		border:1px solid #ced4da; border-radius:0.25em;
		padding:0.15em 0.5em; cursor:pointer; font-size:0.85em
	}
	button.small:hover { background:#f0f4f8 }
	button.delete { color:#c0392b }
	button.delete:hover { background:#fff5f5 }
	p.hint { color:#868e96 }
	p.backup { margin-top:1.5em; border-top:1px solid #e9ecef; padding-top:0.8em }
	.importmessage { color:#868e96; font-size:0.9em; margin-left:0.5em }
	p.empty-list { color:#868e96; margin:0.3em 0 }
	.share-row { margin:0.3em 0 }
	.share-row input { width:100%; max-width:44em; font-size:0.85em }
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
		<p class=hint>Use this code on another device to get the same lists there. Anyone who knows it can edit your lists — treat it like a key.</p>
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
		<p class=hint>Optional: a three word code syncs your lists across devices. Without one everything stays in this browser.</p>
	{/if}
</div>

{#if $savedLists.length}
	<div class="lists pure-form">
		{#each $savedLists as list (list.id)}
			<h3>
				<input
					class=listname
					title="rename this list"
					value={list.name}
					on:input={e => renameList(list.id, e.target.value)}
				>
				<button class=small title="share a read-only copy of this list" on:click={e => shareList(list)}>share</button>
				<button
					class="small delete"
					title={confirming == list.id ? 'click again to delete this list and its patterns' : 'delete this list'}
					on:click={e => confirmed(list.id, () => removeList(list.id))}
					on:blur={e => confirming = null}
				>{confirming == list.id ? 'sure?' : '×'}</button>
			</h3>
			{#if sharingListId == list.id}
				<div class=share-row>
					<input readonly value={shareUrl} on:focus={e => e.target.select()}>
					{#if shareCopied}<small>copied to clipboard — anyone with this link sees the list, nobody can change yours</small>{/if}
				</div>
			{/if}
			{#if list.patterns.length}
				<table>
					{#each list.patterns as entry (entry.id)}
						<tr>
							<td class=name>
								<input
									class=name
									title="rename this pattern"
									value={entry.name}
									on:input={e => updatePattern(entry.id, { name: e.target.value })}
								>
							</td>
							<td>
								<a class=open href={entry.url} on:click={e => openEntry(entry)} title="open this pattern to watch or edit">
									{entry.display || entry.url} ▶
								</a>
							</td>
							<td class=date title="last updated">{dateString(entry.updatedAt)}</td>
							<td class=actions>
								{#if $savedLists.length > 1}
									<select
										class=move
										title="move to another list"
										on:change={e => { movePattern(entry.id, e.target.value); e.target.value = ''; }}
									>
										<option value="" selected disabled>move to…</option>
										{#each $savedLists.filter(other => other.id != list.id) as other}
											<option value={other.id}>{other.name}</option>
										{/each}
									</select>
								{/if}
								<button
									class="small delete"
									title={confirming == entry.id ? 'click again to delete' : 'delete this pattern'}
									on:click={e => confirmed(entry.id, () => removePattern(entry.id))}
									on:blur={e => confirming = null}
								>{confirming == entry.id ? 'sure?' : '×'}</button>
							</td>
						</tr>
					{/each}
				</table>
			{:else}
				<p class=empty-list>empty — the ☆ save button on the siteswap page puts patterns here</p>
			{/if}
		{/each}
	</div>
	<p><button class=small on:click={e => createList()}>+ new list</button></p>
	{#if !$syncCode}
		<p class=hint>Saved in this browser only (local storage).</p>
	{/if}
{:else}
	<p>
		Nothing saved yet — open a pattern on the
		<a href="/siteswap">Siteswap</a> tab and hit <b>☆ save</b>
		whenever you find one worth keeping.
	</p>
	<p><button class=small on:click={e => createList()}>+ new list</button></p>
{/if}

<p class=backup>
	{#if $savedLists.length}
		<button class=small title="download all lists as a json file" on:click={exportFile}>export JSON</button>
	{/if}
	<button class=small title="merge a json backup into your lists" on:click={e => fileInput.click()}>import JSON</button>
	<input type=file accept=".json,application/json" bind:this={fileInput} on:change={onImportFile} hidden>
	{#if importMessage}<span class=importmessage>{importMessage}</span>{/if}
</p>
