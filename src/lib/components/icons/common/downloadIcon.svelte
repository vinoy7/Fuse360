<script>
	let { size = 24, color = '#623CEA', class: className = '' } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" class={className}>
	<path
		d="M3 15C3 16.3261 3.52678 17.5979 4.46447 18.5355C5.40215 19.4732 6.67392 20 8 20H16C17.3261 20 18.5979 19.4732 19.5355 18.5355C20.4732 17.5979 21 16.3261 21 15M9 12.188C9.73963 13.1747 10.5981 14.0664 11.556 14.843C11.686 14.947 11.843 15 12 15M12 15C12.1616 15.0002 12.3184 14.9448 12.444 14.843C13.4019 14.0664 14.2604 13.1747 15 12.188M12 15V4"
		stroke={color}
		stroke-width="1.75"
		stroke-linecap="round"
		stroke-linejoin="round"
	/>
</svg>
