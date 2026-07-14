<script>
	import { onMount } from 'svelte';
	import { decodeSharedList, importSharedList } from '$lib/savedpatterns.mjs';
	import patternInfo from '$lib/patterninfo.mjs';
	import { goto } from '$app/navigation';

	const infoCache = new Map();
	function info(url) {
		if (!infoCache.has(url))
			infoCache.set(url, patternInfo(url));
		return infoCache.get(url);
	}

	// the whole list travels in the url fragment - nothing is hosted
	let shared = null;
	let checked = false;

	onMount(() => {
		shared = decodeSharedList(location.hash.slice(1));
		checked = true;
	});

	function saveCopy() {
		importSharedList(shared);
		goto('/lists');
	}
</script>

<style>
	table { border-collapse:collapse; width:100%; max-width:60em }
	td { padding:0.3em 0.5em; border-bottom:1px solid #e9ecef; vertical-align:top }
	td.name { width:16em }
	.pattern-name { font-weight:bold }
	.tag {
		display:inline-block; font-size:0.75em; border-radius:0.8em;
		padding:0.05em 0.6em; margin:0.15em 0.25em 0 0;
		background:#f3f0ff; color:#7048e8
	}
	.notes { color:#868e96; font-size:0.85em; margin-top:0.15em; white-space:pre-line }
	a.open { color:#212529; text-decoration:none }
	a.open:hover { text-decoration:underline }
	small.badge { color:#868e96; font-weight:normal }
	button.copy {
		font-family:inherit; background:#fff;
		border:1px solid #ced4da; border-radius:0.25em;
		padding:0.25em 0.6em; cursor:pointer; margin-top:1em
	}
	button.copy:hover { background:#f0f4f8 }
</style>

<svelte:head>
	<title>passist - shared list</title>
</svelte:head>

{#if shared}
	<h2>{shared.name} <small class=badge>· shared list</small></h2>
	<table>
		{#each shared.patterns as entry}
			<tr>
				<td class=name>
					<span class=pattern-name>{entry.name}</span>
					{#each entry.tags || [] as tag}<span class=tag>#{tag}</span>{/each}
					{#if entry.notes}<div class=notes>{entry.notes}</div>{/if}
				</td>
				<td><a class=open href={entry.url}>{(info(entry.url) || {}).short || entry.display || entry.url} ▶</a></td>
			</tr>
		{/each}
	</table>
	<button class=copy on:click={saveCopy}>save a copy to my lists</button>
{:else if checked}
	<h2>Shared list</h2>
	<p>This link doesn't contain a readable list — maybe it got truncated on the way here.</p>
	<img src=/images/mr_meeseeks_shocked_small.png alt="mr meeseeks is shocked">
{/if}
