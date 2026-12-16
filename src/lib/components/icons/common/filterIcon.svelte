<script>
	let { size = 24, color = '#623CEA', class: className = '' } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" class={className}>
	<path
		d="M8 12H16M11 18H13M4 6H20"
		stroke={color}
		stroke-width="2"
		stroke-linecap="round"
		stroke-linejoin="round"
	/>
</svg>
