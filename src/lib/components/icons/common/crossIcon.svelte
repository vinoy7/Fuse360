<script>
	let { size = 16, color = '#623CEA', class: className = '' } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" class={className}>
	<path
		d="M8 20L14 14M14 14L20 8M14 14L8 8M14 14L20 20"
		stroke={color}
		stroke-width="1.75"
		stroke-linecap="round"
		stroke-linejoin="round"
	/>
</svg>
