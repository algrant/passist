<script>
	import { createEventDispatcher } from 'svelte';
	const dispatch = createEventDispatcher();

	export let open = false;
	export let title = '';
	export let value = '';
	export let placeholder = '';
	export let confirmLabel = 'OK';
	// input: a single text field with confirm; message: just an ok/cancel body slot

	let input;
	$: if (open && input) input.focus();

	function confirm() {
		dispatch('confirm', value);
		open = false;
	}
	function cancel() {
		dispatch('cancel');
		open = false;
	}
	function onKey(e) {
		if (e.key == 'Enter') confirm();
		if (e.key == 'Escape') cancel();
	}
</script>

<style>
	.scrim { position:fixed; inset:0; z-index:100; background:rgba(0,0,0,0.35);
		display:flex; align-items:flex-end }
	.sheet { background:#fff; width:100%; border-radius:1em 1em 0 0; padding:1em 1em calc(1em + env(safe-area-inset-bottom));
		box-shadow:0 -4px 24px rgba(0,0,0,0.2); animation:rise 0.2s ease }
	@keyframes rise { from { transform:translateY(100%) } to { transform:translateY(0) } }
	h4 { margin:0 0 0.6em; color:#0b5637 }
	input { width:100%; box-sizing:border-box; padding:0.7em 0.8em; font-size:1.05em;
		border:1px solid #ced4da; border-radius:0.5em }
	.row { display:flex; gap:0.6em; margin-top:0.8em }
	.row button { flex:1; padding:0.75em; font-size:1em; border-radius:0.5em; border:1px solid #ced4da;
		background:#fff; font-family:inherit }
	.row button.confirm { background:#19b85b; color:#fff; border-color:#19b85b; font-weight:600 }
</style>

{#if open}
	<div class=scrim on:click|self={cancel}>
		<div class=sheet>
			{#if title}<h4>{title}</h4>{/if}
			<input bind:this={input} bind:value {placeholder} on:keydown={onKey}>
			<div class=row>
				<button on:click={cancel}>Cancel</button>
				<button class=confirm on:click={confirm}>{confirmLabel}</button>
			</div>
		</div>
	</div>
{/if}
