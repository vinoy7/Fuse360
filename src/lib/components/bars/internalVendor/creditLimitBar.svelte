<script>
    import { formatAndSplitMonetaryValue } from "$lib/utils/GlobalUtilityFunction";

    let {
        creditLimit = 0,
        showTitle= false,
        totalDue = 0,
        widthClass = "w-[220px]",
        // Vendor Details drawer wants the amounts at 16px / 14px decimals;
        // the compact table/card usages keep the smaller default.
        largeAmounts = false
    } = $props();

    let wholeSize = $derived(largeAmounts ? 'text-base' : 'text-sm');
    let remainingDecimalSize = $derived(largeAmounts ? 'text-sm' : 'text-[10px]');
    let limitDecimalSize = $derived(largeAmounts ? 'text-sm' : 'text-xs');

    function parseMonetary(val) {
        if (!val) return 0;
        if (typeof val === 'number') return val;
        const numStr = String(val).replace(/[^0-9.-]/g, '');
        return parseFloat(numStr) || 0;
    }

    let limitVal = $derived(Math.abs(parseMonetary(creditLimit)));
    let dueVal = $derived(parseMonetary(totalDue));

    // dueVal is signed: negative means the vendor owes money (outstanding debt),
    // which consumes the credit limit. Positive means a surplus/advance credit;
    // the order-creation flow grants extra capacity for it, but this bar's display
    // is capped at the limit so it never reads as more than "fully available".
    let usedVal = $derived(dueVal < 0 ? Math.abs(dueVal) : 0);
    let remainingAmount = $derived(Math.max(0, limitVal - usedVal));

    let usagePercent = $derived(
        limitVal === 0 ? 0 : Math.min(100, (usedVal / limitVal) * 100)
    );

    let remainingPercent = $derived(
        limitVal === 0 ? 100 : (remainingAmount / limitVal) * 100
    );
    
    // Grey when full (no usage), blue normally, red when less than 20% remaining
    let creditBarClass = $derived(
        usedVal === 0 
            ? 'bg-[#EDEDED]' 
            : remainingPercent < 20 
                ? 'bg-[#0A84FF]' //in case it needs to be changed again.
                : 'bg-[#0A84FF]'
    );

    let remaining = $derived(formatAndSplitMonetaryValue(remainingAmount));
    let limit = $derived(formatAndSplitMonetaryValue(limitVal));
</script>

<div class="flex flex-col gap-2 {widthClass}">
{#if showTitle}
<p class="text-sm text-[#8C8D8F] font-medium">Credit Limit</p>
{/if}
    {#if limitVal === 0}
        <div class="relative h-1 w-full bg-[#EDEDED] rounded-lg"></div>
        <div class="flex items-baseline gap-1 truncate tracking-tight">
            <div class="flex items-baseline shrink-0 {wholeSize} font-medium leading-4 tracking-[-0.24px] text-[#262626]">
                <span>SR 0</span>
                <span class="{remainingDecimalSize} tracking-[-0.2px]">.00</span>
            </div>
        </div>
    {:else}
        <div class="relative h-1 w-full bg-[#EDEDED] rounded-lg flex items-center overflow-hidden">
            {#if usedVal > 0}
                <div 
                    class="transition-all duration-500 rounded-full h-1 min-w-1 {creditBarClass}" 
                    style="width: {usagePercent}%"
                ></div>
            {/if}
        </div>
        
        <div class="flex items-baseline gap-1 truncate tracking-tight">
            <div class="flex items-baseline shrink-0 {wholeSize} font-medium leading-4 tracking-[-0.24px] text-[#262626]">
                <span>SR {remaining.whole}</span>
                <span class="{remainingDecimalSize} tracking-[-0.2px]">.{remaining.decimal}</span>
                <span class="ml-1">left</span>
            </div>

            <div class="flex items-baseline truncate text-[#8C8D8F]">
                <span class="{wholeSize} font-medium leading-4 tracking-[-0.24px] whitespace-pre">
                    of SR {limit.whole}
                </span>
                <span class="{limitDecimalSize} font-medium leading-4 tracking-[-0.2px]">
                    .{limit.decimal}
                </span>
            </div>
        </div>
    {/if}
</div>