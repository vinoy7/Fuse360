<script>
    // Cheques list, on the same base table as paymentsTable. Rows open the
    // cheque drawer; Pending Deposit rows also carry the two status actions.
    import BaseManualOrderTable from '../manualOrder/baseManualOrderTable.svelte';
    import LottieLoader from '$lib/components/loading/lottieLoader.svelte';
    import PrimaryButton from '$lib/components/buttons/primaryButton.svelte';
    import SmartChequeDrawer from '$lib/components/drawer/payments/smartChequeDrawer.svelte';
    import ChequeStatusFlow from '$lib/components/modal/payments/chequeStatusFlow.svelte';
    import PaymentReceipt from '$lib/components/receipts/payment/paymentReceipt.svelte';
    import NoFilterResultsIcon from '$lib/components/icons/common/noFilterResultsIcon.svelte';
    import { formatAndSplitMonetaryValue, getVendorLogo } from '$lib/utils/GlobalUtilityFunction';
    import { fade, fly } from 'svelte/transition';

    let {
        tableData = [],
        status = 'Pending Deposit',
        isLoading = false,
        isFiltering = false,
        isSearching = false,
        filtersApplied = false,
        highlightedChequeId = null,
        searchQuery = '',
        onChequesChanged
    } = $props();

    let isDrawerOpen = $state(false);
    let selectedCheque = $state(null);
    let statusFlow = $state();
    let receiptPaymentDetails = $state(null);

    // Same receipt as the Payments table prints for this cheque's payment.
    function handlePrintReceipt(cheque) {
        if (receiptPaymentDetails) return;
        const receivedAt = new Date(`${cheque.receivedDate}T${cheque.receivedTime.padStart(5, '0')}:00`);
        receiptPaymentDetails = {
            id: cheque.id,
            vendor: cheque.vendor,
            paymentNumber: cheque.paymentNumber,
            invoiceNumbers: [],
            date: cheque.receivedDateLabel,
            dateTime: `${cheque.receivedDateLabel}, ${receivedAt.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`,
            amount: cheque.amount,
            paymentCollector: cheque.createdBy,
            chequeBank: cheque.chequeBank,
            chequeDate: cheque.chequeDate,
            paymentMethod: 'Cheque',
            referenceNumber: cheque.chequeNumber
        };
    }

    let isPendingTab = $derived(status === 'Pending Deposit');

    function highlightMatch(text, query) {
        if (!text) return '';
        if (!query || query.trim() === '') return text;
        const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(`(${escapedQuery})`, 'gi');
        return text.toString().replace(
            regex,
            '<span style="padding-left: 1px; border-radius: 3px; background: #FFEA79;">$1</span>'
        );
    }

    let computedEmptyTitle = $derived(
        filtersApplied && tableData.length === 0
            ? 'No results found!'
            : searchQuery.trim() !== '' && tableData.length === 0
                ? 'No matching results'
                : `No ${status} Cheques`
    );

    let computedEmptySubtitle = $derived(
        filtersApplied && tableData.length === 0
            ? 'No results match your selected filters. Try adjusting <br/> or clearing some filters to see more results.'
            : searchQuery.trim() !== '' && tableData.length === 0
                ? "We couldn't find any matching results.Try <br/>searching again with a different keyword."
                : isPendingTab
                    ? 'Once a Cheque payment is recorded, <br/> it will appear here.'
                    : `Once a Cheque is marked as ${status}, <br/> it will appear here.`
    );

    function handleRowClick(item) {
        selectedCheque = item;
        isDrawerOpen = true;
    }

    async function handleChanged(chequeId, newStatus) {
        isDrawerOpen = false;
        await onChequesChanged?.(chequeId, newStatus);
    }

    const sortConfigs = {
        date: [
            { label: 'Ascending', value: 'asc', direction: 'asc' },
            { label: 'Descending', value: 'desc', direction: 'desc' },
            { label: 'Clear Sorting', value: 'clear' }
        ],
        number: [
            { label: 'Ascending', value: 'asc', direction: 'asc' },
            { label: 'Descending', value: 'desc', direction: 'desc' },
            { label: 'Clear Sorting', value: 'clear' }
        ],
        text: [
            { label: 'A to Z', value: 'asc', direction: 'asc' },
            { label: 'Z to A', value: 'desc', direction: 'desc' },
            { label: 'Clear Sorting', value: 'clear' }
        ],
        amount: [
            { label: 'Low to High', value: 'asc', direction: 'asc' },
            { label: 'High to Low', value: 'desc', direction: 'desc' },
            { label: 'Clear Sorting', value: 'clear' }
        ]
    };

    let columns = $derived([
        { key: 'chequeDate', label: 'Cheque Date', width: isPendingTab ? '14.43%' : '16.43%', sortOptions: sortConfigs.date },
        // No width on Cheque Number and Vendor: they share the remaining space equally.
        { key: 'chequeNumber', label: 'Cheque Number', sortOptions: sortConfigs.number },
        { key: 'vendor', label: 'Vendor', sortOptions: sortConfigs.text },
        { key: 'amount', label: 'Amount (SR) ', width: isPendingTab ? '13%' : '17%', sortOptions: sortConfigs.amount },
        ...(isPendingTab ? [{ key: 'actions', label: 'Actions', width: '184px', sortable: false }] : [])
    ]);
</script>

{#snippet filteredEmptyIcon()}
    <NoFilterResultsIcon />
{/snippet}

<div class="relative w-full h-full">

<BaseManualOrderTable
    {isLoading}
    data={tableData}
    {columns}
    onRowClick={handleRowClick}
    actionColumnWidth="5%"
    initialSort={{ key: 'chequeDate', direction: 'desc' }}
    emptyTitle={computedEmptyTitle}
    highlightedPaymentId={highlightedChequeId}
    emptyImage={searchQuery.trim() !== '' ? '/notFound.svg' : '/manualOrders.svg'}
    emptyIcon={filtersApplied && tableData.length === 0 ? filteredEmptyIcon : null}
    emptyMaxWidth={filtersApplied && tableData.length === 0 ? '440px' : '343px'}
    emptySubtitle={computedEmptySubtitle}
>
    {#snippet cell(item, key)}
        {#if key === 'chequeDate'}
            <div class="flex flex-col items-start">
                <span class="text-sm text-(--Font-Primary)">{item.chequeDateLabel}</span>
                <span class="whitespace-nowrap text-sm text-(--Font-Secondary)"
                    >{status === 'Cleared'
                        ? `Cleared ${item.clearedOnLabel}`
                        : status === 'Returned'
                            ? `Returned ${item.returnedOnLabel}`
                            : `Received ${item.receivedDateLabel}`}</span
                >
            </div>

        {:else if key === 'chequeNumber'}
            <div class="flex flex-col items-start truncate">
                <span class="text-sm text-(--Font-Primary)">{@html highlightMatch(item.chequeNumber, searchQuery)}</span>
                <span class="truncate text-sm text-(--Font-Secondary)">{item.chequeBank}</span>
            </div>

        {:else if key === 'vendor'}
            <div class="flex items-center gap-3">
                <img
                    src={getVendorLogo(item.vendor)}
                    alt={item.vendor}
                    class="h-10 w-10 shrink-0 rounded-full object-cover"
                />
                <div class="flex flex-col truncate">
                    <span class="truncate text-sm text-(--Font-Primary)">
                        {@html highlightMatch(item.vendor, searchQuery)}
                    </span>
                    <span class="text-sm text-(--Font-Secondary)">{item.vendorArea || '-'}</span>
                </div>
            </div>

        {:else if key === 'amount'}
            {@const magnitude = formatAndSplitMonetaryValue(parseFloat(item.amount) || 0)}
            <div class="flex items-baseline">
                <span class="text-sm text-(--Font-Primary)">{magnitude.whole}</span>
                <span class="text-xs text-(--Font-Primary)">.{magnitude.decimal}</span>
            </div>

        {:else if key === 'actions'}
            <!-- svelte-ignore a11y_click_events_have_key_events -->
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <!-- data-no-row-hover: the row hover is off while the pointer is on these buttons (base table) -->
            <div class="flex items-center gap-4" data-no-row-hover onclick={(e) => e.stopPropagation()}>
                <PrimaryButton
                    buttonType="tertiary"
                    buttonTitle="Returned"
                    buttonHeight="28px"
                    buttonPaddingX="6px"
                    buttonPaddingY="4px"
                    handleButtonClick={() => statusFlow.startReturn(item)}
                />
                <PrimaryButton
                    buttonType="tertiary"
                    buttonTitle="Cleared"
                    buttonHeight="28px"
                    buttonPaddingX="6px"
                    buttonPaddingY="4px"
                    handleButtonClick={() => statusFlow.startClear(item)}
                />
            </div>
        {/if}
    {/snippet}
</BaseManualOrderTable>

    {#if isFiltering}
        <div
            class="absolute inset-x-0 bottom-0 z-30 flex flex-col items-center justify-center bg-white"
            style="top: 48px;"
        >
            <LottieLoader text="Just a moment..." />
        </div>
    {:else if isSearching && searchQuery.trim() !== ''}
        <div
            class="absolute inset-x-0 bottom-0 z-30 flex flex-col items-center justify-center bg-white"
            style="top: 48px;"
        >
            <LottieLoader text="Searching" />
        </div>
    {/if}
</div>

{#if isDrawerOpen && selectedCheque}
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
        class="modal-overlay fixed inset-0 z-40 transition-opacity"
        transition:fade={{ duration: 200 }}
        onclick={() => isDrawerOpen = false}
    ></div>

    <div
        class="fixed top-4 right-4 bottom-4 z-50 w-full max-w-[532px] overflow-y-auto rounded-2xl"
        transition:fly={{ duration: 300, x: '100%' }}
    >
        <SmartChequeDrawer
            chequeDetails={selectedCheque}
            onClose={() => isDrawerOpen = false}
            onMarkAsCleared={(cheque) => statusFlow.startClear(cheque)}
            onMarkAsReturned={(cheque) => statusFlow.startReturn(cheque)}
            onPrintReceipt={handlePrintReceipt}
            isPrintingReceipt={!!receiptPaymentDetails}
        />
    </div>
{/if}

<ChequeStatusFlow bind:this={statusFlow} onChanged={handleChanged} />

{#if receiptPaymentDetails}
    <PaymentReceipt
        paymentDetails={receiptPaymentDetails}
        onDownloadComplete={() => (receiptPaymentDetails = null)}
    />
{/if}
