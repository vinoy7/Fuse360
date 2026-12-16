<script>
    import { formatAndSplitMonetaryValue } from '$lib/utils/GlobalUtilityFunction';
    import InvoiceStatusPill from '../pill/invoiceStatusPill.svelte';
    import CreditLimitBar from '../bars/internalVendor/creditLimitBar.svelte';

    let { 
        isPaymentsModule = false, 
        amountPending = 0,       
        amountOverdue = 0,       
        pendingPaymentCount = 0,
        partiallyPaidCount = 0,
        creditLimit = 100000      
    } = $props();

    const COLORS = {
        NEGATIVE: 'text-[#E72D2D]',
        POSITIVE: 'text-[#0E8F53]',
        NEUTRAL: 'text-[#262626]',
    };

    const absAmountPending = $derived(Math.abs(amountPending));
    const pendingParts = $derived(formatAndSplitMonetaryValue(absAmountPending));
    
    // Sign convention flipped: what used to render '+' now renders '-' and vice
    // versa; colours are unchanged.
    const pendingFormatConfig = $derived.by(() => {
        if (amountPending < 0) {
            return { color: COLORS.NEGATIVE, prefix: '+ SR' };
        }
        if (amountPending > 0) {
            return { color: COLORS.POSITIVE, prefix: '- SR' };
        }
        return { color: COLORS.NEUTRAL, prefix: 'SR' };
    });

    const absOverdue = $derived(Math.abs(amountOverdue));
    const overdueParts = $derived(formatAndSplitMonetaryValue(absOverdue));

    const hasDueInvoices = $derived(pendingPaymentCount > 0 || partiallyPaidCount > 0);
</script>

<div class="flex w-full flex-col items-center justify-center gap-3 rounded-lg border border-[#EDEDED] bg-white p-4">
    
    <div class="flex w-full items-center gap-4">
        <div class="flex flex-1 flex-col items-start gap-1">
            <span class="text-sm font-medium text-[#8C8D8F]">
               Total Due
            </span>
            <div class="flex items-baseline gap-1 {pendingFormatConfig.color}">
                <span class="text-base font-medium">
                    {pendingFormatConfig.prefix}
                </span>
                <div class="flex items-baseline">
                    <span class="text-base font-medium">
                        {pendingParts.whole}
                    </span>
                    <span class="text-sm font-medium">
                        .{pendingParts.decimal}
                    </span>
                </div>
            </div>
        </div>

        <div class="h-10 w-px bg-[#EDEDED]" aria-hidden="true"></div>

        <div class="flex flex-1 flex-col items-start gap-1">
            <span class="text-sm font-medium text-[#8C8D8F]">
                Amount Overdue
            </span>
            <div class="flex items-baseline gap-1 text-[#262626]">
                <span class="text-base font-medium">SR</span>
                <div class="flex items-baseline">
                    <span class="text-base font-medium">
                        {overdueParts.whole}
                    </span>
                    <span class="text-sm font-medium">
                        .{overdueParts.decimal}
                    </span>
                </div>
            </div>
        </div>
    </div>

    <div class="h-px w-full rounded bg-[#EDEDED]" aria-hidden="true"></div>

    <div class="flex w-full flex-col items-start gap-1">
        <span class="text-sm font-medium  text-[#8C8D8F]">
            Due Invoices
        </span>
        {#if hasDueInvoices}
            <div class="flex gap-2">
                {#if partiallyPaidCount > 0}
                    <InvoiceStatusPill count={partiallyPaidCount} type="partial" />
                {/if}
                {#if pendingPaymentCount > 0}
                    <InvoiceStatusPill count={pendingPaymentCount} type="full" />
                {/if}
            </div>
        {:else}
            <span class="text-xl font-medium text-[#262626]">-</span>
        {/if}
    </div>

    <div class="h-px w-full rounded bg-[#EDEDED]" aria-hidden="true"></div>

    <div class="w-full">
        <CreditLimitBar
            showTitle={true}
            totalDue={amountPending} 
            {creditLimit} 
            widthClass="w-full" 
        />
    </div>
</div>