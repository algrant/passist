<script>
	// anonymous wish box: "i couldn't do X on this page and wanted to" -
	// sends the message plus the page address, nothing else

	let open = false;
	let message = '';
	let status = '';
	let sending = false;
	let closeTimer;

	function toggle() {
		open = !open;
		status = '';
		clearTimeout(closeTimer);
	}

	async function send() {
		sending = true;
		status = '';
		try {
			const res = await fetch('/api/sync', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({
					action: 'wish',
					message,
					page: location.pathname + location.search,
				}),
			});
			const data = await res.json().catch(() => ({}));
			if (!res.ok)
				throw new Error(data.error || ('http ' + res.status));
			message = '';
			status = 'wish received ✨';
			closeTimer = setTimeout(() => { open = false; status = ''; }, 2000);
		} catch (e) {
			status = 'could not send: ' + e.message;
		}
		sending = false;
	}

	function onKeydown(e) {
		if (e.key == 'Escape')
			open = false;
	}
</script>

<style>
	button.wish {
		font-family:inherit; font-size:inherit; letter-spacing:normal;
		background:none; border:none; cursor:pointer;
		color:#212529; padding:.5em 1em; display:block; width:100%;
		text-align:left; white-space:nowrap
	}
	button.wish:hover { background:#fff }
	.panel {
		position:fixed; top:5em; right:1em; z-index:100;
		background:#fff; border:1px solid #ced4da; border-radius:0.4em;
		box-shadow:rgba(100, 100, 111, 0.2) 0px 7px 29px 0px;
		padding:0.8em 1em; width:min(22em, calc(100vw - 3em))
	}
	.panel h4 { margin:0 0 0.4em 0 }
	.panel textarea {
		width:100%; box-sizing:border-box; min-height:5em;
		font-family:inherit; font-size:0.95em; padding:0.3em
	}
	.panel .row { display:flex; align-items:center; gap:0.6em; margin-top:0.4em }
	.panel button.send {
		font-family:inherit; background:#fff;
		border:1px solid #ced4da; border-radius:0.25em;
		padding:0.25em 0.8em; cursor:pointer
	}
	.panel button.send:hover { background:#f0f4f8 }
	.panel button.send:disabled { color:#ced4da; cursor:default }
	.panel .status { font-size:0.85em; color:#495057 }
	.panel .hint { font-size:0.8em; color:#868e96; margin:0.5em 0 0 0 }
	.panel button.close {
		position:absolute; top:0.3em; right:0.5em;
		background:none; border:none; cursor:pointer; color:#868e96;
		font-size:1em
	}
</style>

<svelte:window on:keydown={onKeydown} />

<li class=pure-menu-item>
	<button class=wish title="wish something worked differently? tell the site, anonymously" on:click={toggle}>✨ wish</button>
</li>

{#if open}
	<div class=panel>
		<button class=close title=close on:click={e => open = false}>×</button>
		<h4>Make a wish</h4>
		<!-- svelte-ignore a11y-autofocus -->
		<textarea
			autofocus
			maxlength=1000
			placeholder="I wish I could… / I couldn't figure out how to…"
			bind:value={message}
		></textarea>
		<div class=row>
			<button class=send disabled={sending || !message.trim()} on:click={send}>send wish</button>
			{#if status}<span class=status>{status}</span>{/if}
		</div>
		<p class=hint>sent anonymously, along with the page address you're on</p>
	</div>
{/if}
