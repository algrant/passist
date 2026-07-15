<style>
	.top { background:#19b85b; color:#fff; padding:0.7em 0.9em }
	.top h1 { font-size:1.1em; margin:0 }
	.top .hint { font-size:0.75em; opacity:0.85; margin-top:0.2em }
	.cards { padding:0.7em; max-width:34em; margin:0 auto }
	.door { display:block; background:#fff; border-radius:0.8em; box-shadow:0 1px 4px rgba(0,0,0,0.07);
		margin-bottom:0.7em; padding:0.9em 1em; text-decoration:none; color:inherit }
	.door:active { background:#eafaf1 }
	.door .head { display:flex; align-items:center; gap:0.6em }
	.door .ico { font-size:1.6em }
	.door b { color:#0b5637; font-size:1.05em }
	.door p { color:#495057; font-size:0.85em; margin:0.3em 0 0 }
	.note { text-align:center; color:#868e96; font-size:0.8em; padding:0.5em }
</style>

<svelte:head>
	<title>passist - Make</title>
</svelte:head>

<div class=top>
	<h1>Make a pattern</h1>
	<div class=hint>wizards and searchers — patterns that don't exist yet</div>
</div>

<div class=cards>
	<a class=door href="/mobile/pattern/645?jugglers=2">
		<div class=head><span class=ico>⌨️</span><b>Type it in</b></div>
		<p>Know the notation? Straight to the pattern page and its keypad.</p>
	</a>
	<a class=door href="/siteswap-generator">
		<div class=head><span class=ico>🎲</span><b>Siteswap generator</b></div>
		<p>Every valid pattern for your props, period and jugglers. Sync layers included.</p>
	</a>
	<a class=door href="/prechac">
		<div class=head><span class=ico>🔄</span><b>Prechac</b></div>
		<p>Symmetric passing patterns: everyone juggles the same thing, shifted.</p>
	</a>
	<a class=door href="/feed">
		<div class=head><span class=ico>🤝</span><b>Feed wizard</b></div>
		<p>Give a feeder or feedee sequence, get complete feeds.</p>
	</a>
	<div class=note>these open the classic pages for now — mobile versions come screen by screen</div>
</div>
