<script>
	let { size = 16, class: className = '' } = $props();
</script>

<svg
	xmlns="http://www.w3.org/2000/svg"
	width={size}
	height={size}
	viewBox="0 0 16 16"
	fill="none"
	class={className}
>
	<path
		d="M4 12L8 8M8 8L12 4M8 8L4 4M8 8L12 12"
		stroke="#262626"
		stroke-width="1.2"
		stroke-linecap="round"
		stroke-linejoin="round"
	/>
</svg>
