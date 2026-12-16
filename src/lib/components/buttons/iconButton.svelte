<script>
	import { COMMON_ICONS } from '$lib/components/icons/common/index.js';
	import TooltipComponent from '$lib/components/common/tooltipComponent.svelte';

	let {
		icon = 'filter',
		iconSize = 24,
		iconColor = '#623CEA',
		onclick = () => {},
		disabled = false,
		// Swaps the icon for a spinner and blocks clicks while an action runs.
		loading = false,
		ariaLabel = 'Icon button',
		size = 40,
		borderRadius = '8px',
		padding = '8px',
		borderWidth = '1px',
		borderColor = '#623CEA',
		hoverBorderColor = '#4E30BB',
		hoverBgColor = '#F3F0FF',
		showTooltip = true,
		tooltipText = 'Filters',
		translateX = '0',
		// PROTO: centres the tooltip on the button instead of the default left offset.
		tooltipCentered = false
	} = $props();

	let isHovered = $state(false);
	let buttonEl = $state(null);
	let tooltipTop = $state(0);
	let tooltipLeft = $state(0);
	const Icon = $derived(COMMON_ICONS[icon]);
	const isInactive = $derived(disabled || loading);

	function handleMouseEnter() {
		isHovered = true;
		if (!buttonEl) return;
		const rect = buttonEl.getBoundingClientRect();
		// PROTO: no room below (drawer footer) -> show the tooltip above the button.
		tooltipTop = rect.bottom + 48 > window.innerHeight ? rect.top - 43 : rect.bottom + 6;
		tooltipLeft = tooltipCentered ? rect.left + rect.width / 2 : rect.left - 12;
	}

	// Portals the tooltip to <body> so it renders in a fixed, top-level stacking
	// context instead of getting clipped or painted-over by whatever sits below
	// the button locally (e.g. a table header right underneath it).
	function portal(node) {
		document.body.appendChild(node);
		return {
			destroy() {
				node.parentNode?.removeChild(node);
			}
		};
	}
</script>

<div class="relative inline-flex items-center justify-center">
	<button
		type="button"
		bind:this={buttonEl}
		{onclick}
		disabled={isInactive}
		aria-label={ariaLabel}
		aria-busy={loading}
		onmouseenter={handleMouseEnter}
		onmouseleave={() => (isHovered = false)}
		style="width: {size}px; height: {size}px; border-radius: {borderRadius}; padding: {padding}; border-width: {borderWidth}; border-style: solid; border-color: {isInactive
			? '#D7CCFF'
			: isHovered
				? hoverBorderColor
				: borderColor}; background-color: {!isInactive && isHovered ? hoverBgColor : '#FFFFFF'};"
		class="box-border flex items-center justify-center transition-colors duration-200 {isInactive
			? 'cursor-not-allowed'
			: 'cursor-pointer'}"
	>
		{#if loading}
			<svg
				width="20"
				height="20"
				viewBox="0 0 20 20"
				fill="none"
				xmlns="http://www.w3.org/2000/svg"
				class="animate-spin"
			>
				<path
					d="M20 10C20 15.5228 15.5228 20 10 20C4.47715 20 0 15.5228 0 10C0 4.47715 4.47715 0 10 0C15.5228 0 20 4.47715 20 10ZM2 10C2 14.4183 5.58172 18 10 18C14.4183 18 18 14.4183 18 10C18 5.58172 14.4183 2 10 2C5.58172 2 2 5.58172 2 10Z"
					fill="#F3F0FF"
				/>
				<path
					d="M10 0C8.35549 -1.96106e-08 6.73636 0.405571 5.28603 1.18079C3.8357 1.956 2.59894 3.07694 1.6853 4.4443C0.771663 5.81166 0.209343 7.38324 0.0481528 9.01983C-0.113037 10.6564 0.131878 12.3075 0.761204 13.8268C1.39053 15.3462 2.38484 16.6868 3.65607 17.7301C4.92729 18.7734 6.43619 19.487 8.0491 19.8079C9.66201 20.1287 11.3291 20.0468 12.9028 19.5694C14.4765 19.092 15.9082 18.2339 17.0711 17.0711L15.6569 15.6569C14.7266 16.5871 13.5812 17.2736 12.3223 17.6555C11.0633 18.0374 9.72961 18.1029 8.43928 17.8463C7.14895 17.5896 5.94183 17.0187 4.92485 16.1841C3.90787 15.3495 3.11242 14.2769 2.60896 13.0615C2.1055 11.846 1.90957 10.5251 2.03852 9.21586C2.16747 7.90659 2.61733 6.64933 3.34824 5.55544C4.07916 4.46155 5.06856 3.5648 6.22883 2.94463C7.38909 2.32446 8.68439 2 10 2V0Z"
					fill="#623CEA"
				/>
			</svg>
		{:else}
			<Icon size={iconSize} color={iconColor} />
		{/if}
	</button>
</div>

{#if showTooltip && isHovered && !isInactive}
	<div use:portal class="fixed z-9999 whitespace-nowrap" style="top: {tooltipTop}px; left: {tooltipLeft}px; {tooltipCentered ? 'transform: translateX(-50%);' : ''}">
		<TooltipComponent textContent={tooltipText} {translateX} />
	</div>
{/if}
