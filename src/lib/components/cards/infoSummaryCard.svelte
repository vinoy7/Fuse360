<script>
    import TooltipComponent from '$lib/components/common/tooltipComponent.svelte';

    let {
        label,
        value,
        secondaryRightValue,
        icon,
        customValue,
        fontSize = "small",
        labelSize = "text-sm",
        labelWeight = "font-normal",
        valueSize,
        // Status-style values colour their text; everything else stays the
        // default ink.
        valueColor = '#262626',
        bordered = true,
        borderColor = '#E3E3E5',
        borderRadius = '12px'
    } = $props();

    let computedSecondarySize = $derived(valueSize ?? "text-lg");
    let computedPrimarySize = $derived(valueSize ?? (fontSize === 'small' ? 'text-sm' : 'text-base'));

    let containerClasses = $derived(
        `flex h-full flex-col justify-center gap-1 bg-white px-4 py-3 ${bordered ? 'border' : ''}`
    );

    // Full value in a tooltip, but only when it is actually truncated. Fixed
    // positioning keeps it from being clipped by a scrolling parent.
    // svelte-ignore non_reactive_update
    let valueEl;
    let tooltipPos = $state(null);

    function showOverflowTooltip() {
        if (!valueEl || valueEl.scrollWidth <= valueEl.clientWidth) return;
        const rect = valueEl.getBoundingClientRect();
        tooltipPos = { top: rect.bottom + 6, left: rect.left };
    }

    function hideOverflowTooltip() {
        tooltipPos = null;
    }

    let containerStyle = $derived(
        bordered ? `border-color: ${borderColor}; border-radius: ${borderRadius};` : ''
    );
</script>

<div class={containerClasses} style={containerStyle}>
    <span class="{labelSize} {labelWeight} text-[#8C8D8F]">{label}</span>

    <div class="relative flex items-center justify-between {icon ? 'pr-7' : ''}">
        {#if customValue}
            {@render customValue()}
        {:else if secondaryRightValue}
            <span class="truncate {computedSecondarySize} font-medium text-(--Font-Primary)" title={value}>
                {value}
            </span>
            <span class="shrink-0 {computedSecondarySize} font-medium text-(--Font-Primary)">
                {secondaryRightValue}
            </span>
        {:else}
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <span
                bind:this={valueEl}
                class="truncate {computedPrimarySize} font-medium"
                style="color: {valueColor};"
                onmouseenter={showOverflowTooltip}
                onmouseleave={hideOverflowTooltip}
            >
                {value}
            </span>
            {#if tooltipPos}
                <div class="pointer-events-none fixed z-50" style="top: {tooltipPos.top}px; left: {tooltipPos.left}px;">
                    <TooltipComponent textContent={value} />
                </div>
            {/if}
        {/if}

        {#if icon}
            <!-- Absolutely positioned so the icon (taller than the value's own
                 line-height) never grows this row — and with it, every other
                 card sharing this grid row — to fit it. -->
            <div class="absolute top-1/2 right-0 -translate-y-1/2">
                {@render icon()}
            </div>
        {/if}
    </div>
</div>