<script>
	import { goto } from '$app/navigation';
	import { base } from '$app/paths';
	goto(`${base}/payments`, { replaceState: true });
</script>
