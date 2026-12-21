<script>
    import BaseManualOrderTable from '../manualOrder/baseManualOrderTable.svelte';
    import SkeletonLine from '$lib/components/loading/skeletonLoader/skeletonLine.svelte';
    import LottieLoader from '$lib/components/loading/lottieLoader.svelte';
    import { formatAndSplitMonetaryValue, getVendorLogo, getUserAvatar } from '$lib/utils/GlobalUtilityFunction';
    import PaymentReceipt from '$lib/components/receipts/payment/paymentReceipt.svelte';
    import TooltipComponent from '$lib/components/common/tooltipComponent.svelte';
    import SmartPaymentDrawer from '$lib/components/drawer/payments/smartPaymentDrawer.svelte';
    import StatusPill from '$lib/components/pill/statusPill.svelte';
    import ReversedBadgeIcon from '$lib/components/icons/payments/reversedBadgeIcon.svelte';
    import { markPaymentAsReturned, reversePayment } from '$lib/services/paymentService';
    import { markChequeAsCleared } from '$lib/services/chequeService';
    import { currentBusinessData } from '$lib/stores/globalStore';
    import { fade, fly } from 'svelte/transition';
    import LoadingSpinnerIcon from '$lib/components/icons/payments/loadingSpinnerIcon.svelte';
    import NoFilterResultsIcon from '$lib/components/icons/common/noFilterResultsIcon.svelte';
    import { matchesSearch } from '$lib/utils/searchUtils.js';
    import { TODAY, CURRENT_USER } from '$lib/mock/chequeData';

    let {
        onRowClick,
        tableData = $bindable([]),
        mode,
        paymentType,
        isLoading = false,
        isFiltering = false,
        isSearching = false,
        filtersApplied = false,
        highlightedPaymentId = null,
        searchQuery = "",
        onRecordPaymentRequested,
        onPaymentsChanged
    } = $props();

    let downloadingItem = $state(null);
    let showReceiptGenerator = $state(false);
    let receiptPaymentDetails = $state(null);
    let hoveredReceiptId = $state(null); 
    let isDrawerOpen = $state(false);
    let selectedPayment = $state(null);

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

    function amountMatchesQuery(amount, query) {
        if (!query || query.trim() === '') return false;
        if (amount === undefined || amount === null) return false;
        return matchesSearch(amount, query);
    }

    let computedEmptyTitle = $derived(
        filtersApplied && tableData.length === 0
            ? "No results found!"
            : searchQuery.trim() !== '' && tableData.length === 0
                ? "No matching results"
                : "No Payments recorded yet"
    );

    let computedEmptySubtitle = $derived(
        filtersApplied && tableData.length === 0
            ? "No results match your selected filters. Try adjusting <br/> or clearing some filters to see more results."
            : searchQuery.trim() !== '' && tableData.length === 0
                ? "We couldn't find any matching results.Try <br/>searching again with a different keyword."
                : "Once a Payment from delivery <br/> is recorded, it will appear here."
    );

    async function handleReceiptDownload(item) {
        if (downloadingItem) return;
        downloadingItem = item;
        // Snapshotted on the row at record time for every delivery payment, auto
        // or manual — no live join needed here any more.
        const invoiceNumbers = paymentType === 'Delivery' ? item.invoiceNumbers || [] : [];
        receiptPaymentDetails = {
            id: item.id,
            vendor: item.vendor,
            paymentNumber: item.paymentNumber,
            invoiceNumbers,
            date: item.date,
            dateTime: item.dateTime ?? item.date,
            amount: item.amount,
            paymentCollector: item.createdBy,
            chequeBank: item.chequeBankLabel || item.chequeBank,
            chequeDate: item.chequeDate,
            paymentMethod: item.paymentMode,
            referenceNumber: item.referenceNumber,
            closingBalance: item.closingBalance,
        };
        showReceiptGenerator = true;
    }

    function handleDownloadComplete() {
        downloadingItem = null;
        showReceiptGenerator = false;
        receiptPaymentDetails = null;
    }

    function handleRowClickWrapper(item) {
        selectedPayment = item;
        isDrawerOpen = true;
        if (onRowClick) onRowClick(item);
    }

    async function handleMarkAsReturned(payment, reason) {
        if (!payment) return;
        try {
            const { returnedTime } = await markPaymentAsReturned(payment.id, reason);
            payment.chequeStatus = 'Returned';
            payment.returnReason = reason;
            // PROTO: same values the mock service stores
            payment.returnedOn = TODAY;
            payment.returnedTime = returnedTime;
            payment.returnedBy = CURRENT_USER;
            tableData = [...tableData];
            selectedPayment = payment;
        } catch (error) {
            console.error('Failed to mark payment as returned:', error);
            throw error;
        }
    }

    // A reversal writes a new payment row and rewrites the orders the original
    // settled, so the list is refetched rather than patched in place the way a
    // cheque return is.
    async function handleMarkAsCleared(payment, bankReference) {
        if (!payment) return;
        const { clearedTime } = await markChequeAsCleared(payment.id, bankReference);
        payment.chequeStatus = 'Cleared';
        payment.bankReference = bankReference;
        // PROTO: same values the mock service stores
        payment.clearedOn = TODAY;
        payment.clearedTime = clearedTime;
        payment.clearedBy = CURRENT_USER;
        tableData = [...tableData];
        selectedPayment = payment;
    }

    async function handleReversePayment(payment, reason) {
        if (!payment) return;
        await reversePayment(payment.id, reason);
        await onPaymentsChanged?.();
    }

    // Capture happens on a full-screen page owned by the payments view, so the
    // drawer closes and the request is handed upward.
    function handleRecordPayment(payment) {
        if (!payment) return;
        isDrawerOpen = false;
        onRecordPaymentRequested?.(payment);
    }

    // The Payment Mode subtitle exists to show a cheque/bank-transfer reference
    // the user typed in. Cash never has one, and the credit-note methods carry
    // the credit note's own number in reference_number — plumbing, not something
    // to surface under the method.
    const METHODS_WITHOUT_REFERENCE_SUBTITLE = [
        'cash',
        'refund reversed',
        'reversal',
        'credit note',
        'crate collection'
    ];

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
    
    
    const columns = [
        { key: 'date', label: 'Payment Date', width: '14.26%', sortOptions: sortConfigs.date, sortBy: 'sortDate' },
        { key: 'vendor', label: 'Vendor', width: '23.51%', sortOptions: sortConfigs.text },
        { key: 'amount', sortBy: (row) => row.displayAmount ?? row.amount, label: 'Amount (SR) ', width: '17.11%', sortOptions: sortConfigs.amount },
        { key: 'paymentMode', label: 'Payment Mode', width: '17.11%', sortOptions: sortConfigs.text },
        { key: 'status', sortBy: (row) => row.chequeStatus || row.status, label: 'Status', width: '16.60%', sortOptions: sortConfigs.text },
        { key: 'receipt', label: '', width: '5.70%', sortable: false  } 
    ];
</script>

<div class="relative w-full h-full">

<BaseManualOrderTable
    {isLoading}
    data={tableData}
    {columns}
    onRowClick={handleRowClickWrapper}
    actionColumnWidth="5.70%"
    initialSort={{ key: 'date', direction: 'desc' }}
    emptyTitle={computedEmptyTitle}
    {highlightedPaymentId}
    emptyImage={searchQuery.trim() !== '' ? "/notFound.svg" : "/manualOrders.svg"}
    emptyIcon={filtersApplied && tableData.length === 0 ? filteredEmptyIcon : null}
    emptyMaxWidth={filtersApplied && tableData.length === 0 ? "440px" : "343px"}
    emptySubtitle={computedEmptySubtitle}
    loadingSnippet={loadingRows}
    rowClass={(item) => item.chequeStatus === 'Returned' ? '!bg-[#F9FAFB] hover:!bg-[#F9FAFB]' : ''}
>
    {#snippet cell(item, key)}
        {#if key === 'date'}
            <div class="flex flex-col items-start ">
                <span class="text-sm {item.chequeStatus === 'Returned' ? 'text-[#C1C1C3]' : 'text-(--Font-Primary)'}">{item.date}</span>
                <span class="text-sm {item.chequeStatus === 'Returned' ? 'text-[#C1C1C3]' : 'text-(--Font-Secondary)'}">
                    {item.subText || item.time || ''}
                </span>
            </div>

        {:else if key === 'vendor'}
            <div class="flex items-center gap-3">
                <img
                    src={item.chequeStatus === 'Returned' ? '/greyedVendorLogo.svg' : getVendorLogo(item.vendor)}
                    alt={item.vendor}
                    class="h-10 w-10 shrink-0 rounded-full object-cover"
                />

                 <div class="flex flex-col truncate">
                    <span class=" truncate  text-sm {item.chequeStatus === 'Returned' ? 'text-[#C1C1C3]' : 'text-(--Font-Primary)'}">
                        {@html highlightMatch(item.vendor, searchQuery)}
                    </span>
                    {#if item.vendor !== 'Cash Sale Vendor'}
                        <span class="text-sm {item.chequeStatus === 'Returned' ? 'text-[#C1C1C3]' : 'text-(--Font-Secondary)'}">{item.vendorArea || '-'}</span>
                    {/if}
                </div>
            </div>

        {:else if key === 'amount'}
            {@const displayAmount = item.displayAmount ?? item.amount}
            <!-- A reversal's amount is stored negative so sums net out; the sign is
                 split off here to render as "– 24,210.00" rather than "-24,210.00". -->
            {@const isNegative = parseFloat(displayAmount) < 0}
            {@const magnitude = formatAndSplitMonetaryValue(Math.abs(parseFloat(displayAmount) || 0))}
            <div
                class="flex items-baseline"
                style={amountMatchesQuery(displayAmount, searchQuery)
                    ? 'padding-left: 1px; border-radius: 3px; background: #FFEA79;'
                    : ''}
            >
                {#if isNegative}
                    <span class="text-sm mr-1 {item.chequeStatus === 'Returned' ? 'text-[#C1C1C3]' : 'text-(--Font-Primary)'}">–</span>
                {/if}
                <span class="text-sm {item.chequeStatus === 'Returned' ? 'text-[#C1C1C3]' : 'text-(--Font-Primary)'}">{magnitude.whole}</span>
                <span class="text-[10px] {item.chequeStatus === 'Returned' ? 'text-[#C1C1C3]' : 'text-(--Font-Primary)'}">.{magnitude.decimal}</span>
            </div>

        {:else if key === 'paymentMode'}
            <div class="flex flex-col items-start">
                <span class="text-sm {item.chequeStatus === 'Returned' ? 'text-[#C1C1C3]' : item.status === 'Unpaid' ? 'text-(--Font-Secondary)' : 'text-(--Font-Primary)'}">{item.status === 'Unpaid' ? '-' : item.paymentMode}</span>
                <!-- Nothing was recorded on an unpaid sale, so it gets no subtitle:
                     its method is the '-' placeholder and its reference number is
                     just the invoice number seeded at creation. -->
                {#if item.status !== 'Unpaid' && item.paymentMode?.toLowerCase() === 'cheque'}
                    <span class="text-sm {item.chequeStatus === 'Returned' ? 'text-[#C1C1C3]' : 'text-(--Font-Secondary)'}">
                        {item.chequeDate ? new Date(item.chequeDate).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : '-'}
                    </span>
                {:else if item.status !== 'Unpaid' && item.referenceNumber && !METHODS_WITHOUT_REFERENCE_SUBTITLE.includes(item.paymentMode?.toLowerCase())}
                    <span class="text-sm {item.chequeStatus === 'Returned' ? 'text-[#C1C1C3]' : 'text-(--Font-Secondary)'}" title={item.referenceNumber}>
                        {item.referenceNumber.length > 12
                            ? '...' + item.referenceNumber.slice(-12)
                            : item.referenceNumber}
                    </span>
                {/if}
            </div>

      {:else if key === 'status'}
            <!-- An original whose money has since been reversed keeps its own
                 status (a cash refund stays 'Refund'), so the badge beside it is
                 what marks the row as undone. -->
            <div class="flex items-center gap-1">
                <!-- PROTO: a cheque row shows the cheque's status; the payment status stays Received. -->
                <StatusPill status={item.chequeStatus || item.status || 'Received'} />
                {#if item.isReversed}
                    <ReversedBadgeIcon />
                {/if}
            </div>

      {:else if key === 'receipt'}
            <div class="relative flex items-center justify-center">
                <!-- An unpaid cash sale has no payment to print a receipt for. -->
                <!-- A reversal is a correction record, not money collected, so it has
                     no receipt to print. -->
                {#if !(paymentType === 'Delivery' && item.paymentMode?.toLowerCase() === 'credit adjustment') && item.status !== 'Unpaid' && !item.isReversal}
                <button
                    class="flex items-center justify-center gap-2 px-1.5 py-1
                        transition-all 
                        hover:bg-(--Interactive-Hover-Light)
                        rounded disabled:opacity-40 disabled:cursor-not-allowed"
                    onmouseenter={() => hoveredReceiptId = item.id}
                    onmouseleave={() => hoveredReceiptId = null}
                    onclick={(e) => {
                        e.stopPropagation();
                        hoveredReceiptId = null;
                        handleReceiptDownload(item);
                    }}
                    disabled={!!downloadingItem || item.chequeStatus === 'Returned'}
                >
                    {#if downloadingItem?.id === item.id}
                        <LoadingSpinnerIcon size={16} class="animate-spin" />
                    {:else}
                        <svg 
                            xmlns="http://www.w3.org/2000/svg"
                            width="21"
                            height="21" 
                            viewBox="0 0 21 21" 
                            fill="none"
                        >
                            <path
                                d="M15.9782 4.70517L15.869 3.61206C15.7721 2.64525 15.7246 2.16185 15.5043 1.79622C15.311 1.47467 15.0268 1.21757 14.6875 1.05734C14.3039 0.875 13.8167 0.875 12.8451 0.875H7.89903C6.92748 0.875 6.44123 0.875 6.0566 1.05734C5.71735 1.21757 5.43316 1.47467 5.23985 1.79622C5.02047 2.16185 4.97204 2.64525 4.87517 3.61206L4.76595 4.70422M15.9782 4.70517C15.3989 4.67478 14.6894 4.67383 13.791 4.67383H6.95312C6.0547 4.67383 5.34622 4.67288 4.76595 4.70422M15.9782 4.70517C16.7721 4.74791 17.3258 4.84857 17.795 5.0879C18.5097 5.4521 19.0909 6.03322 19.4551 6.74799C19.8691 7.56094 19.8691 8.62461 19.8691 10.752V11.5117C19.8691 13.1072 19.8691 13.905 19.5586 14.5147C19.2854 15.0508 18.8496 15.4866 18.3135 15.7598C17.7893 16.0266 17.1264 16.0637 15.9345 16.0694M4.76595 4.70422C3.97199 4.74696 3.41832 4.84857 2.94916 5.0879C2.2344 5.4521 1.65327 6.03322 1.28907 6.74799C0.875 7.56094 0.875 8.62461 0.875 10.752V11.5117C0.875 13.1072 0.875 13.905 1.18555 14.5147C1.4587 15.0508 1.89455 15.4866 2.43062 15.7598C2.95486 16.0266 3.61775 16.0637 4.80964 16.0694L4.55417 16.964C4.2721 17.9498 4.13155 18.4436 4.24266 18.833C4.33956 19.1749 4.56075 19.4683 4.86282 19.6555C5.20756 19.8691 5.72041 19.8691 6.74609 19.8691H13.9981C15.0237 19.8691 15.5366 19.8691 15.8823 19.6555C16.184 19.4681 16.4048 19.1748 16.5015 18.833C16.6126 18.4436 16.472 17.9498 16.19 16.964L15.9345 16.0694M15.9345 16.0694L15.7512 15.4255C15.5242 14.6353 15.4122 14.2402 15.1814 13.9468C14.9781 13.6884 14.7103 13.4862 14.4064 13.3627C14.0607 13.2212 13.6495 13.2212 12.828 13.2212H7.91613C7.09558 13.2212 6.68341 13.2212 6.33866 13.3636C6.03447 13.4881 5.76778 13.6893 5.56465 13.9477C5.33292 14.2412 5.22086 14.6363 4.99483 15.4264L4.81059 16.0703M12.2715 8.47266H12.2724" 
                                stroke={item.chequeStatus === 'Returned' ? '#D7CCFF' : '#623CEA'}
                                stroke-width="1.75" 
                                stroke-linecap="round" 
                                stroke-linejoin="round"
                            />
                        </svg>
                    {/if}
                </button>

                {#if hoveredReceiptId === item.id && !downloadingItem && item.chequeStatus !== 'Returned'}
                    <!-- left-1/2 + -translate-x-1/2 centres the tooltip on the
                         cell, which centres the button. -->
                    <div class="absolute top-full left-1/2 -translate-x-1/2 mt-1 z-50 whitespace-nowrap">
                        <TooltipComponent textContent="Print Receipt" />
                    </div>
                {/if}
                {/if}
            </div>
        {/if}
          
    {/snippet}

{#snippet loadingRows()}
        {#each { length: 8 } as _}
            <tr class="h-14 border-b normal" style:border-color="#EDEDED">
                
                <td class="p-0" style="width: 14.26%;">
                    <div class="flex p-4 items-center gap-3 flex-1 self-stretch min-w-0">
                        <div class="flex flex-col gap-1">
                            <SkeletonLine width="90px" height="14px" />
                            <SkeletonLine width="60px" height="12px" />
                        </div>
                    </div>
                </td>

                <td class="p-0" style="width: 28.70%;">
                    <div class="flex p-4 items-center gap-3 flex-1 self-stretch min-w-0">
                        <SkeletonLine width="40px" height="40px" borderRadius="100px" />
                        <div class="flex flex-col gap-1">
                            <SkeletonLine width="150px" height="14px" />
                            <SkeletonLine width="90px" height="12px" />
                        </div>
                    </div>
                </td>

                <td class="p-0" style="width: 17.11%;">
                    <div class="flex p-4 items-center gap-3 flex-1 self-stretch min-w-0">
                        <SkeletonLine width="80px" height="16px" />
                    </div>
                </td>

                <td class="p-0" style="width: 17.11%;">
                    <div class="flex p-4 items-center gap-3 flex-1 self-stretch min-w-0">
                        <div class="flex flex-col gap-1">
                            <SkeletonLine width="80px" height="14px" />
                            <SkeletonLine width="100px" height="12px" />
                        </div>
                    </div>
                </td>

                <td class="p-0" style="width: 11.41%;">
                    <div class="flex p-4 items-center gap-3 flex-1 self-stretch">
                        <SkeletonLine width="80px" height="24px" borderRadius="6px" />
                    </div>
                </td>

                <td class="p-0" style="width: 5.70%;">
                    <div class="flex p-4 items-center gap-3 flex-1 self-stretch justify-center">
                        <SkeletonLine width="40px" height="24px" borderRadius="4px"/>
                    </div>
                </td>
            </tr>
        {/each}
    {/snippet}

    {#snippet filteredEmptyIcon()}
        <NoFilterResultsIcon />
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

{#if showReceiptGenerator && receiptPaymentDetails}
    <PaymentReceipt
        paymentDetails={receiptPaymentDetails}
        onDownloadComplete={handleDownloadComplete}
    />
{/if}

{#if isDrawerOpen && selectedPayment}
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
        <SmartPaymentDrawer
            bind:paymentDetails={selectedPayment}
            {paymentType}
            onClose={() => isDrawerOpen = false}
            onMarkAsReturned={handleMarkAsReturned}
            onMarkAsCleared={handleMarkAsCleared}
            onReversePayment={handleReversePayment}
            onRecordPayment={handleRecordPayment}
            onPrintReceipt={handleReceiptDownload}
            isPrintingReceipt={!!downloadingItem}
        />
    </div>
{/if}