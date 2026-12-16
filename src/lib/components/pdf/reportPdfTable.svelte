<script>
    let {
        rowLabelHeader = 'Vendors',
        columns = [], // [{ key, label, width?, align? }] — width/align fall back to columnWidth/'left'
        rows = [], // [{ label, cells: { [key]: { qty, amount } | string | number }, total? }]
        totalRow = null, // { label: 'Total', cells: {...}, total? } | null
        totalRowClass = 'bg-[#EDEDED]',
        rowLabelWidth = 199,
        columnWidth = 136,
        totalWidth = 130,
        rowHeight = 47,
        headerRowHeight = null,
        totalRowHeight = null,
        showTotalColumn = true,
        showRowDividers = true,
        rowLabelHeaderClass = 'text-sm font-semibold',
        totalLabelClass = 'text-base font-semibold',
        totalCellClass = 'text-xs font-medium'
    } = $props();

    let gridTemplate = $derived(
        [
            `${rowLabelWidth}px`,
            ...columns.map((col) => `${col.width ?? columnWidth}px`),
            ...(showTotalColumn ? [`${totalWidth}px`] : [])
        ].join(' ')
    );
    let cellHeightStyle = $derived(`height: ${rowHeight}px;`);
    let headerHeightStyle = $derived(`height: ${headerRowHeight ?? rowHeight}px;`);
    let totalHeightStyle = $derived(`height: ${totalRowHeight ?? rowHeight}px;`);

    const ALIGN_CLASS = { left: 'justify-start text-left', center: 'justify-center text-center', right: 'justify-end text-right' };
    function headerAlign(col) {
        return ALIGN_CLASS[col.align ?? 'left'];
    }

    function isPairValue(value) {
        return value !== null && typeof value === 'object';
    }
    function cellLayoutClass(value, col) {
        return isPairValue(value) ? 'flex-col justify-center gap-0.5' : `items-center ${ALIGN_CLASS[col.align ?? 'left']}`;
    }

    function colBorderClass(idx) {
        return !showTotalColumn && idx === columns.length - 1 ? '' : 'border-r';
    }
</script>

<div class="w-fit overflow-hidden border border-[#262626]" data-measure-width>
    <div class="grid border-b border-[#262626]" style="grid-template-columns: {gridTemplate};">
        <div class="flex items-center border-r border-[#262626] px-3 {rowLabelHeaderClass} text-[#262626]" style={headerHeightStyle}>{rowLabelHeader}</div>
        {#each columns as col, idx (col.key)}
            <div class="flex items-center {headerAlign(col)} {colBorderClass(idx)} border-[#262626] px-3 text-xs font-semibold text-[#262626]" style={headerHeightStyle}>{col.label}</div>
        {/each}
        {#if showTotalColumn}
            <div class="flex items-center px-3 text-sm font-semibold text-[#262626]" style={headerHeightStyle}>Total</div>
        {/if}
    </div>

    {#each rows as row, index (row.label + index)}
        <div
            class="grid {showRowDividers && index < rows.length - 1 ? 'border-b border-[#262626]' : ''}"
            style="grid-template-columns: {gridTemplate};"
        >
            <div class="flex items-center border-r border-[#262626] px-3 text-xs font-normal text-[#262626]" style={cellHeightStyle}>{row.label}</div>
            {#each columns as col, idx (col.key)}
                {@const value = row.cells[col.key]}
                <div class="flex {cellLayoutClass(value, col)} {colBorderClass(idx)} border-[#262626] px-3 text-xs font-normal leading-tight text-[#262626]" style={cellHeightStyle}>
                    {#if isPairValue(value)}
                        <p>{value?.qty ?? '-'}</p>
                        <p>{value?.amount ?? '-'}</p>
                    {:else}
                        <p>{value ?? '-'}</p>
                    {/if}
                </div>
            {/each}
            {#if showTotalColumn}
                <div class="flex items-center px-3 text-xs font-normal text-[#262626]" style={cellHeightStyle}>{row.total}</div>
            {/if}
        </div>
    {/each}

    {#if totalRow}
        <div class="grid {totalRowClass}" style="grid-template-columns: {gridTemplate};">
            <div class="flex items-center border-r border-t border-[#262626] px-3 {totalLabelClass} text-[#262626]" style={totalHeightStyle}>{totalRow.label}</div>
            {#each columns as col, idx (col.key)}
                {@const value = totalRow.cells[col.key]}
                <div class="flex {cellLayoutClass(value, col)} {colBorderClass(idx)} border-t border-[#262626] px-3 {totalCellClass} leading-tight text-[#262626]" style={totalHeightStyle}>
                    {#if isPairValue(value)}
                        <p>{value?.qty ?? '-'}</p>
                        <p>{value?.amount ?? '-'}</p>
                    {:else}
                        <p>{value ?? '-'}</p>
                    {/if}
                </div>
            {/each}
            {#if showTotalColumn}
                <div class="flex items-center px-3 text-xs border-t border-[#262626] font-medium text-[#262626]" style={totalHeightStyle}>{totalRow.total}</div>
            {/if}
        </div>
    {/if}
</div>
