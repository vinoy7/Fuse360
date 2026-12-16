<script>
	let { size = 20, class: className = '', color = '#623CEA' } = $props();
</script>

<svg width={size} height={(size * 21) / 20} viewBox="0 0 20 21" fill="none" xmlns="http://www.w3.org/2000/svg" class={className}>
	<path
		d="M15 12.8109C13.707 14.5602 12.1928 16.1344 10.495 17.4943C10.3547 17.6072 10.1801 17.6689 10 17.6693C9.825 17.6693 9.65 17.6109 9.505 17.4943C7.80725 16.1344 6.29296 14.5602 5 12.8109M10 17.6693V4.33594"
		stroke={color}
		stroke-width="1.5"
		stroke-linecap="round"
		stroke-linejoin="round"
	/>
</svg>
