<script>
	import { savedPatterns, updatePattern, removePattern } from '$lib/savedpatterns.mjs';
	import { browser } from '$app/environment';

	let confirmingId = null;

	// remember which saved pattern is being opened, so the siteswap page
	// can offer to update it after edits
	function openEntry(entry) {
		if (browser === true && 'sessionStorage' in window)
			sessionStorage.setItem('editingSavedPattern', entry.id);
	}

	function onDelete(entry) {
		if (confirmingId == entry.id) {
			removePattern(entry.id);
			confirmingId = null;
		} else {
			confirmingId = entry.id;
		}
	}

	const dateString = iso => iso ? iso.slice(0, 10) : '';
</script>

<style>
	table { border-collapse:collapse; width:100% }
	td { padding:0.3em 0.5em; border-bottom:1px solid #e9ecef; vertical-align:middle }
	td.name { width:14em }
	input.name { width:100%; box-sizing:border-box }
	a.open { color:#212529; text-decoration:none }
	a.open:hover { text-decoration:underline }
	td.date { color:#868e96; font-size:0.85em; white-space:nowrap }
	td.actions { text-align:right; white-space:nowrap }
	button.delete {
		font-family:inherit; color:#c0392b; background:#fff;
		border:1px solid #ced4da; border-radius:0.25em;
		padding:0.15em 0.5em; cursor:pointer
	}
	button.delete:hover { background:#fff5f5 }
	p.hint { color:#868e96 }
</style>

<h2>Saved patterns</h2>

{#if $savedPatterns.length}
	<div class="pure-form">
		<table>
			{#each $savedPatterns as entry (entry.id)}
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
						<button
							class=delete
							title={confirmingId == entry.id ? 'click again to delete' : 'delete this pattern'}
							on:click={e => onDelete(entry)}
							on:blur={e => confirmingId = null}
						>{confirmingId == entry.id ? 'sure?' : '×'}</button>
					</td>
				</tr>
			{/each}
		</table>
	</div>
	<p class=hint>Saved in this browser only (local storage).</p>
{:else}
	<p>
		Nothing saved yet — open a pattern on the
		<a href="/siteswap">Siteswap</a> tab and hit <b>☆ save</b>
		whenever you find one worth keeping.
	</p>
{/if}
