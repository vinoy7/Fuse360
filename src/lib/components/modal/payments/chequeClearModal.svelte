<script>
    // Sibling of chequeReturnModal: asks for the bank reference number before
    // a cheque is marked as cleared.
    import { fade, scale } from 'svelte/transition';
    import InputField from '$lib/components/inputs/inputField.svelte';
    import PrimaryButton from '$lib/components/buttons/primaryButton.svelte';

    let {
        showModal = false,
        loading = false,
        handleClose,
        handleConfirm
    } = $props();

    let bankReference = $state('');
    let referenceError = $state('');
    let inputRef = $state(null);

    $effect(() => {
        if (!showModal) {
            bankReference = '';
            referenceError = '';
        }
    });

    $effect(() => {
        if (showModal && inputRef) inputRef.focus();
    });

    function onConfirm() {
        const value = bankReference.trim();
        if (!value) {
            referenceError = 'Enter the Bank Reference Number';
            return;
        }
        handleConfirm?.(value);
    }
</script>

{#if showModal}
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
        class="modal-overlay fixed inset-0 z-100 flex items-start justify-center pt-[120px]"
        transition:fade={{ duration: 200 }}
        onclick={handleClose}
    >
        <div
            class="flex w-[400px] flex-col items-center rounded-xl bg-white p-6 shadow-[0_20px_24px_-4px_rgba(16,24,40,0.08),0_8px_8px_-4px_rgba(16,24,40,0.03)]"
            transition:scale={{ duration: 200, start: 0.95 }}
            onclick={(e) => e.stopPropagation()}
        >
            <!-- Design system illustration "Mark as Cleared": 32px icon on #EDE8FF. -->
            <div class="mb-4 flex items-center justify-center rounded-full bg-[#EDE8FF] p-3">
                <img src="/chequeCleared.svg" alt="" width="32" height="32" class="block" />
            </div>

            <h2 class="mb-2 text-center text-lg font-semibold text-[#101828]">
                Mark as Cleared
            </h2>

            <p class="mb-4 text-center tracking-[-0.32px] text-balance text-[#939596]">
                Enter the reference number from the bank statement to confirm this cheque has been cleared.
            </p>

            <div class="mb-2 w-full">
                <InputField
                    id="chequeBankReferenceInput"
                    label="Bank Reference Number"
                    placeholder="Enter reference number"
                    isMandatory={true}
                    bind:value={bankReference}
                    bind:inputRef
                    error={referenceError}
                    maxlength="25"
                    oninput={() => (referenceError = '')}
                    onkeydown={(e) => e.key === 'Enter' && onConfirm()}
                />
            </div>

            <div class="flex w-full gap-3 pt-2">
                <PrimaryButton
                    buttonTitle="Close"
                    buttonType="secondary"
                    buttonWidth="100%"
                    buttonHeight="40px"
                    handleButtonClick={handleClose}
                />

                <PrimaryButton
                    buttonTitle="Mark as Cleared"
                    buttonType="primary"
                    buttonWidth="100%"
                    buttonHeight="40px"
                    buttonDisabled={!bankReference.trim()}
                    showSpinner={loading}
                    handleButtonClick={onConfirm}
                />
            </div>
        </div>
    </div>
{/if}
