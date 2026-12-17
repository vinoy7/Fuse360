<script>
    // The two cheque status changes, in one place so the Cheques table, the
    // cheque drawer and the payment drawer all run the same flow.
    //   Cleared:  bank reference modal -> toast
    //   Returned: reason modal -> confirm -> PIN (markreturn) -> loader -> toast
    // (the Returned half is the existing payment-drawer flow, unchanged)
    import ChequeClearModal from './chequeClearModal.svelte';
    import ChequeReturnModal from './chequeReturnModal.svelte';
    import DeleteModal from '$lib/components/modal/deleteModal.svelte';
    import PinScreenComponent from '$lib/components/forms/pinScreenComponent.svelte';
    import LottieLoader from '$lib/components/loading/lottieLoader.svelte';
    import { markChequeAsCleared, markChequeAsReturned } from '$lib/services/chequeService';
    import { currentBusinessData, showToast } from '$lib/stores/globalStore';

    // onChanged(chequeId, newStatus) runs after either change is saved.
    let { onChanged } = $props();

    let businessId = $derived($currentBusinessData?.id);
    let cheque = $state(null);
    let showClearModal = $state(false);
    let isClearing = $state(false);
    let showReasonModal = $state(false);
    let showConfirmModal = $state(false);
    let showPinScreen = $state(false);
    let isProcessingReturn = $state(false);
    let pendingReturnReason = $state('');

    export function startClear(target) {
        cheque = target;
        showClearModal = true;
    }

    export function startReturn(target) {
        cheque = target;
        showReasonModal = true;
    }

    async function handleClearConfirmed(bankReference) {
        isClearing = true;
        try {
            await markChequeAsCleared(cheque.id, bankReference);
            showClearModal = false;
            showToast('Cheque marked as cleared', 'success', true);
            await onChanged?.(cheque.id, 'Cleared');
        } catch (error) {
            showToast('Failed to mark cheque as cleared', 'error');
        } finally {
            isClearing = false;
        }
    }

    function handleReasonProvided(reason) {
        // Reason modal stays open underneath, as in smartPaymentDrawer.
        pendingReturnReason = reason;
        showConfirmModal = true;
    }

    function handleFinalConfirm() {
        showConfirmModal = false;
        showPinScreen = true;
    }

    function handlePinBack() {
        showPinScreen = false;
        showReasonModal = false;
        pendingReturnReason = '';
    }

    async function handlePinSuccess() {
        showPinScreen = false;
        isProcessingReturn = true;
        try {
            await markChequeAsReturned(cheque.id, pendingReturnReason);
            showReasonModal = false;
            showToast('Cheque marked as returned', 'success', true);
            await onChanged?.(cheque.id, 'Returned');
        } catch (error) {
            showToast('Failed to mark cheque as returned', 'error');
        } finally {
            isProcessingReturn = false;
            pendingReturnReason = '';
        }
    }
</script>

<ChequeClearModal
    showModal={showClearModal}
    loading={isClearing}
    handleClose={() => (showClearModal = false)}
    handleConfirm={handleClearConfirmed}
/>

<ChequeReturnModal
    showModal={showReasonModal}
    handleClose={() => (showReasonModal = false)}
    handleConfirm={handleReasonProvided}
/>

{#if showConfirmModal}
    <DeleteModal
        variant="return"
        title="Confirm Cheque Return"
        description="This action cannot be undone. Are you sure <br/> you want to proceed?"
        cancelText="No, Close"
        deleteButtonText="Yes, Proceed"
        handleCancel={() => (showConfirmModal = false)}
        handleDelete={handleFinalConfirm}
    />
{/if}

{#if showPinScreen}
    <div class="fixed inset-0 z-100 bg-[#F9FAFB]">
        <PinScreenComponent
            transactionType="markreturn"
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
