<script>
	import TooltipComponent from './tooltipComponent.svelte';
	import { portal } from '$lib/actions/portal.js';

	// Shows `text` in the standard tooltip, centred below whatever it wraps, on
	// hover or keyboard focus. Kept inside the viewport near the screen edges.
	// maxWidth (e.g. '200px') wraps long text instead of one long line;
	// textAlign aligns those lines.
	let { text, gap = 6, maxWidth = null, textAlign = null, children } = $props();

	const EDGE = 8;

	let anchor = $state(null);
	let visible = $state(false);
	let tooltipWidth = $state(0);
	let rect = $state(null);

	let top = $derived(rect ? rect.bottom + gap : 0);
	let left = $derived.by(() => {
		if (!rect) return 0;
		const centred = rect.left + rect.width / 2 - tooltipWidth / 2;
		return Math.min(Math.max(centred, EDGE), window.innerWidth - tooltipWidth - EDGE);
	});

	function show() {
		rect = anchor?.getBoundingClientRect() ?? null;
		visible = true;
	}

	function hide() {
		visible = false;
	}
</script>

<span
	bind:this={anchor}
	class="inline-flex"
	role="presentation"
	onmouseenter={show}
	onmouseleave={hide}
	onfocusin={show}
	onfocusout={hide}
>
	{@render children?.()}
</span>

{#if visible && text}
	<div
		use:portal
		bind:clientWidth={tooltipWidth}
		class="pointer-events-none fixed z-9999 w-max"
		style="top: {top}px; left: {left}px;"
		role="tooltip"
	>
		<TooltipComponent textContent={text} {maxWidth} {textAlign} />
	</div>
{/if}
