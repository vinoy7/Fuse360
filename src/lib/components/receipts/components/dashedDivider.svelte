<script>
	let { marginTop = '28px', marginBottom = '28px', width = '880px', dotted = false } = $props();

	const numericWidth = parseInt(width);
	const isPercent = width.includes('%');
	const dashArray = dotted ? "2 2" : "8 4";
</script>

<div style="margin-top: {marginTop}; margin-bottom: {marginBottom}; {isPercent ? `width: ${width};` : ''}">
	{#if isPercent}
		<svg
			width="100%"
			height="1"
			preserveAspectRatio="none"
			fill="none"
			xmlns="http://www.w3.org/2000/svg"
		>
			<line y1="0.5" x2="100%" y2="0.5" stroke="#262626" stroke-dasharray="8 4" />
		</svg>
	{:else}
		<svg
			{width}
			height="1"
			viewBox="0 0 {numericWidth} 1"
			fill="none"
			xmlns="http://www.w3.org/2000/svg"
		>
			  <line y1="0.5" x2={numericWidth} y2="0.5" stroke="#262626" stroke-dasharray={dashArray} />
		</svg>
	{/if}
</div>
