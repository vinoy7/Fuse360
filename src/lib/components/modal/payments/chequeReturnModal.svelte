<script>
    import { fade, scale } from 'svelte/transition';
    import DropdownInput from '$lib/components/inputs/DropDown/dropdownInput.svelte';
    import DropdownListPlain from '$lib/components/inputs/DropDown/dropdownListPlain.svelte';
    import PrimaryButton from '$lib/components/buttons/primaryButton.svelte';
    import ChequeReturnIcon from '$lib/components/icons/payments/chequeReturnIcon.svelte';

    let { 
        showModal = false, 
        handleClose, 
        handleConfirm 
    } = $props();

    let selectedReason = $state('');
    let isDropdownOpen = $state(false);
    let reasonError = $state('');

    $effect(() => {
        if (!showModal) {
            selectedReason = '';
            isDropdownOpen = false;
            reasonError = '';
        }
    });

    const reasons = [
        'Insufficient balance',
        'Cheque returned to issuer',
        'Incorrect information in Cheque',
        'Damaged Cheque',
        'Cheque misplaced',
        'Refer to Drawer'
    ];

    // The CTA only looks disabled, so a click with no reason lands here and
    // flags the dropdown instead of doing nothing.
    function onConfirm() {
        if (!selectedReason) {
            reasonError = 'Select a Reason';
            return;
        }
        handleConfirm?.(selectedReason);
    }

    function handleOutsideClick(e) {
        if (isDropdownOpen) {
            isDropdownOpen = false;
        }
    }
</script>

<svelte:window onclick={handleOutsideClick} />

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
            <div class="mb-4 flex items-center justify-center rounded-full bg-[#F3F0FF] p-3">
                <ChequeReturnIcon size={32} />
            </div>

            <h2 class="mb-2 text-center text-lg font-semibold text-[#101828]">
                Mark as Returned
            </h2>
            
            <p class="mb-4 text-center tracking-[-0.32px] text-[#939596]">
                Once this payment is marked as returned, the amount will be added back to vendor’s Total Due.
            </p>

            <div class="mb-2 w-full">
                <DropdownInput
                    title="Select a Reason"
                    isMandatory={true}
                    placeholder="Select Reason"
                    isSearchable={false}
                    bind:value={selectedReason}
                    selectedValue={selectedReason}
                    bind:dropdownVisibility={isDropdownOpen}
                    dropdownTrigger={() => isDropdownOpen = !isDropdownOpen}
                    showError={!!reasonError}
                    errorMessage={reasonError}
                    top="68px"
                    maxHeight="232px"
                >
                    {#each reasons as reason}
                        <DropdownListPlain
                            title={reason}
                            isSelected={reason === selectedReason}
                            handleClick={(e) => {
                                e.stopPropagation();
                                selectedReason = reason;
                                isDropdownOpen = false;
                                reasonError = '';
                            }}
                        />
                    {/each}
                </DropdownInput>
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
                    buttonTitle="Mark as Returned" 
                    buttonType="primary" 
                    buttonWidth="100%" 
                    buttonHeight="40px" 
                    buttonDisabled={!selectedReason}
                    handleButtonClick={onConfirm} 
                />
            </div>
        </div>
    </div>
{/if}