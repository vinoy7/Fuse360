<script>
    import { fly } from 'svelte/transition';
    import PrimaryButton from '$lib/components/buttons/primaryButton.svelte';
    import CloseCross from '$lib/components/buttons/closeCross.svelte';
    import { formatAndSplitMonetaryValue, getVendorLogo } from '$lib/utils/GlobalUtilityFunction';
    import ChequeReturnModal from '$lib/components/modal/payments/chequeReturnModal.svelte';
    import ChequeClearModal from '$lib/components/modal/payments/chequeClearModal.svelte';
    import PaymentReversalModal from '$lib/components/modal/payments/paymentReversalModal.svelte';
    import DeleteModal from '$lib/components/modal/deleteModal.svelte';
    import CashDenominationSummaryCard from './cashDenominationSummaryCard.svelte';
    import DetailsSection from './detailsSection.svelte';
    import DetailRow from './detailRow.svelte';
    import PinScreenComponent from '$lib/components/forms/pinScreenComponent.svelte';
    import LottieLoader from '$lib/components/loading/lottieLoader.svelte';
    import { BANKS_NAME_CONSTANTS } from '$lib/utils/constants/CommonConstants';
    import { currentBusinessData, showToast } from '$lib/stores/globalStore';
    import { userPermissions } from '$lib/services/permissionsService';
    import { isWithinReversalWindow } from '$lib/utils/paymentReversal';
	import PaymentReversedBanner from './PaymentReversedBanner.svelte';
    import IconButton from '$lib/components/buttons/iconButton.svelte';

    let {
        paymentDetails = $bindable(),
        onClose,
        paymentType,
        onMarkAsReturned,
        onMarkAsCleared,
        onReversePayment,
        onRecordPayment,
        onPrintReceipt,
        isPrintingReceipt = false
    } = $props();

    // Cheques are taken back through Mark as Returned, which has its own reason
    // list and its own status, so they are excluded here.
    const REVERSIBLE_METHODS = ['cash', 'bank transfer', 'credit adjustment'];

    // The record currently on screen, when it isn't the one the parent selected —
    // set by "View Reversal Details" to walk from an original to the reversal that
    // undid it. Kept local rather than reassigning the bindable `paymentDetails`,
    // which would write back and change the row the table thinks is selected.
    let viewingRecord = $state(null);
    // Everything below reads this instead of the prop, so one assignment re-renders
    // the whole drawer against the other record.
    let activeRecord = $derived(viewingRecord ?? paymentDetails);

    // Returning to the parent-selected record closes the sub-view.
    function goBackToSelected() {
        viewingRecord = null;
    }

    function viewReversalDetails() {
        if (activeRecord?.reversalPayment) viewingRecord = activeRecord.reversalPayment;
    }

    // A fresh selection from the table must not keep showing the previous row's
    // sub-view; reset whenever the parent hands over a different payment.
    // Depends on the PROP, never on activeRecord — the latter is derived from
    // viewingRecord, so reading it here would make this effect retrigger itself.
    $effect(() => {
        paymentDetails?.id;
        viewingRecord = null;
    });

    let vendorLogo = $derived(getVendorLogo(activeRecord?.vendor || ''));
    let bankName = $derived(
        BANKS_NAME_CONSTANTS.find((bank) => bank.id === activeRecord?.bankId)?.name || '-'
    );
    // PROTO: a returned cheque keeps payment status Received; chequeStatus carries the return.
    let isReturned = $derived(activeRecord?.chequeStatus === 'Returned');

    // PROTO: "Recorded On" with the full month name ("November 04, 2026, 9:15 AM").
    const recordedOn = (record) =>
        record?.recordedAt
            ? `${new Date(record.recordedAt).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: '2-digit' })}, ${new Date(record.recordedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
            : record?.dateTime || record?.date;
    // Cheques only: Pending Deposit until someone confirms it cleared or returned.
    let isChequeCleared = $derived(activeRecord?.chequeStatus === 'Cleared');
    // PROTO: a cheque payment's Status row shows its cheque status (Pending Deposit / Cleared / Returned).
    let isCheque = $derived(activeRecord?.paymentMode?.toLowerCase() === 'cheque');
    let showClearModal = $state(false);
    let isClearing = $state(false);

    async function handleClearConfirmed(bankReference) {
        isClearing = true;
        try {
            await onMarkAsCleared?.(paymentDetails, bankReference);
            showClearModal = false;
            showToast('Cheque marked as cleared', 'success', true);
            onClose?.();
        } catch (error) {
            showToast('Failed to mark cheque as cleared', 'error');
        } finally {
            isClearing = false;
        }
    }
    // The negative counter-record itself, as opposed to an original that has been
    // reversed — neither can be reversed again.
    let isReversal = $derived(!!activeRecord?.isReversal);
    // An ORIGINAL that has since been reversed. Deliberately NOT reflected in the
    // status pill — a reversed original keeps showing "Received", pending a call
    // from design on what it should say. Still gates the Reverse button below, and
    // is kept exposed so that decision can be made without re-plumbing it.
    let isReversed = $derived(!!activeRecord?.isReversed);
    // The payment this reversal undid, attached by the list query. Null if the
    // original fell outside the loaded set.
    let originalPayment = $derived(activeRecord?.originalPayment || null);
    // The inverse: the reversal record that undid THIS payment, which the banner
    // reads for its date/author and navigates to. Null when the reversal isn't in
    // the loaded page, in which case the banner drops its button.
    let reversalRecord = $derived(activeRecord?.reversalPayment || null);
    // A cash sale created with its payment skipped: no money taken yet, so the
    // stored amount is a placeholder 0 and the figure to show is what's owed.
    let isUnpaid = $derived(activeRecord?.status === 'Unpaid');
    // A cash refund against a credit note. Stored as 'Refund' and shown that way
    // in the payments table; this drawer names it "Paid".
    let isRefund = $derived(activeRecord?.status === 'Refund');

    // Why this payment was undone. Read from the counter-row, so it resolves
    // the same whether the drawer is showing the original (via its reversal
    // record) or the counter-row itself:
    //
    //   'Refund Reversed'          only /api/order/cancel-adjacent credit-note
    //                              deletion writes this method
    //   'Reversal' + Cash Sales    a cancelled cash sale
    //
    // The method alone is NOT enough: /api/payment/reverse has always written
    // 'Reversal' too, for a payment a user chose to reverse by hand. That one
    // inherits the original's payment_type, so a Delivery reversal is excluded
    // here and keeps the plain wording.
    let reversalCause = $derived.by(() => {
        const method = reversalRecord?.paymentMode || activeRecord?.paymentMode;
        if (method === 'Refund Reversed') return 'credit_note';
        if (method === 'Reversal' && paymentType === 'Cash Sales') return 'order';
        return null;
    });

    // Owners and admins only, and only while the payment is inside its reversal
    // window. Both are re-checked server-side — this just keeps the button from
    // appearing when it would be refused.
    let canReverse = $derived(
        paymentType !== 'Cash Sales' &&
            !isReturned &&
            !isUnpaid &&
            !isReversal &&
            !isReversed &&
            $userPermissions?.canReversePayments === true &&
            isWithinReversalWindow(activeRecord?.recordedAt) &&
            REVERSIBLE_METHODS.includes(activeRecord?.paymentMode?.toLowerCase())
    );
    // Mirrors the receipt icon in the payments table: a delivery credit
    // adjustment moves no money, an unpaid sale has no payment yet, a reversal
    // is a correction record, and a returned cheque is disabled there. Not tied
    // to canReverse — users without reversal rights can still print.
    let canPrintReceipt = $derived(
        !!onPrintReceipt &&
            !isUnpaid &&
            !isReversal &&
            !isReturned &&
            !(paymentType === 'Delivery' && activeRecord?.paymentMode?.toLowerCase() === 'credit adjustment')
    );
    // A reversal's amount is stored negative so ledger sums net out; the header
    // shows the magnitude, since the "Reversed" pill already says which way the
    // money moved.
    let amountFormatted = $derived(
        formatAndSplitMonetaryValue(
            isUnpaid
                ? activeRecord?.amountDue || 0
                : Math.abs(parseFloat(activeRecord?.amount) || 0)
        )
    );

    // Capture happens on a full-screen page (the same form the Cash Sales
    // wizard uses), so the drawer only asks the parent to open it.
    function handleRecordPaymentClick() {
        onRecordPayment?.(paymentDetails);
    }
    let showReasonModal = $state(false);
    let showConfirmModal = $state(false);
    let pendingReturnReason = $state('');

    let showReversalModal = $state(false);
    let pendingReversalReason = $state('');
    // Which flow the shared PIN screen is currently gating: 'return' or 'reverse'.
    let pendingAction = $state(null);
    let isProcessingReversal = $state(false);

    let businessId = $state(null);
    $effect(() => {
        businessId = $currentBusinessData?.id;
    });

    // The invoices a delivery payment settled. Snapshotted on the payment row at
    // record time (allocations are append-only, so this never changes after),
    // so it's already on `activeRecord` — no per-record fetch or loader needed.
    // Only ever set for a manual pick; an auto-swept payment's invoices aren't a
    // deliberate choice, so the row stays hidden for those. A cash-sales payment
    // names its one invoice already via `invoiceNumber`.
    let invoiceNumbers = $derived(activeRecord?.invoiceNumbers || []);

    let showPinScreen = $state(false);
    let isProcessingReturn = $state(false);

    function handleMarkAsReturnedClick() {
        pendingAction = 'return';
        showReasonModal = true;
    }

    function handleReasonProvided(reason) {
        pendingReturnReason = reason;
        showConfirmModal = true;
    }

    function handleReversePaymentClick() {
        pendingAction = 'reverse';
        showReversalModal = true;
    }

    // The reversal modal already warns that the action cannot be undone, so it
    // goes straight to the PIN step rather than through a second confirmation.
    function handleReversalReasonProvided(reason) {
        pendingReversalReason = reason;
        showReversalModal = false;
        showPinScreen = true;
    }

    async function completeReversal() {
        isProcessingReversal = true;
        try {
            await onReversePayment?.(paymentDetails, pendingReversalReason);
            showToast('Payment reversed', 'success', true);
            onClose?.();
        } catch (error) {
            showToast(error?.message || 'Failed to reverse payment', 'error');
        } finally {
            isProcessingReversal = false;
            pendingReversalReason = '';
            pendingAction = null;
        }
    }

    function handleCancelConfirmation() {
        showConfirmModal = false;
    }

    function handleFinalConfirm() {
        showConfirmModal = false;
        showPinScreen = true;
    }

    function handlePinBack() {
        showPinScreen = false;
        showReasonModal = false;
        showConfirmModal = false;
        showReversalModal = false;
        pendingReturnReason = '';
        pendingReversalReason = '';
        pendingAction = null;
    }

    async function handlePinSuccess() {
        showPinScreen = false;

        if (pendingAction === 'reverse') {
            await completeReversal();
            return;
        }

        isProcessingReturn = true;
        try {
            if (onMarkAsReturned) {
                await onMarkAsReturned(paymentDetails, pendingReturnReason);
            }
            showReasonModal = false;
            showToast('Payment marked as returned', 'success', true);
            onClose?.();
        } catch (error) {
            showToast('Failed to mark payment as returned', 'error');
        } finally {
            isProcessingReturn = false;
            pendingReturnReason = '';
        }
    }
</script>

<div class="flex flex-col h-full bg-[#F9FAFB] shadow-xl overflow-hidden rounded-2xl ">
    
    <div class="flex items-center justify-between p-4 bg-white shadow-[0_2px_8px_0_rgba(0,0,0,0.04)] z-10 relative shrink-0">
        <div class="flex flex-row items-center gap-2">
            <!-- Only while a sub-record is open: returns to the payment the table
                 selected, rather than closing the drawer outright. -->
            {#if viewingRecord}
                <button
                    aria-label="Back"
                    onclick={goBackToSelected}
                    class="group rounded-md cursor-pointer outline-none hover:bg-[#F3F0FF] focus:ring-0"
                >
                    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path
                            d="M11.5592 7C9.19288 8.81482 7.06756 10.9349 5.23571 13.3066C5.07857 13.5101 5 13.755 5 14M11.5592 21C9.19288 19.1852 7.06756 17.0651 5.23571 14.6934C5.07857 14.4899 5 14.245 5 14M5 14H23"
                            stroke="#939596"
                            class="group-hover:stroke-[#623CEA]"
                            stroke-width="1.75"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                        />
                    </svg>
                </button>
            {/if}
            <h2 class="text-[#262626] text-xl font-medium">{isReversal ? 'Reversal Details' : 'Payment Details'}</h2>
        </div>
        <CloseCross closeForm={onClose} />
    </div>

    <div class="flex-1 overflow-y-auto p-4 flex flex-col">

        {#if isReversed}
            <div class="mb-2">
                <PaymentReversedBanner
                    reversedAt={reversalRecord?.date}
                    reversedBy={reversalRecord?.createdBy}
                    onViewDetails={reversalRecord ? viewReversalDetails : null}
                    {reversalCause}
                />
            </div>
        {/if}

        <div class="flex flex-col items-start p-4 gap-3 bg-white rounded-xl border border-[#F4F4F5] w-full" in:fly={{ y: 5, duration: 200 }}>
            <div class="flex flex-col items-center gap-3 w-full py-2">
                <div class="w-11 h-11 rounded-full overflow-hidden">
                    <img src={vendorLogo} alt="Logo" class="w-full h-full object-cover"/>
                </div>
                <div class="text-center w-full wrap-break-word">
                    <span class="text-[#8C8D8F]">From </span>
                    <span class="text-[#262626] font-medium">{activeRecord?.vendor || '-'}</span>
                </div>
                <div class="flex items-baseline justify-center">
                    <span class="text-[#262626] text-2xl font-semibold">SR {amountFormatted.whole}</span>
                    <span class="text-[#262626] text-lg font-semibold">.{amountFormatted.decimal}</span>
                </div>
            </div>
        </div>

        <div class="mt-6">
            <DetailsSection title="Details">
                <!-- Rendered from the stored status, with three exceptions: a
                     reversal is the counter-row rather than a status of its own;
                     a cash refund reads "Paid" here while the payments table
                     shows it as "Refund"; and a reversed ORIGINAL keeps reading
                     "Received" per the note on isReversed above, since the
                     settlement path overwrites its stored status to 'Reversed'.
                     The refund check comes FIRST of those two: a refund keeps
                     its own status when reversed, so it stays "Paid" and only
                     the badge and banner say it was undone. -->
                <DetailRow
                    label="Status"
                    status={isReversal
                        ? 'Reversed'
                        : isRefund
                            ? 'Paid'
                            : isCheque && activeRecord?.chequeStatus
                                ? activeRecord.chequeStatus
                                : isReversed
                                    ? 'Received'
                                    : activeRecord?.status || 'Received'}
                />

                <!-- Nothing has been recorded on an unpaid sale yet, so every
                     payment-side field below would be a placeholder. Only the
                     invoice it belongs to and who raised it are real. -->
                {#if isUnpaid}
                    <DetailRow
                        label="Invoice Number"
                        value={activeRecord?.invoiceNumber || activeRecord?.referenceNumber}
                    />
                    <DetailRow divider />
                {:else if isReversal}
                    <!-- A reversal record: same rows, reversal wording. -->
                    <DetailRow label="Reversal ID" value={activeRecord?.paymentNumber} />
                    <DetailRow label="Reversed On" value={activeRecord?.dateTime || activeRecord?.date} />

                    <DetailRow divider />

                    <DetailRow label="Payment Mode" value={activeRecord?.paymentMode} capitalize />
                    <DetailRow label="Reversal Reason" value={activeRecord?.reversalReason} />

                    <DetailRow divider />
                {:else}
                    <DetailRow label="Payment Number" value={activeRecord?.paymentNumber} />

                    {#if activeRecord?.backdatedPaymentDate}
                        <DetailRow label="Payment Date" value={activeRecord.backdatedPaymentDate} />
                    {/if}

                    {#if activeRecord?.salesPoint}
                        <DetailRow label="Sales Point" value={activeRecord.salesPoint} />
                    {/if}

                    {#if paymentType === 'Cash Sales'}
                        <DetailRow
                            label="Invoice Number"
                            value={activeRecord?.invoiceNumber || activeRecord?.referenceNumber}
                        />
                    {:else if activeRecord?.isManualInvoiceSelection && invoiceNumbers.length > 0}
                        <DetailRow label="Invoice Number" value={invoiceNumbers.join(', ')} />
                    {/if}

                    <DetailRow label="Recorded On" value={recordedOn(activeRecord)} />

                    <DetailRow divider />

                    <DetailRow label="Payment Mode" value={activeRecord?.paymentMode} capitalize />

                    {#if activeRecord?.paymentMode?.toLowerCase() === 'cheque'}
                        <DetailRow label="Bank Name" value={bankName} />
                        <DetailRow
                            label="Cheque Date"
                            value={activeRecord?.chequeDate
                                ? new Date(activeRecord.chequeDate).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: '2-digit' })
                                : null}
                        />
                    {/if}

                    {#if activeRecord?.paymentMode?.toLowerCase() === 'credit adjustment'}
                        <DetailRow label="Remarks" value={activeRecord?.remarks} />
                    {/if}

                    {#if ['cheque', 'bank transfer'].includes(activeRecord?.paymentMode?.toLowerCase())}
                        <DetailRow
                            label={activeRecord?.paymentMode?.toLowerCase() === 'cheque' ? 'Cheque Number' : 'Reference Number'}
                            value={activeRecord?.referenceNumber}
                        />
                    {/if}

                    <!-- PROTO: no separate Cheque Status row; the Status row at the top shows it. -->
                    {#if isCheque && (isChequeCleared || isReturned)}
                        <DetailRow divider />
                        {#if isChequeCleared}
                            <DetailRow
                                label="Cleared On"
                                value={activeRecord?.clearedOn
                                    ? new Date(activeRecord.clearedOn + 'T00:00:00').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: '2-digit' })
                                    : null}
                            />
                            <DetailRow label="Bank Reference Number" value={activeRecord?.bankReference} />
                        {:else if isReturned}
                            <DetailRow
                                label="Returned On"
                                value={activeRecord?.returnedOn
                                    ? new Date(activeRecord.returnedOn + 'T00:00:00').toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: '2-digit' })
                                    : null}
                            />
                            <DetailRow label="Reason for Return" value={activeRecord?.returnReason} />
                        {/if}
                    {/if}

                    <DetailRow divider />
                {/if}

                <DetailRow label="Created By" value={activeRecord?.createdBy} />
                {#if isChequeCleared}
                    <DetailRow label="Cleared By" value={activeRecord?.clearedBy} />
                {:else if isReturned}
                    <DetailRow label="Marked as Returned By" value={activeRecord?.returnedBy} />
                {/if}
            </DetailsSection>
        </div>

        {#if isReversal && originalPayment}
            <div class="mt-6">
                <DetailsSection nested title="Original Payment Details">
                    <DetailsSection>
                        <DetailRow
                            label="Status"
                            status={(originalPayment.paymentMode?.toLowerCase() === 'cheque' && originalPayment.chequeStatus) ||
                                originalPayment.status ||
                                'Received'}
                        />
                        <DetailRow label="Payment Number" value={originalPayment.paymentNumber} />
                        
                        {#if originalPayment.backdatedPaymentDate}
                        <DetailRow label="Payment Date" value={originalPayment.backdatedPaymentDate} />
                        {/if}

                        <!-- Same row, same position as the main details block
                             above: a cash-sales payment names the invoice it was
                             taken against; a delivery payment the original
                             settled by manual pick names those instead. -->
                        {#if paymentType === 'Cash Sales'}
                            <DetailRow
                                label="Invoice Number"
                                value={originalPayment.invoiceNumber || originalPayment.referenceNumber}
                            />
                        {:else if originalPayment.isManualInvoiceSelection && originalPayment.invoiceNumbers?.length > 0}
                            <DetailRow label="Invoice Number" value={originalPayment.invoiceNumbers.join(', ')} />
                        {/if}

                        <DetailRow label="Recorded On" value={recordedOn(originalPayment)} />
                        
                        <DetailRow divider />

                        <DetailRow label="Payment Mode" value={originalPayment.paymentMode} capitalize />

                        {#if originalPayment.paymentMode?.toLowerCase() === 'cheque'}
                            <DetailRow label="Bank Name" value={originalPayment.chequeBank} />
                        {/if}

                        {#if ['cheque', 'bank transfer'].includes(originalPayment.paymentMode?.toLowerCase())}
                            <DetailRow
                                label={originalPayment.paymentMode?.toLowerCase() === 'cheque' ? 'Cheque Number' : 'Reference Number'}
                                value={originalPayment.referenceNumber}
                            />
                        {/if}

                        {#if originalPayment.paymentMode?.toLowerCase() === 'credit adjustment'}
                            <DetailRow label="Remarks" value={originalPayment.remarks} />
                        {/if}

                        <DetailRow divider />

                        <DetailRow label="Created By" value={originalPayment.createdBy} />
                    </DetailsSection>

                    {#if originalPayment.cashDenominations}
                        <div class="flex flex-col w-full">
                            <h3 class="text-[#262626] font-medium mb-2">Cash Denomination</h3>
                            <CashDenominationSummaryCard record={originalPayment.cashDenominations} />
                        </div>
                    {/if}
                </DetailsSection>
            </div>
        {/if}

        {#if activeRecord?.cashDenominations}
            <div class="flex flex-col mt-6 w-full">
                <h3 class="text-[#262626] font-medium mb-2 px-2.5">Cash Denomination</h3>
                <CashDenominationSummaryCard record={activeRecord.cashDenominations} />
            </div>
        {/if}
    </div>

    {#if isUnpaid && paymentType === 'Cash Sales'}
        <div class="bg-white shadow-[0_-4px_6px_0_rgba(0,0,0,0.03)] flex items-center justify-end gap-3 p-4 self-stretch shrink-0 z-20">
            <PrimaryButton
                handleButtonClick={handleRecordPaymentClick}
                buttonTitle="Record Payment"
                buttonWidth="160px"
                buttonPaddingY="10px"
                buttonPaddingX="16px"
            />
        </div>
    {:else if !isReturned && !isChequeCleared && paymentType !== 'Cash Sales' && activeRecord?.paymentMode?.toLowerCase() === 'cheque'}
        <div class="bg-white shadow-[0_-4px_6px_0_rgba(0,0,0,0.03)] flex items-center justify-end gap-3 p-4 self-stretch shrink-0 z-20">
            {#if canPrintReceipt}
                <!-- mr-auto: far left, away from the other actions. -->
                <div class="mr-auto flex">
                    <IconButton
                        icon="printReceipt"
                        ariaLabel="Print Receipt"
                        tooltipText="Print Receipt"
                        tooltipCentered
                        loading={isPrintingReceipt}
                        onclick={() => onPrintReceipt?.(activeRecord)}
                    />
                </div>
            {/if}
            <PrimaryButton
                handleButtonClick={handleMarkAsReturnedClick}
                buttonType="secondary"
                buttonTitle="Mark as Returned"
                buttonWidth="143px"
                buttonPaddingY="10px"
                buttonPaddingX="16px"
                buttonHeight="40px"
            />
            <PrimaryButton
                handleButtonClick={() => (showClearModal = true)}
                buttonTitle="Mark as Cleared"
                buttonWidth="143px"
                buttonPaddingY="10px"
                buttonPaddingX="16px"
            />
        </div>
    {:else if canReverse || canPrintReceipt}
        <div class="bg-white shadow-[0_-4px_6px_0_rgba(0,0,0,0.03)] flex items-center justify-end gap-3 p-4 self-stretch shrink-0 z-20">
            {#if canPrintReceipt && canReverse}
                <!-- Beside another action it is the icon button; alone, the text button. -->
                <!-- mr-auto: far left, away from the other actions. -->
                <div class="mr-auto flex">
                    <IconButton
                        icon="printReceipt"
                        ariaLabel="Print Receipt"
                        tooltipText="Print Receipt"
                        tooltipCentered
                        loading={isPrintingReceipt}
                        onclick={() => onPrintReceipt?.(activeRecord)}
                    />
                </div>
            {:else if canPrintReceipt}
                <PrimaryButton
                    handleButtonClick={() => onPrintReceipt?.(activeRecord)}
                    buttonType="secondary"
                    buttonTitle="Print Receipt"
                    buttonActionDisabled={isPrintingReceipt}
                    showSpinner={isPrintingReceipt}
                    buttonWidth="140px"
                    buttonPaddingY="10px"
                    buttonPaddingX="16px"
                    buttonHeight="40px"
                />
            {/if}
            {#if canReverse}
                <PrimaryButton
                    handleButtonClick={handleReversePaymentClick}
                    buttonType="secondary"
                    buttonTitle="Reverse Payment"
                    buttonWidth="150px"
                    buttonPaddingY="10px"
                    buttonPaddingX="16px"
                    buttonHeight="40px"
                />
            {/if}
        </div>
    {/if}
</div>


<ChequeReturnModal
    showModal={showReasonModal}
    handleClose={() => showReasonModal = false}
    handleConfirm={handleReasonProvided}
/>

<ChequeClearModal
    showModal={showClearModal}
    loading={isClearing}
    handleClose={() => (showClearModal = false)}
    handleConfirm={handleClearConfirmed}
/>

<PaymentReversalModal
    showModal={showReversalModal}
    handleClose={() => { showReversalModal = false; pendingAction = null; }}
    handleConfirm={handleReversalReasonProvided}
/>

{#if showConfirmModal}
    <DeleteModal
        variant="return"
        title="Confirm Cheque Return"
        description="This action cannot be undone. Are you sure <br/> you want to proceed?"
        cancelText="No, Close"
        deleteButtonText="Yes, Proceed"
        handleCancel={handleCancelConfirmation}
        handleDelete={handleFinalConfirm}
    />
{/if}

{#if showPinScreen}
    <div class="fixed inset-0 z-100 bg-[#F9FAFB]">
        <PinScreenComponent
            transactionType={pendingAction === 'reverse' ? 'reversepayment' : 'markreturn'}
            {businessId}
            onBack={handlePinBack}
            onSuccess={handlePinSuccess}
        />
    </div>
{/if}

{#if isProcessingReturn}
    <div class="fixed inset-0 z-100 flex h-screen w-full flex-col items-center justify-center gap-2 bg-[#F9FAFB]">
        <LottieLoader text="Marking a cheque as returned" />
    </div>
{/if}

{#if isProcessingReversal}
    <div class="fixed inset-0 z-100 flex h-screen w-full flex-col items-center justify-center gap-2 bg-[#F9FAFB]">
        <LottieLoader text="Reversing this payment" />
    </div>
{/if}