<script>
	// ChequeReturnIcon at the 20px size stat cards use.
	import ChequeReturnIcon from './chequeReturnIcon.svelte';
	let { size = 20, class: className = '' } = $props();
</script>

<ChequeReturnIcon {size} class={className} />
