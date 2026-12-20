<script>
	// Design system "Mark as Cleared" icon (static/chequeCleared.svg) at the
	// 20px size stat cards use.
	let { size = 20, class: className = '' } = $props();
</script>

<img src="/chequeCleared.svg" alt="" width={size} height={size} class="block {className}" />
