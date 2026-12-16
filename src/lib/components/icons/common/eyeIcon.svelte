<script>
	let { size = 20, class: className = '', color = '#623CEA' } = $props();
</script>

<svg width={size} height={size * 0.8} viewBox="0 0 20 16" fill="none" xmlns="http://www.w3.org/2000/svg" class={className}>
	<path
		d="M18.1847 7.58496C18.1847 9.50209 14.8189 14.2949 9.52985 14.2949C4.24077 14.2949 0.875 9.50209 0.875 7.58496C0.875 5.66783 4.24077 0.875 9.52985 0.875C14.8189 0.875 18.1847 5.66783 18.1847 7.58496ZM12.4148 7.58496C12.4148 9.17316 11.1232 10.4607 9.52985 10.4607C7.93653 10.4607 6.6449 9.17316 6.6449 7.58496C6.6449 5.99676 7.93653 4.70926 9.52985 4.70926C11.1232 4.70926 12.4148 5.99676 12.4148 7.58496Z"
		stroke={color}
		stroke-width="1.75"
		stroke-linecap="round"
		stroke-linejoin="round"
	/>
</svg>
