<script>
	import { goto } from '$app/navigation';
	import { browser } from '$app/environment';
	if (browser === true)
		goto('/mobile/library', { replaceState: true });
</script>
