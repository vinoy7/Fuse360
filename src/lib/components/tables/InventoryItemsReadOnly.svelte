<script>
    import { formatAndSplitMonetaryValue } from '$lib/utils/GlobalUtilityFunction';
    import EmptyState from './emptyState.svelte';
    import TooltipComponent from '../common/tooltipComponent.svelte';
    import CustomPriceIcon from '$lib/components/icons/common/customPriceIcon.svelte';

    let { 
        items = [], 
        showCategoryColumn = false, 
        totalItemsAmount = 0,
        isManualOrder = false,
        pkgtoorder = 10,
        enableStickyFooter = false,
        packagetoOrder = 10,
        isVendorInvoicesDrawer = false,
        isCreditNote = false,
        isReviewMode = false,
        isStockAdjustmentMode = false,
        isProforma = false,
        // Orders and credit notes: a Price column in place of Package, with
        // prices set for that order only flagged as custom.
        showPriceColumn = false
    } = $props();

    function unitPriceOf(item) {
        if (item.unitPrice !== null && item.unitPrice !== undefined) return Number(item.unitPrice) || 0;
        return item.qty ? (item.amount || 0) / item.qty : 0;
    }

    // Fixed to the viewport so the table's overflow-hidden doesn't clip it.
    let customPriceTooltip = $state(null);
    function showCustomPriceTooltip(e) {
        const rect = e.currentTarget.getBoundingClientRect();
        customPriceTooltip = { top: rect.bottom + 4, left: rect.left + rect.width / 2 };
    }

    
    // Orders and credit notes count items only; returnables (packaging) are
    // left out of the total count.
    let isOrderFlow = $derived(isManualOrder || isCreditNote || showPriceColumn);

    function getTotalPackages(itemList) {
        if (!itemList || itemList.length === 0) return 0;
        return itemList
            .filter((item) => !isOrderFlow || item.itemType !== 'packaging')
            .reduce((sum, item) => sum + (item.qty || 0), 0);
    }

    let totalPackages = $derived(getTotalPackages(items));
    let totalActualPackages = $derived(items.reduce((sum, item) => sum + (item.actualPackages || 0), 0));
    let totalAmountAdjustment = $derived(items.reduce((sum, item) => sum + (item.amountAdjustment || 0), 0));

    // Packaging lines (crates, bottles) are grouped under their own section and
    // shown with a Deposit/Return suffix, mirroring the Items Available table.
    function itemLabel(item) {
        if (item?.itemType !== 'packaging') return item?.name;
        const mode = item.packagingMode === 'return' ? 'Return' : 'Deposit';
        return `${item.name} – ${mode}`;
    }

    let itemRows = $derived(items.filter((item) => item.itemType !== 'packaging'));
    let packagingRows = $derived(items.filter((item) => item.itemType === 'packaging'));
    // The review/detail table always labels its groups: "Items", "Returnables", or
    // both — whichever is present. Stock Adjustment is no exception: its review
    // splits the adjusted rows the same way every other inventory type does.
    let showSections = $derived(items.length > 0);
    let sectionColspan = $derived(isStockAdjustmentMode ? 4 : (showCategoryColumn ? 5 : 4));

    // Sign kept separate from the digits (rather than baked into one string) so
    // the sign can sit in a fixed-width slot in the markup — that's what lines
    // up a zero row's leading digit with the "1" in "+1,725.00" a row above it,
    // and gives the sign visible breathing room instead of hugging the digit.
    function amountAdjustmentParts(amount) {
        const rounded = +(amount || 0).toFixed(2);
        const sign = rounded > 0 ? '+' : rounded < 0 ? '-' : '';
        const { whole, decimal } = formatAndSplitMonetaryValue(Math.abs(rounded));
        return { sign, whole, decimal };
    }

    function pkgAdjustmentParts(value) {
        const rounded = value || 0;
        const sign = rounded > 0 ? '+' : rounded < 0 ? '-' : '';
        return { sign, digits: Math.abs(rounded).toLocaleString() };
    }

    function getWholePart(amount) {
        return formatAndSplitMonetaryValue(amount || 0).whole?.toString() || '0';
    }

    function getDecimalPart(amount) {
        return formatAndSplitMonetaryValue(amount || 0).decimal?.toString() || '00';
    }
</script>

{#snippet amountAdjustmentDisplay(amount)}
    {@const parts = amountAdjustmentParts(amount)}
    <span class="flex items-baseline text-[#262626]">
        <span class="inline-block text-left text-base font-medium" style="width: {isReviewMode ? '14px' : '10px'};">{parts.sign}</span><span class="text-base font-medium">{parts.whole}</span><span class="{isReviewMode ? 'text-sm font-normal' : 'text-xs font-medium'}">.{parts.decimal}</span>
    </span>
{/snippet}

{#snippet rowSignedAmount(amount)}
    {@const parts = amountAdjustmentParts(amount)}
    <span class="inline-flex items-baseline">
        <span class="inline-block text-left" style="width: 10px;">{parts.sign}</span><span>{parts.whole}</span><span class="text-xs">.{parts.decimal}</span>
    </span>
{/snippet}

{#snippet rowSignedPkgAdjustment(value)}
    {@const parts = pkgAdjustmentParts(value)}
    <span class="inline-flex items-baseline">
        <span class="inline-block text-left" style="width: 10px;">{parts.sign}</span><span>{parts.digits}</span>
    </span>
{/snippet}

{#snippet priceDisplaySmall(amount)}
    <div class="flex flex-nowrap items-baseline text-[#262626] w-full tracking-tight" title="SR {amount || 0}">
        <span class="text-sm whitespace-nowrap">
            SR {getWholePart(amount)}
        </span>
        <span class="text-xs whitespace-nowrap shrink-0">
            .{getDecimalPart(amount)}
        </span>
    </div>
{/snippet}

{#snippet priceDisplayMedium(amount)}
    <div class="flex flex-nowrap items-baseline text-[#262626] w-full tracking-tight" title="SR {amount || 0}">
        <span class="text-base font-medium whitespace-nowrap">
            SR {getWholePart(amount)}
        </span>
        <span class="text-sm font-medium whitespace-nowrap shrink-0">
            .{getDecimalPart(amount)}
        </span>
    </div>
{/snippet}

{#snippet readonlyRow(item)}
    <tr class="{enableStickyFooter ? 'border-b border-[#EDEDED]' : 'border-b border-[#EDEDED] last:border-b-0'}">
        <td class="px-4 py-4 overflow-hidden max-w-0" style="width: 30.78%;">
            <span class="block truncate text-sm text-[#262626]" title={itemLabel(item)}>{itemLabel(item)}</span>
        </td>
        {#if showCategoryColumn}
            <td class="whitespace-nowrap px-4 py-4 text-sm text-[#262626] capitalize">{item.itemCategory || item.category || '-_-'}</td>
        {/if}

        {#if showPriceColumn}
            <td class="whitespace-nowrap px-4 py-4 text-sm text-[#262626]">
                <span class="inline-flex items-center gap-3">
                    <!-- Fixed minimum width so the Custom Price tags line up across rows. -->
                    <span class="inline-flex min-w-[80px] items-baseline">
                        <span>{formatAndSplitMonetaryValue(unitPriceOf(item)).whole}</span><span class="text-xs">.{formatAndSplitMonetaryValue(unitPriceOf(item)).decimal}</span>
                    </span>
                    {#if item.customPrice}
                        <span
                            class="inline-flex shrink-0"
                            role="img"
                            aria-label="Custom Price"
                            onmouseenter={showCustomPriceTooltip}
                            onmouseleave={() => (customPriceTooltip = null)}
                        >
                            <CustomPriceIcon />
                        </span>
                    {/if}
                </span>
            </td>
        {:else}
            <td class="whitespace-nowrap px-4 py-4 text-sm text-[#262626]">
                {item.pkg || '-'}
            </td>
        {/if}

        <td class="whitespace-nowrap px-4 py-4 text-sm text-[#262626]">{item.qty}</td>
        <td class="whitespace-nowrap px-4 py-4 overflow-hidden">
            {@render priceDisplaySmall(item.amount)}
        </td>
    </tr>
{/snippet}

{#snippet stockAdjustmentRow(item)}
    <tr class="{enableStickyFooter ? 'border-b border-[#EDEDED]' : 'border-b border-[#EDEDED] last:border-b-0'}">
        <td class="px-4 py-4 overflow-hidden max-w-0" style="width: 40.00%;">
            <span class="block truncate text-sm text-[#262626]" title={itemLabel(item)}>{itemLabel(item)}</span>
        </td>
        <td class="whitespace-nowrap px-4 py-4 text-sm text-[#262626]">{item.actualPackages}</td>
        <td class="whitespace-nowrap px-4 py-4 text-sm text-[#262626]">
            {@render rowSignedPkgAdjustment(item.adjustment)}
        </td>
        <td class="whitespace-nowrap px-4 py-4 text-sm text-[#262626]">
            {@render rowSignedAmount(item.amountAdjustment)}
        </td>
    </tr>
{/snippet}

<div class="w-full rounded-xl border border-[#EDEDED] bg-white overflow-hidden {enableStickyFooter ? 'h-full flex flex-col' : ''}">
    
    <div class="overflow-x-auto {enableStickyFooter ? 'grow' : ''}"> 
        <table class="min-w-full table-fixed">
            <thead class="bg-[#F4F4F5]">
                {#if isStockAdjustmentMode}
                    <tr>
                        <th scope="col" class="whitespace-nowrap px-4 py-3 text-left text-xs font-medium text-[#8C8D8F] w-[40.00%]">Name</th>
                        <th scope="col" class="whitespace-nowrap px-4 py-3 text-left text-xs font-medium text-[#8C8D8F] w-[22.00%]">Actual Packages</th>
                        <th scope="col" class="whitespace-nowrap px-4 py-3 text-left text-xs font-medium text-[#8C8D8F] w-[16.00%]">Pkg. Adjustment</th>
                        <th scope="col" class="whitespace-nowrap px-4 py-3 text-left text-xs font-medium text-[#8C8D8F] w-[22.00%]">Amt. Adjustment (SR)</th>
                    </tr>
                {:else}
                    <tr>
                        <th scope="col" class="px-4 py-3 text-left text-xs font-medium text-[#8C8D8F] w-[30.78%]">Name</th>
                        {#if showCategoryColumn}
                            <th scope="col" class="px-4 py-3 text-left text-xs font-medium text-[#8C8D8F]">Category</th>
                        {/if}
                        <th scope="col" class="px-4 py-3 text-left text-xs font-medium text-[#8C8D8F] w-[20.11%]">{showPriceColumn ? 'Price (SR)' : isProforma ? 'Quantity' : 'Package'}</th>
                       <th scope="col" class="px-4 py-3 text-left text-xs font-medium text-[#8C8D8F] w-[21.11%]">
                            {#if isProforma}
                                Packages Available
                            {:else if isCreditNote}
                                {isReviewMode ? 'Packages to Return' : 'Package Returned'}
                                {:else if isVendorInvoicesDrawer}
                                Packages Ordered
                            {:else}
                                {isManualOrder ? 'Packages to Order' : 'Pkg. Received'}
                            {/if}
                        </th>
                        <th scope="col" class="px-4 py-3 text-left text-xs font-medium text-[#8C8D8F] w-[22.99%]">Amount (SR)</th>
                    </tr>
                {/if}
            </thead>
            <tbody class="bg-white divide-y divide-[#EDEDED]">
                {#if items.length > 0}
                    {#if isStockAdjustmentMode}
                        {#if showSections}
                            {#if itemRows.length > 0}
                                <tr class="bg-[#F9FAFB]">
                                    <td colspan={sectionColspan} class="h-8 px-4 text-sm font-medium text-[#262626]">Items</td>
                                </tr>
                                {#each itemRows as item, index (item.name + '-i-' + index)}
                                    {@render stockAdjustmentRow(item)}
                                {/each}
                            {/if}
                            {#if packagingRows.length > 0}
                                <tr class="bg-[#F9FAFB]">
                                    <td colspan={sectionColspan} class="h-8 px-4 text-sm font-medium text-[#262626]">Returnables</td>
                                </tr>
                                {#each packagingRows as item, index (item.name + '-p-' + index)}
                                    {@render stockAdjustmentRow(item)}
                                {/each}
                            {/if}
                        {:else}
                            {#each items as item, index (item.name + '-' + index)}
                                {@render stockAdjustmentRow(item)}
                            {/each}
                        {/if}
                    {:else if showSections}
                        {#if itemRows.length > 0}
                            <tr class="bg-[#F9FAFB]">
                                <td colspan={sectionColspan} class="h-8 px-4 text-sm font-medium text-[#262626]">Items</td>
                            </tr>
                            {#each itemRows as item, index (item.name + item.pkg + '-i-' + index)}
                                {@render readonlyRow(item)}
                            {/each}
                        {/if}
                        {#if packagingRows.length > 0}
                            <tr class="bg-[#F9FAFB]">
                                <td colspan={sectionColspan} class="h-8 px-4 text-sm font-medium text-[#262626]">Returnables</td>
                            </tr>
                            {#each packagingRows as item, index (item.name + item.pkg + '-p-' + index)}
                                {@render readonlyRow(item)}
                            {/each}
                        {/if}
                    {:else}
                        {#each items as item, index (item.name + item.pkg + '-' + index)}
                            {@render readonlyRow(item)}
                        {/each}
                    {/if}
                {:else}
                    <tr>
                        <td colspan={isStockAdjustmentMode ? 4 : (showCategoryColumn ? 5 : 4)} class="px-4 py-12">
                            <div class="flex flex-col items-center justify-center">
                                <EmptyState
                                    title="No items in this order"
                                    subtitle="Items added to this order will appear here."
                                />
                            </div>
                        </td>
                    </tr>
                {/if}
            </tbody>

            {#if !enableStickyFooter}
                <tfoot class="border-t border-[#F4F4F5] bg-white {isProforma ? 'shadow-[0px_-2px_6px_0px_#0000000D]' : 'shadow-sm'}">
                    {#if isStockAdjustmentMode}
                        <tr class="h-12">
                            <td class="p-0"><div class="flex h-12 items-center px-4 text-left text-base font-medium text-[#262626]">Total</div></td>
                            <td class="p-0"><div class="flex h-12 items-center px-4 text-left text-base font-medium text-[#262626]">{totalActualPackages.toLocaleString()}</div></td>
                            <td class="p-0"></td>
                            <td class="p-0"><div class="flex h-12 items-center px-4 text-left">{@render amountAdjustmentDisplay(totalAmountAdjustment)}</div></td>
                        </tr>
                    {:else}
                        <tr class="h-12">
                            <td colspan={showCategoryColumn ? 2 : 1} class="p-0"></td>
                            <td class="p-0"><div class="flex h-12 items-center px-4 text-left text-base font-medium text-[#262626]">Total</div></td>
                            <td class="p-0"><div class="flex h-12 items-center px-4 text-left text-base font-medium text-[#262626]">{totalPackages}</div></td>
                            <td class="p-0 overflow-hidden">
                                <div class="flex h-12 items-center px-4 text-left overflow-hidden">
                                    {@render priceDisplayMedium(totalItemsAmount)}
                                </div>
                            </td>
                        </tr>
                    {/if}
                </tfoot>
            {/if}
        </table>
    </div>

    {#if enableStickyFooter}
        <div class="mt-auto w-full border-t border-[#F4F4F5] bg-white">
            <table class="min-w-full table-fixed">
                <tfoot>
                    {#if isStockAdjustmentMode}
                        <tr class="h-12">
                            <td class="p-0 w-[40.00%]"><div class="flex h-12 items-center px-4 text-left text-base font-medium text-[#262626]">Total</div></td>
                            <td class="p-0 w-[22.00%]"><div class="flex h-12 items-center px-4 text-left text-base font-medium text-[#262626]">{totalActualPackages.toLocaleString()}</div></td>
                            <td class="p-0 w-[16.00%]"></td>
                            <td class="p-0 w-[22.00%]"><div class="flex h-12 items-center px-4 text-left">{@render amountAdjustmentDisplay(totalAmountAdjustment)}</div></td>
                        </tr>
                    {:else}
                        <tr class="h-12">
                            <td class="p-0 w-[36.78%]"></td>
                            <td class="p-0 w-[20.11%]"><div class="flex h-12 items-center px-4 text-left text-base font-medium text-[#262626]">Total</div></td>
                            <td class="p-0 w-[21.11%]"><div class="flex h-12 items-center px-4 text-left text-base font-medium text-[#262626]">{totalPackages}</div></td>
                            <td class="p-0 w-[22.99%] overflow-hidden">
                                <div class="flex h-12 items-center px-4 text-left overflow-hidden">
                                    {@render priceDisplayMedium(totalItemsAmount)}
                                </div>
                            </td>
                        </tr>
                    {/if}
                </tfoot>
            </table>
        </div>
    {/if}
</div>

{#if customPriceTooltip}
    <div
        class="pointer-events-none fixed z-50 -translate-x-1/2"
        style="top: {customPriceTooltip.top}px; left: {customPriceTooltip.left}px;"
    >
        <TooltipComponent textContent="Custom Price" />
    </div>
{/if}
