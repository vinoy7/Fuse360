<script>
    // Cheque details, laid out like smartPaymentDrawer.
    import { fly } from 'svelte/transition';
    import PrimaryButton from '$lib/components/buttons/primaryButton.svelte';
    import CloseCross from '$lib/components/buttons/closeCross.svelte';
    import { formatAndSplitMonetaryValue, getVendorLogo } from '$lib/utils/GlobalUtilityFunction';
    import DetailsSection from './detailsSection.svelte';
    import DetailRow from './detailRow.svelte';

    let { chequeDetails, onClose, onMarkAsCleared, onMarkAsReturned, onPrintReceipt, isPrintingReceipt = false } = $props();

    let vendorLogo = $derived(getVendorLogo(chequeDetails?.vendor || ''));
    let amountFormatted = $derived(formatAndSplitMonetaryValue(chequeDetails?.amount || 0));
    let isPending = $derived(chequeDetails?.status === 'Pending Deposit');
</script>

<div class="flex flex-col h-full bg-[#F9FAFB] shadow-xl overflow-hidden rounded-2xl ">

    <div class="flex items-center justify-between p-4 bg-white shadow-[0_2px_8px_0_rgba(0,0,0,0.04)] z-10 relative shrink-0">
        <h2 class="text-[#262626] text-xl font-medium">Cheque Details</h2>
        <CloseCross closeForm={onClose} />
    </div>

    <div class="flex-1 overflow-y-auto p-4 flex flex-col">

        <div class="flex flex-col items-start p-4 gap-3 bg-white rounded-xl border border-[#F4F4F5] w-full" in:fly={{ y: 5, duration: 200 }}>
            <div class="flex flex-col items-center gap-3 w-full py-2">
                <div class="w-11 h-11 rounded-full overflow-hidden">
                    <img src={vendorLogo} alt="Logo" class="w-full h-full object-cover"/>
                </div>
                <div class="text-center w-full wrap-break-word">
                    <span class="text-[#8C8D8F]">From </span>
                    <span class="text-[#262626] font-medium">{chequeDetails?.vendor || '-'}</span>
                </div>
                <div class="flex items-baseline justify-center">
                    <span class="text-[#262626] text-2xl font-semibold">SR {amountFormatted.whole}</span>
                    <span class="text-[#262626] text-lg font-semibold">.{amountFormatted.decimal}</span>
                </div>
            </div>
        </div>

        <div class="mt-6">
            <DetailsSection title="Details">
                <DetailRow label="Status" status={chequeDetails?.status} />
                <DetailRow label="Cheque Number" value={chequeDetails?.chequeNumber} />
                <DetailRow label="Cheque Date" value={chequeDetails?.chequeDateLabel} />
                <DetailRow label="Bank Name" value={chequeDetails?.chequeBank} />

                <DetailRow divider />

                {#if chequeDetails?.status === 'Cleared'}
                    <DetailRow label="Cleared On" value={chequeDetails?.clearedOnLabel} />
                    <DetailRow label="Bank Reference Number" value={chequeDetails?.bankReference} />
                    <DetailRow divider />
                {:else if chequeDetails?.status === 'Returned'}
                    <DetailRow label="Returned On" value={chequeDetails?.returnedOnLabel} />
                    <DetailRow label="Reason for Return" value={chequeDetails?.returnReason} />
                    <DetailRow divider />
                {/if}

                <DetailRow label="Payment Number" value={chequeDetails?.paymentNumber} />
                <DetailRow label="Payment Received Date" value={chequeDetails?.receivedDateLabel} />
                <DetailRow label="Created By" value={chequeDetails?.createdBy} />
            </DetailsSection>
        </div>
    </div>

    {#if isPending}
        <div class="bg-white shadow-[0_-4px_6px_0_rgba(0,0,0,0.03)] flex items-center justify-end gap-3 p-4 self-stretch shrink-0 z-20">
            <PrimaryButton
                handleButtonClick={() => onMarkAsReturned?.(chequeDetails)}
                buttonType="secondary"
                buttonTitle="Mark as Returned"
                buttonWidth="143px"
                buttonPaddingY="10px"
                buttonPaddingX="16px"
                buttonHeight="40px"
            />
            <PrimaryButton
                handleButtonClick={() => onMarkAsCleared?.(chequeDetails)}
                buttonTitle="Mark as Cleared"
                buttonWidth="143px"
                buttonPaddingY="10px"
                buttonPaddingX="16px"
                buttonHeight="40px"
            />
        </div>
    {:else if chequeDetails?.status === 'Cleared' && onPrintReceipt}
        <!-- Only action in the footer, so the text button (same as smartPaymentDrawer). -->
        <div class="bg-white shadow-[0_-4px_6px_0_rgba(0,0,0,0.03)] flex items-center justify-end gap-3 p-4 self-stretch shrink-0 z-20">
            <PrimaryButton
                handleButtonClick={() => onPrintReceipt?.(chequeDetails)}
                buttonType="secondary"
                buttonTitle="Print Receipt"
                buttonActionDisabled={isPrintingReceipt}
                showSpinner={isPrintingReceipt}
                buttonWidth="140px"
                buttonPaddingY="10px"
                buttonPaddingX="16px"
                buttonHeight="40px"
            />
        </div>
    {/if}
</div>
