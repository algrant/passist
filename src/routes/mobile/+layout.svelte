<script>
	import { page } from '$app/stores';
	import { onMount } from 'svelte';
	import '$lib/mobile.css';

	$: path = $page?.url?.pathname || '';
	// last pattern opened, so the Pattern tab returns you there
	let lastPattern = '/mobile/pattern/645?jugglers=2';
	$: if (path.startsWith('/mobile/pattern/')) lastPattern = path + ($page?.url?.search || '');

	// svelte keeps component css forever, so the classic-chrome hiding
	// must be gated on a body class that follows this layout's lifecycle
	onMount(() => {
		document.body.classList.add('mobile-ui');
		return () => document.body.classList.remove('mobile-ui');
	});
</script>

<style>
	:global(body.mobile-ui) { background:#f1f5f2 }
	:global(body.mobile-ui header) { display:none }
	:global(body.mobile-ui main) { padding:0 !important; max-width:none !important }

	.wrap { padding-bottom:4.5em; min-height:100vh }

	nav {
		position:fixed; left:0; right:0; bottom:0; z-index:50; display:flex;
		background:#19b85b; padding-bottom:env(safe-area-inset-bottom);
	}
	nav a { flex:1; text-align:center; padding:0.55em 0 0.5em; color:#eafaf1;
		text-decoration:none; font-size:0.7em }
	nav a .ico { display:block; font-size:1.5em; line-height:1.2 }
	nav a.active { background:#12a352; color:#fff; font-weight:700 }
</style>

<div class=wrap>
	<slot></slot>
</div>

<nav>
	<a href={lastPattern} class:active={path.startsWith('/mobile/pattern')}><span class=ico>🤹</span>Pattern</a>
	<a href="/mobile/library" class:active={path.startsWith('/mobile/library')}><span class=ico>📚</span>Library</a>
	<a href="/mobile/make" class:active={path.startsWith('/mobile/make')}><span class=ico>🛠</span>Make</a>
	<a href="/mobile/more" class:active={path.startsWith('/mobile/more')}><span class=ico>⋯</span>More</a>
</nav>
