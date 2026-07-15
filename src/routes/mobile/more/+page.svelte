<script>
	import { syncCode, syncStatus } from '$lib/savedpatterns.mjs';
</script>

<style>
	.top { background:#19b85b; color:#fff; padding:0.7em 0.9em }
	.top h1 { font-size:1.1em; margin:0 }
	.cards { padding:0.7em; max-width:34em; margin:0 auto }
	.item { display:block; background:#fff; border-radius:0.8em; box-shadow:0 1px 4px rgba(0,0,0,0.07);
		margin-bottom:0.6em; padding:0.85em 1em; text-decoration:none; color:#212529 }
	.item b { color:#0b5637 }
	.item span { display:block; color:#868e96; font-size:0.85em; margin-top:0.15em }
	code { background:#eafaf1; color:#0b5637; padding:0.1em 0.4em; border-radius:0.3em }
</style>

<svelte:head>
	<title>passist - More</title>
</svelte:head>

<div class=top><h1>More</h1></div>

<div class=cards>
	<a class=item href="/">
		<b>🖥 Classic passist</b>
		<span>the full desktop interface — everything still lives there</span>
	</a>
	<a class=item href="/mobile/library">
		<b>🔄 Sync</b>
		<span>
			{#if $syncCode}
				synced as <code>{$syncCode}</code> {$syncStatus}
			{:else}
				not synced — set it up on the classic Saved page for now
			{/if}
		</span>
	</a>
	<a class=item href="/about">
		<b>ℹ️ About</b>
		<span>what this is, and that it's a fork of passist.org</span>
	</a>
	<div class=item>
		<b>✨ Wish</b>
		<span>the wish button lives in the classic navigation for now — mobile version soon</span>
	</div>
</div>
