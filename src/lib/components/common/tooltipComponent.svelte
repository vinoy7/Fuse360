<script>
	let {
		variant = "black",
		bgColor,
		textColor,
		textSize = "14px",
		textContent = "",
		htmlContent = false,
		paddingX = "12px",
		paddingY = "8px",
        translateX = "0",
        items = null,
        sortAlphabetically = false,
        // White variant only: label above value, 16px between items.
        stacked = false,
        width = null,
        // Plain text only: caps the width and lets the text wrap onto more lines.
        maxWidth = null,
        // Plain text only: 'center' etc. Left as the browser default when unset.
        textAlign = null,
	} = $props();

	let isWhite = $derived(variant === "white");
	let resolvedBg = $derived(bgColor ?? (isWhite ? "#FFFFFF" : "#1E1E1F"));
	let resolvedText = $derived(textColor ?? (isWhite ? "#262626" : "#FFFFFF"));

	const ITEMS_PER_COLUMN = 15;
	const COLUMN_THRESHOLD = 25;

	let displayItems = $derived.by(() => {
		if (!items || !sortAlphabetically) return items;
		return [...items].sort((a, b) => String(a).localeCompare(String(b), undefined, { sensitivity: "base" }));
	});

	let itemColumns = $derived.by(() => {
		if (!displayItems || !sortAlphabetically || displayItems.length <= COLUMN_THRESHOLD) return null;
		const columns = [];
		for (let i = 0; i < displayItems.length; i += ITEMS_PER_COLUMN) {
			columns.push(displayItems.slice(i, i + ITEMS_PER_COLUMN));
		}
		return columns;
	});
</script>

<div
    style="background-color: {resolvedBg};
         padding: {paddingY} {paddingX};
         transform: translateX({translateX});
         {width ? `width: ${width};` : ''}
         {maxWidth ? `max-width: ${maxWidth};` : ''}"
    class={isWhite
        ? "rounded-lg shadow-[0px_0px_10px_0px_#00000014,0px_2px_4px_0px_#0000000A] min-w-[180px]"
        : "rounded-md px-2.5 py-2"}
>
    {#if itemColumns}
        <div class="flex" style="gap: 16px;">
            {#each itemColumns as column}
                <ul class="flex flex-col gap-2">
                    {#each column as item}
                        <li style="color:{resolvedText};font-size: {textSize}" class="whitespace-nowrap font-medium list-none">
                            {item}
                        </li>
                    {/each}
                </ul>
            {/each}
        </div>
    {:else if displayItems && isWhite && stacked}
        <ul class="flex flex-col gap-4">
            {#each displayItems as item}
                <li class="flex list-none flex-col gap-1">
                    <span class="text-[14px] font-normal text-[#8C8D8F]">{item.label}</span>
                    <span class="text-[16px] font-medium text-[#262626]">{item.value}</span>
                </li>
            {/each}
        </ul>
    {:else if displayItems}
        <ul class="flex flex-col gap-2">
            {#each displayItems as item}
                {#if isWhite && typeof item === "object"}
                    <li class="flex list-none items-center justify-between">
                        <span class="whitespace-nowrap text-sm font-normal text-[#8C8D8F]">{item.label}</span>
                        <span class="ml-6 whitespace-nowrap text-sm font-medium text-[#262626]">{item.value}</span>
                    </li>
                {:else}
                    <li style="color:{resolvedText};font-size: {textSize}" class="whitespace-nowrap font-medium list-none">
                        {item}
                    </li>
                {/if}
            {/each}
        </ul>
    {:else}
        <p style="color:{resolvedText};font-size: {textSize};{textAlign ? ` text-align: ${textAlign};` : ''}" class="{maxWidth ? 'whitespace-normal' : 'whitespace-nowrap'} font-medium">
            {#if htmlContent}
                {@html textContent}
            {:else}
                {textContent}
            {/if}
        </p>
    {/if}
</div>
