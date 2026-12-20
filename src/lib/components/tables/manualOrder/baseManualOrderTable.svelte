<script>
    import EmptyState from '../emptyState.svelte';
    import SortableHeader from '../sortableHeader.svelte';
    import SkeletonLine from '$lib/components/loading/skeletonLoader/skeletonLine.svelte';
    import RowArrowIcon from '$lib/components/icons/delivery/rowArrowIcon.svelte';
    import { pageScroll } from '$lib/actions/pageScroll.js';

    let { 
        isLoading = false, 
        data = [], 
        columns = [],
        onRowClick,
        cell,
        emptyTitle = "No data available",
        emptySubtitle = "Data will appear here once available.",
        emptyImage = "/manualOrders.svg",
        emptyIcon = null,
        emptyMaxWidth = "343px",
        actionColumnWidth = "5.70%",
        actionColumn = "show", 
        highlightedPaymentId = null,
        initialSort = { key: null, direction: null },
        rowClass = () => '' 
    } = $props();

    let currentSort = $state(initialSort);

    let isTableSortable = $derived(data.length > 1);
 
    let activeDropdown = $state(null);

    // A number, or a plain numeric string such as a DB amount ("1234.50");
    // null for anything else, which then sorts as text.
    function toSortNumber(value) {
        if (typeof value === 'number') return Number.isFinite(value) ? value : null;
        if (typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value.trim())) return Number(value);
        return null;
    }

    let sortedItems = $derived.by(() => {
        if (!data || data.length === 0) return [];
        
        const items = [...data]; 
        
        if (!currentSort.key) return items;

        const activeColumn = columns.find(col => col.key === currentSort.key);
        const sortBy = activeColumn?.sortBy || currentSort.key;
        // sortBy is a field name, or a function returning the value to sort on.
        const valueOf = typeof sortBy === 'function' ? sortBy : (item) => item[sortBy];

        return items.sort((a, b) => {
            const valA = valueOf(a);
            const valB = valueOf(b);

            // Blank values stay at the bottom in either direction.
            const emptyA = valA === null || valA === undefined || valA === '';
            const emptyB = valB === null || valB === undefined || valB === '';
            if (emptyA || emptyB) return emptyA === emptyB ? 0 : emptyA ? 1 : -1;

            // Amounts must compare as numbers: as text, 100.5 sorts below 100.25
            // and -50 sorts next to 50.
            const numA = toSortNumber(valA);
            const numB = toSortNumber(valB);
            let comparison;
            if (numA !== null && numB !== null) {
                comparison = numA - numB;
            } else {
                const strA = valA !== null && valA !== undefined ? String(valA) : '';
                const strB = valB !== null && valB !== undefined ? String(valB) : '';
                comparison = strA.localeCompare(strB, undefined, { numeric: true, sensitivity: 'base' });
            }
            return currentSort.direction === 'asc' ? comparison : -comparison;
        });
    });

    const hasData = $derived(sortedItems.length > 0);
    const totalColumns = $derived(columns.length + (actionColumn === 'show' ? 1 : 0)); 

    let highlightedItem = $derived(data.find(item => String(item.id) === String(highlightedPaymentId) || String(item._dbId) === String(highlightedPaymentId) || String(item.transactionToken) === String(highlightedPaymentId)));
    function checkHighlight(item) {
        if (!highlightedPaymentId) return false;
        
        const highlightStr = String(highlightedPaymentId);
        
        if (String(item.id) === highlightStr || 
            String(item._dbId) === highlightStr || 
            String(item.transactionToken) === highlightStr) {
            return true;
        }
        
        if (highlightedItem?.creditNoteType === 'Crate Collection' && item.creditNoteType === 'Crate Collection') {
            if (item.transactionToken && highlightedItem.transactionToken && item.transactionToken === highlightedItem.transactionToken) return true;
        
            if (item.groupId && highlightedItem.groupId && item.groupId === highlightedItem.groupId) return true;
            
            if (item.date === highlightedItem.date && item.subText === highlightedItem.subText && item.collectionVehicle === highlightedItem.collectionVehicle) return true;
        }
        
        return false;
    }
</script>

<div class="w-full h-full rounded-lg border border-[#EDEDED] relative flex flex-col overflow-hidden bg-white">
    
    <div>
        <table class="w-full border-collapse table-fixed">
            <thead>
                <tr class="h-10 bg-white border-b border-[#EDEDED]">
                    {#each columns as col}
                        <th class="p-0 align-top" style:width={col.width}>
                            <SortableHeader
                                label={col.label}
                                sortKey={col.key}
                                bind:currentSort
                                bind:activeDropdown={activeDropdown}
                                sortOptions={col.sortOptions}
                                hasData={hasData}
                                isSortableColumn={col.sortable !== false && isTableSortable}
                            />
                        </th>
                    {/each}

                    {#if actionColumn === 'show'}
                        <th class="p-0 align-top" style:width={actionColumnWidth}>
                            <div class="flex items-center gap-1.5 px-3 py-2.5 h-10 bg-[#F4F4F5]"></div>
                        </th>
                    {/if}
                </tr>
            </thead>
        </table>
    </div>
    <div class="flex-1 overflow-x-auto overflow-y-auto bg-white" use:pageScroll>
        <table class="w-full border-collapse table-fixed" class:h-full={!hasData && !isLoading}>
            <tbody class:h-full={!hasData && !isLoading}>
                    {#if isLoading}
                    {#each { length: 8 } as _}
                        <tr class="h-14 border-b border-[#EDEDED]">
                            {#each columns as col}
                                <td class="p-0" style:width={col.width}>
                                    <div class="flex px-4 py-3.5 items-center h-full">
                                        {#if col.key === 'vendor' || col.key === 'createdBy'}
                                            <div class="flex items-center gap-3 w-full">
                                                <SkeletonLine width="32px" height="32px" borderRadius="100%" />
                                                <div class="flex flex-col gap-1">
                                                    <SkeletonLine width="100px" height="12px" />
                                                    <SkeletonLine width="60px" height="10px" />
                                                </div>
                                            </div>
                                        {:else}
                                            <SkeletonLine width="70%" height="14px" />
                                        {/if}
                                    </div>
                                </td>
                            {/each}
                            
                            {#if actionColumn === 'show'}
                                <td class="p-0" style:width={actionColumnWidth}>
                                    <div class="flex p-4 items-center justify-center h-full">
                                        <SkeletonLine width="10px" height="14px" />
                                    </div>
                                </td>
                            {/if}
                        </tr>
                    {/each}
                {:else if !hasData}
                    <tr class="h-full">
                        <td colspan={totalColumns} class="h-full align-middle">
                            <div class="flex items-center justify-center">
                               <EmptyState
                                 icon={emptyIcon}
                                 image={emptyImage}
                                  title={emptyTitle}
                                 subtitle={emptySubtitle}
                                 maxWidth={emptyMaxWidth}
                                 />
                            </div>
                        </td>
                    </tr>
                {:else}
                    {#each sortedItems as item, index (item._raw?._id || `${item.id}-${index}`)}
                      <tr 
                            class="h-14 cursor-pointer border-b border-[#EDEDED] transition-colors duration-200 [&:not(:has([data-no-row-hover]:hover))]:hover:bg-[#FAFAFA] {rowClass(item)}"
                            class:bg-[#FFF9F2]={checkHighlight(item)}
                            onclick={() => onRowClick && onRowClick(item)}
                      >
                            {#each columns as col}
                                <td class="p-0" style:width={col.width}>
                                    <div class="flex px-4 py-3.5 items-center h-full text-sm">
                                        {#if cell}
                                            {@render cell(item, col.key)}
                                        {:else}
                                            <span class:font-medium={col.key === 'id'} class:text-[#262626]={col.key === 'date'}>
                                                {item[col.key]}
                                             </span>
                                        {/if}
                                    </div>
                                </td>
                            {/each}
                            
                            {#if actionColumn === 'show'}
                                <td class="p-0" style:width={actionColumnWidth}>
                                    <div class="flex p-4 items-center justify-center h-full">
                                        <!-- PROTO: hover state on the chevron, same tint as a tertiary button (not in the real app) -->
                                        <span class="flex size-7 shrink-0 items-center justify-center rounded-md transition-colors duration-200 hover:bg-[#F3F0FF]">
                                            <RowArrowIcon size={8} />
                                        </span>
                                    </div>
                                </td>
                            {/if}
                        </tr>
                    {/each}
                {/if}
            </tbody>
        </table>
    </div>
</div>