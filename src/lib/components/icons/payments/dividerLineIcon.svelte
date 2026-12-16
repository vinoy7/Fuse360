<script>
	let { size = 200, class: className = '' } = $props();
</script>

<svg width={size} height={size / 200} viewBox="0 0 200 1" fill="none" xmlns="http://www.w3.org/2000/svg" class={className}>
	<path fill-rule="evenodd" clip-rule="evenodd" d="M200 1H0V0H200V1Z" fill="url(#paint0_linear_15679_152001)"/>
	<defs>
		<linearGradient id="paint0_linear_15679_152001" x1="0" y1="1.5" x2="200" y2="1.5" gradientUnits="userSpaceOnUse">
			<stop stop-color="#E3E3E5" stop-opacity="0" />
			<stop offset="0.5" stop-color="#E3E3E5" />
			<stop offset="1" stop-color="#E3E3E5" stop-opacity="0" />
		</linearGradient>
	</defs>
</svg>
