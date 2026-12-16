<script>
    // Payment reversal's reason capture, on the shared reason-prompt shell so the
    // validation rules stay in one place. Reversal is not destructive in the
    // delete sense, so it uses the primary button and the normal focus ring.
    import ReasonPromptModal from '$lib/components/modal/reasonPromptModal.svelte';
    import PaymentReversalIcon from '$lib/components/icons/payments/paymentReversalIcon.svelte';

    let {
        showModal = false,
        handleClose,
        handleConfirm
    } = $props();
</script>

<ReasonPromptModal
    {showModal}
    title="Payment Reversal"
    description="Once a payment is reversed, this action cannot be undone."
    placeholder="Enter reason"
    confirmText="Reverse Payment"
    confirmVariant="primary"
    iconBackground="#EDE8FF"
    emptyError="Enter a reason for reversing this payment"
    {handleClose}
    {handleConfirm}
>
    {#snippet icon()}
        <PaymentReversalIcon size={28} />
    {/snippet}
</ReasonPromptModal>
