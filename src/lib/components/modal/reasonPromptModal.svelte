<script>
    // Destructive-action confirmation that collects a mandatory reason.
    //
    // Shared by Delete Credit Note and Cancel Order: same validation rules and
    // the same shell, with the icon, copy and buttons supplied per use. The
    // `icon` snippet keeps the artwork out of this component, so a new caller
    // brings its own without this file growing a variant list.
    //
    // Pass `cancelText` for the two-button layout (ternary + danger); leave it
    // null for a single full-width danger button. The top-right cross only
    // shows in the single-button layout.
    import { fade, scale } from 'svelte/transition';
    import TextArea from '$lib/components/inputs/textArea.svelte';
    import PrimaryButton from '$lib/components/buttons/primaryButton.svelte';
    import DangerButton from '$lib/components/buttons/dangerButton.svelte';
    import CloseCross from '$lib/components/buttons/closeCross.svelte';

    let {
        showModal = false,
        title = '',
        description = '',
        placeholder = 'Enter reason',
        confirmText = 'Confirm',
        cancelText = null,
        // Shown when the field is submitted empty.
        emptyError = 'Enter a reason',
        // Shown when a reason is present but too short.
        minError = 'Reason must be at least 3 characters long',
        // Shown when the reason runs past the limit.
        maxError = 'Reason cannot exceed 100 characters',
        // 'danger' for a destructive action, 'primary' for a reversible one.
        confirmVariant = 'danger',
        iconBackground = '#FEE2E0',
        icon,
        handleClose,
        handleConfirm
    } = $props();

    const MIN_REASON_CHARS = 3;
    const MAX_REASON_CHARS = 100;

    let reason = $state('');
    let error = $state('');

    $effect(() => {
        if (!showModal) {
            reason = '';
            error = '';
        }
    });

    let trimmedReason = $derived(reason.trim());
    let isTooLong = $derived(trimmedReason.length > MAX_REASON_CHARS);
    let canSubmit = $derived(trimmedReason.length >= MIN_REASON_CHARS && !isTooLong);

    // The over-limit case is surfaced as the user types, since the field no
    // longer truncates for them — they need to see why the button is disabled.
    // Empty and too-short only appear once they try to submit, so the form
    // doesn't nag through the first two characters.
    $effect(() => {
        if (isTooLong) error = maxError;
        else if (error === maxError) error = '';
    });

    function handleInput() {
        if (error && error !== maxError && canSubmit) error = '';
    }

    function onConfirm() {
        if (!trimmedReason) {
            error = emptyError;
            return;
        }
        if (isTooLong) {
            error = maxError;
            return;
        }
        if (trimmedReason.length < MIN_REASON_CHARS) {
            error = minError;
            return;
        }
        handleConfirm?.(trimmedReason);
    }
</script>

{#if showModal}
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
        class="modal-overlay fixed inset-0 z-110 flex items-start justify-center pt-[120px]"
        transition:fade={{ duration: 200 }}
        onclick={handleClose}
    >
        <div
            class="relative flex w-[400px] flex-col items-center rounded-xl bg-white p-6 shadow-[0_20px_24px_-4px_rgba(16,24,40,0.08),0_8px_8px_-4px_rgba(16,24,40,0.03)]"
            transition:scale={{ duration: 200, start: 0.95 }}
            onclick={(e) => e.stopPropagation()}
        >
            <!-- The cancel button already dismisses the two-button layout, so the
                 cross is only needed when there's no other way out. -->
            {#if !cancelText}
                <div class="absolute top-4 right-4">
                    <CloseCross closeForm={handleClose} />
                </div>
            {/if}

            <!-- 56px circle with a 28px icon box. -->
            <div
                class="mb-4 flex h-14 w-14 items-center justify-center rounded-full"
                style="background-color: {iconBackground};"
            >
                {@render icon?.()}
            </div>

            <h2 class="mb-2 text-center text-lg font-semibold text-[#101828]">
                {title}
            </h2>

            <p class="mb-4 text-center tracking-[-0.32px] text-[#939596] px-2.5">
                {description}
            </p>

            <div class="mb-2 w-full">
                <TextArea
                    id="reasonPromptInput"
                    label="Reason"
                    {placeholder}
                    isMandatory={true}
                    rows={4}
                    bind:value={reason}
                    {error}
                    oninput={handleInput}
                />
            </div>

            <div class="flex w-full items-center gap-3 pt-2">
                {#if cancelText}
                    <PrimaryButton
                        buttonTitle={cancelText}
                        buttonType="ternary"
                        buttonWidth="100%"
                        buttonPaddingY="10px"
                        buttonHeight="40px"
                        handleButtonClick={handleClose}
                    />
                {/if}
                {#if confirmVariant === 'primary'}
                    <PrimaryButton
                        buttonTitle={confirmText}
                        buttonType="primary"
                        buttonWidth="100%"
                        buttonPaddingY="10px"
                        buttonHeight="40px"
                        buttonDisabled={!canSubmit}
                        handleButtonClick={onConfirm}
                    />
                {:else}
                    <DangerButton
                        buttonTitle={confirmText}
                        buttonWidth="100%"
                        buttonPaddingY="10px"
                        buttonHeight="40px"
                        buttonDisabled={!canSubmit}
                        handleButtonClick={onConfirm}
                    />
                {/if}
            </div>
        </div>
    </div>
{/if}
