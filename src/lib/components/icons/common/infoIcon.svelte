<script>
	let { size = 15, color = '#939596', class: className = '' } = $props();
</script>

<svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 15 15" fill="none" class={className}>
	<path
		d="M7.26644 9.93359L7.26644 7.26693M7.26644 4.60026L7.25977 4.60026M0.599772 7.26693C0.599773 3.58503 3.58454 0.600259 7.26644 0.600259C10.9483 0.60026 13.9331 3.58503 13.9331 7.26693C13.9331 10.9488 10.9483 13.9336 7.26644 13.9336C3.58454 13.9336 0.599772 10.9488 0.599772 7.26693Z"
		stroke={color}
		stroke-width="1.2"
		stroke-linecap="round"
		stroke-linejoin="round"
	/>
</svg>
