<script>
	// Marks a payment row whose money has been reversed.
	//
	// The amber tile is drawn in markup rather than baked into the SVG as a
	// <rect>, so the badge scales from one `size` and the two colours stay
	// overridable. At the default 28px the geometry matches the design: a 28x28
	// tile, 4px radius, 4px padding around a 20x20 glyph.
	let { size = 28, color = '#E07509', background = '#FFF0DB' } = $props();

	// The glyph keeps the design's 20:28 ratio at any size.
	let glyph = $derived(Math.round((size * 20) / 28));
	let radius = $derived(Math.round((size * 4) / 28));
</script>

<span
	class="inline-flex shrink-0 items-center justify-center"
	style="width: {size}px; height: {size}px; border-radius: {radius}px; background: {background};"
>
	<svg
		width={glyph}
		height={glyph}
		viewBox="0 0 20 20"
		fill="none"
		xmlns="http://www.w3.org/2000/svg"
		aria-hidden="true"
	>
		<path
			d="M2.5 10C2.5 14.1422 5.85787 17.5 10 17.5C14.1422 17.5 17.5 14.1422 17.5 10C17.5 5.85787 14.1422 2.5 10 2.5C7.32729 2.5 4.98111 3.89804 3.65284 6.00272M2.74449 2.50063L2.88797 4.2121C2.99132 5.44487 3.04299 6.06124 3.44466 6.40762C3.84633 6.75399 4.43894 6.69321 5.62416 6.57163L7.32783 6.39687"
			stroke={color}
			stroke-width="1.5"
			stroke-linecap="round"
			stroke-linejoin="round"
		/>
	</svg>
</span>
