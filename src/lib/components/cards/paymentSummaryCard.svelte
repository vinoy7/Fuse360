<script>
    import { formatAndSplitMonetaryValue, formatSignedMonetaryValue } from "$lib/utils/GlobalUtilityFunction";
    import { paymentLedgerEntryLabel } from "$lib/utils/constants/payment";

    let {
        taxableAmount = 0,
        nonTaxableAmount = 0,
        vat = 0,
        total = 0,
        amountReceived = 0,
        source = '',
        currency = 'SR',
        totalAmountColor,
        totalAmountFontSize,
        allocations = null,
        // Discounted orders lead with Subtotal and Discount above the tax breakdown.
        subtotalAmount = 0,
        discountAmount = 0,
        discountLabel = 'Discount',
    } = $props();

    const hasDiscount = $derived(discountAmount > 0);
    const subtotalSplit = $derived(formatAndSplitMonetaryValue(subtotalAmount));
    const discountSplit = $derived(formatAndSplitMonetaryValue(discountAmount));

    // Per-payment ledger. Each entry carries its own running balance, so the card
    // renders a receipt-by-receipt history instead of one collapsed total.
    // Falls back to the single-line layout when no ledger was supplied.
    const hasLedger = $derived(Array.isArray(allocations) && allocations.length > 0);

    const isPendingPayment = $derived(source === 'Pending Payment');
    const isPaid = $derived(source === 'Paid');
    const isPaymentModule = $derived(source === 'PaymentModule');
    
    const taxableLabel = $derived(isPaymentModule ? "Amount Pending" : "Taxable Amount");
    const nonTaxableLabel = $derived("Non-Taxable Amount");
    const vatLabel = $derived(isPaymentModule ? "Amount Collected" : "VAT Amount (15%)");
    const totalLabel = $derived(isPaymentModule ? "Pending to Collect" : "Total Amount");

    const displayAmountReceived = $derived(isPaid ? total : amountReceived);
    const amountPending = $derived(total - displayAmountReceived);

    const taxableSplit = $derived(formatAndSplitMonetaryValue(taxableAmount));
    // Addend rows: the sign comes from the value, so a negative reads "- SR 100.00"
    // rather than "+ SR -100.00".
    const nonTaxableSplit = $derived(formatSignedMonetaryValue(nonTaxableAmount));
    const vatSplit = $derived(formatSignedMonetaryValue(vat));
    const totalSplit = $derived(formatAndSplitMonetaryValue(total));
    const receivedSplit = $derived(formatAndSplitMonetaryValue(displayAmountReceived));
    const pendingSplit = $derived(formatAndSplitMonetaryValue(amountPending));
</script>

{#snippet ledgerRow(entry)}
    {@const isReversal = entry.entryType === 'reversal'}
    {@const amountSplit = formatAndSplitMonetaryValue(entry.amount)}
    {@const balanceSplit = formatAndSplitMonetaryValue(entry.postBalance)}
    {@const label = paymentLedgerEntryLabel(entry)}

    <!-- Received reduces the pending balance; a returned payment adds it back. -->
    <div class="flex justify-between items-center">
        <span class="text-[#8C8D8F] text-sm">{label}</span>

        <span class="flex items-baseline text-right">
            <span class="font-medium text-[#262626] text-base">
                {isReversal ? '+' : '-'} {currency} {amountSplit.whole}
            </span>
            <span class="font-medium text-[#262626] text-sm">
                .{amountSplit.decimal}
            </span>
        </span>
    </div>

    <div class="h-px bg-[#E5E7EB] w-full my-1"></div>

    <div class="flex justify-between items-center">
        <span class="text-[#8C8D8F] text-sm">Amount Pending</span>
        <span class="flex items-baseline text-right">
            <span class="font-medium text-[#262626] text-base">
                {currency} {balanceSplit.whole}
            </span>
            <span class="font-medium text-[#262626] text-sm">
                .{balanceSplit.decimal}
            </span>
        </span>
    </div>
{/snippet}

<div class="relative border border-[#E5E7EB] rounded-lg p-4 flex flex-col gap-3 bg-white {isPaid ? 'pb-16' : ''}">

    {#if hasDiscount}
        <div class="flex justify-between items-center">
            <span class="text-[#8C8D8F] text-sm">Subtotal Amount</span>
            <span class="flex items-baseline text-right">
                <span class="font-medium text-[#262626] text-base">
                    {currency} {subtotalSplit.whole}
                </span>
                <span class="font-medium text-[#262626] text-sm">
                    .{subtotalSplit.decimal}
                </span>
            </span>
        </div>

        <div class="flex justify-between items-center">
            <span class="text-[#8C8D8F] text-sm">{discountLabel}</span>
            <span class="flex items-baseline text-right">
                <span class="font-medium text-[#262626] text-base">
                    - {currency} {discountSplit.whole}
                </span>
                <span class="font-medium text-[#262626] text-sm">
                    .{discountSplit.decimal}
                </span>
            </span>
        </div>

        <div class="h-px bg-[#E5E7EB] w-full my-1"></div>
    {/if}

    <!-- Taxable Amount (items with VAT using PriceIncVat) -->
    <div class="flex justify-between items-center">
        <span class="text-[#8C8D8F] text-sm">{taxableLabel}</span>

        <span class="flex items-baseline text-right">
            <span class="font-medium text-[#262626] text-base">
                {currency} {taxableSplit.whole}
            </span>
            <span class="font-medium text-[#262626] text-sm">
                .{taxableSplit.decimal}
            </span>
        </span>
    </div>

    <!-- VAT Amount (15% of taxable) -->
    <div class="flex justify-between items-center ">
        <span class="text-[#8C8D8F] text-sm">{vatLabel}</span>

        <span class="flex items-baseline text-right">
            <span class="font-medium text-[#262626] text-base">
                {vatSplit.sign} {currency} {vatSplit.whole}
            </span>
            <span class="font-medium text-[#262626] text-sm">
                .{vatSplit.decimal}
            </span>
        </span>
    </div>

    <!-- Non-Taxable Amount (items without VAT) -->
    <div class="flex justify-between items-center ">
        <span class="text-[#8C8D8F] text-sm">{nonTaxableLabel}</span>

        <span class="flex items-baseline text-right">
            <span class="font-medium text-[#262626] text-base">
                {nonTaxableSplit.sign} {currency} {nonTaxableSplit.whole}
            </span>
            <span class="font-medium text-[#262626] text-sm">
                .{nonTaxableSplit.decimal}
            </span>
        </span>
    </div>

    <div class="h-px bg-[#E5E7EB] w-full my-1"></div>

    <!-- Total Amount = Taxable + NonTaxable + VAT -->
    <div class="flex justify-between items-center">
        <span
            class="font-medium"
            style="
                color: {(isPendingPayment || isPaid) ? '#8C8D8F' : (totalAmountColor ?? '#262626')};
                font-size: {(isPendingPayment || isPaid) ? '14' : (totalAmountFontSize ?? 14)}px;
            "
        >
            {totalLabel}
        </span>

        <span class="flex items-baseline text-right">
            <span class="font-medium text-[#262626] text-base">
                {currency} {totalSplit.whole}
            </span>
            <span class="font-medium text-[#262626] text-sm">
                .{totalSplit.decimal}
            </span>
        </span>
    </div>

    {#if hasLedger && (isPendingPayment || isPaid)}
        <!-- One received/returned pair per payment, each with its own balance. -->
        {#each allocations as entry (entry.id)}
            {@render ledgerRow(entry)}
        {/each}

        {#if isPaid}
            <div
                class="absolute bottom-0 left-0 w-full p-2 flex flex-col justify-center items-center gap-3 bg-[#DCFADD] rounded-b-lg"
            >
                <span
                    class="text-[#0E8F53] text-sm font-medium"
                >
                    This Invoice is completely paid!
                </span>
            </div>
        {/if}

    {:else if isPendingPayment}
        <div class="flex justify-between items-center">
            <span class="text-[#8C8D8F] text-sm">Amount Received</span>
            <span class="flex items-baseline text-right">
                <span class="font-medium text-[#262626] text-base">
                    - {currency} {receivedSplit.whole}
                </span>
                <span class="font-medium text-[#262626] text-sm">
                    .{receivedSplit.decimal}
                </span>
            </span>
        </div>

        <div class="h-px bg-[#E5E7EB] w-full my-1"></div>

        <div class="flex justify-between items-center">
            <span
                class="font-medium"
                style="
                    color: {totalAmountColor ?? '#8C8D8F'};
                    font-size: {totalAmountFontSize ?? 14}px;
                "
            >
                Amount Pending
            </span>

            <span class="flex items-baseline text-right">
                <span class="font-medium text-[#262626] text-base">
                    {currency} {pendingSplit.whole}
                </span>
                <span class="font-medium text-[#262626] text-sm">
                    .{pendingSplit.decimal}
                </span>
            </span>
        </div>

    {:else if isPaid}
        <div class="flex justify-between items-center">
            <span class="text-[#8C8D8F] text-sm">Amount Received</span>
            <span class="flex items-baseline text-right">
                <span class="font-medium text-[#262626] text-base">
                    - {currency} {receivedSplit.whole}
                </span>
                <span class="font-medium text-[#262626] text-sm">
                    .{receivedSplit.decimal}
                </span>
            </span>
        </div>

        <div class="h-px bg-[#E5E7EB] w-full my-1"></div>

        <div class="flex justify-between items-center">
            <span class="text-[#8C8D8F] text-sm font-medium">Amount Pending</span>
            <span class="flex items-baseline text-right">
                <span class="font-medium text-[#262626] text-base">
                    {currency} {pendingSplit.whole}
                </span>
                <span class="font-medium text-[#262626] text-sm">
                    .{pendingSplit.decimal}
                </span>
            </span>
        </div>

        <div
            class="absolute bottom-0 left-0 w-full p-2 flex flex-col justify-center items-center gap-3 bg-[#DCFADD] rounded-b-lg"
        >
            <span
                class="text-[#0E8F53] text-sm font-medium"
            >
                This Invoice is completely paid!
            </span>
        </div>
    {/if}

</div>