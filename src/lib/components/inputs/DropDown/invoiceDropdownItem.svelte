<script>
    import CheckBox from '$lib/components/buttons/checkBox.svelte';
    import DueDatePill from '$lib/components/pill/dueDatePill.svelte';
    import { formatAndSplitMonetaryValue } from '$lib/utils/GlobalUtilityFunction';

    let { invoice, currency = 'SR', isSelected = false, onclick } = $props();

    // What's still owed: the full amount when unpaid, the balance when partially paid.
    let amount = $derived(formatAndSplitMonetaryValue(invoice.remainingAmount));
</script>

<button
    type="button"
    onclick={(e) => {
        e.stopPropagation();
        onclick(e);
    }}
    class="group flex w-full items-center gap-x-3 rounded-lg py-2 px-2 text-left transition-colors"
>
    <CheckBox isChecked={isSelected} />

    <div class="flex flex-1 flex-col min-w-0">
        <span class="truncate text-sm text-[#262626]">{invoice.invoiceNumber}</span>
        <div class="flex items-center gap-2 text-sm text-[#8C8D8F]">
            <span>{invoice.invoiceDateLabel}</span>
            <span class="size-1 shrink-0 rounded-full bg-[#E3E3E5]"></span>
            <span>{currency} {amount.whole}<span class="text-xs">.{amount.decimal}</span></span>
        </div>
    </div>

    <DueDatePill label={invoice.dueStatus.label} isOverdue={invoice.dueStatus.isOverdue} />
</button>
