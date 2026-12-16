<script>
    import { fade } from "svelte/transition";
    import PrimaryButton from "$lib/components/buttons/primaryButton.svelte";
    import { formatAndSplitMonetaryValue } from "$lib/utils/GlobalUtilityFunction";
    import { showToast } from "$lib/stores/globalStore"; 
    import PaymentReceipt from '$lib/components/receipts/payment/paymentReceipt.svelte';
    import { BANKS_NAME_CONSTANTS } from '$lib/utils/constants/CommonConstants';
    import PaymentSuccessIcon from '$lib/components/icons/payments/paymentSuccessIcon.svelte';
    import DividerLineIcon from '$lib/components/icons/payments/dividerLineIcon.svelte';
    import LoadingSpinnerIcon from '$lib/components/icons/payments/loadingSpinnerIcon.svelte';

    let {
        successData = {
            accountName: "Unknown",
            amount: 0,
            paymentMethod: "Cash",
            paymentNumber: "-",
            referenceNumber: "-",
            bankName: "-",
            bankNameLabel: "-",
            chequeDate: null
        },
        handleClose,
        handleRecordAnother 
    } = $props();

    let isDownloading = $state(false);
    let showReceiptGenerator = $state(false);

    let paymentDetails = $derived({
        id: successData.id ?? successData._id ?? Math.floor(Math.random() * 100000).toString(),
        vendor: successData.accountName ?? successData.vendor_name,
        paymentNumber: successData.paymentNumber ?? successData.payment_number,
        invoiceNumbers: successData.invoiceNumbers ?? [],
        date: new Date().toLocaleDateString(),
        dateTime: successData.dateTime ?? successData.recorded_at ?? new Date().toLocaleString(),
        amount: successData.amount,
        paymentCollector: successData.paymentCollector ?? successData.recorded_by_name,
        paymentMethod: successData.paymentMethod ?? successData.payment_method ?? 'Cash',
        chequeBank:
            successData.bankNameLabel ??
            successData.bankName ??
            BANKS_NAME_CONSTANTS.find((bank) => bank.id === successData.bankId)?.name,
        chequeDate: successData.chequeDate,
        referenceNumber: successData.referenceNumber ?? successData.reference_number,
        closingBalance: successData.balanceAfterPayment ?? successData.closingBalance ?? successData.closing_balance,
    });

    const handleDownloadReceipt = () => {
        if (isDownloading) return;
        
        isDownloading = true;
        showReceiptGenerator = true;
    };

    const handleDownloadComplete = () => {
        isDownloading = false;
        showReceiptGenerator = false;
    };
</script>

<div
    class="fixed inset-0 z-50 flex min-h-screen flex-col bg-[#F9FAFB]"
    transition:fade={{ duration: 200 }}
>
    <div class="flex flex-1 flex-col items-center justify-center px-6 pb-10"> 
        
        <div class="relative w-[345px]" style="filter: drop-shadow(0 4px 12px rgba(0, 0, 0, 0.02)) drop-shadow(0 2px 6px rgba(0, 0, 0, 0.04));">
            
            <div class="absolute left-36 -top-7 flex p-3 rounded-full z-9" style="background: linear-gradient(180deg, #15DB7F 0%, #0E8F53 130.68%); box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.02), 0 0 6px 0 rgba(0, 0, 0, 0.04);">
                <PaymentSuccessIcon size={32} />
            </div>

            <div class="relative min-h-[284px] pb-8">
                <div class="absolute inset-0 bg-white" style="--scallop-unit: 26px; --scallop-radius: 9px; border-radius: 16px 16px 0 0; -webkit-mask: radial-gradient(circle at 50% 100%, transparent var(--scallop-radius), black var(--scallop-radius)) bottom / var(--scallop-unit) 100% repeat-x; mask: radial-gradient(circle at 50% 100%, transparent var(--scallop-radius), black var(--scallop-radius)) bottom / var(--scallop-unit) 100% repeat-x;"></div>

                <div class="relative flex flex-col items-center">
                    <div class="mt-12 text-xl font-semibold text-[#262626] text-center">Payment Success!</div>

                    <DividerLineIcon size={200} class="mt-4" />

                    <div class="mt-4 flex items-center justify-center gap-1">
                        <span class="text-sm text-[#8C8D8F]">From</span>
                        <span class="text-sm font-medium text-[#262626]">{successData.accountName}</span>
                    </div>

                    <div class="mt-1.5 flex flex-col items-center text-center">
                        <div class="flex items-baseline gap-2">
                            <span class="text-[28px] font-semibold text-[#262626]">SR</span>
                            <div class="flex items-baseline">
                                <span class="text-[28px] font-semibold text-[#262626]">{formatAndSplitMonetaryValue(successData.amount).whole}</span>
                                <span class="text-[20px] font-semibold text-[#262626]">.{formatAndSplitMonetaryValue(successData.amount).decimal}</span>
                            </div>
                        </div>
                    </div>

                    <DividerLineIcon size={200} class="mt-4 mb-2" />

                    <div class="mt-3 flex w-full flex-col gap-4 px-4 pb-2">
                        <div class="flex flex-col items-center justify-center gap-1 text-center">
                            <span class="text-sm text-[#8C8D8F]">Payment Number</span>
                            <span class="text-base font-medium text-[#262626]">{successData.paymentNumber || '-'}</span>
                        </div>
                        
                        <div class="flex flex-col items-center justify-center gap-1 text-center">
                            <span class="text-sm text-[#8C8D8F]">Payment Method</span>
                            <span class="text-base font-medium text-[#262626] capitalize">{successData.paymentMethod || '-'}</span>
                        </div>

                        {#if successData.paymentMethod?.toLowerCase() === 'cheque'}
                            <div class="flex flex-col items-center justify-center gap-1 text-center">
                                <span class="text-sm text-[#8C8D8F]">Bank Name</span>
                                <span class="text-base font-medium text-[#262626]">
                                    {successData.bankNameLabel || successData.bankName || '-'}
                                </span>
                            </div>

                            <div class="flex flex-col items-center justify-center gap-1 text-center">
                                <span class="text-sm text-[#8C8D8F]">Cheque Date</span>
                                <span class="text-base font-medium text-[#262626]">
                                    {successData.chequeDate ? new Date(successData.chequeDate).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }) : '-'}
                                </span>
                            </div>

                            <div class="flex flex-col items-center justify-center gap-1 text-center">
                                <span class="text-sm text-[#8C8D8F]">Reference Number</span>
                                <span class="text-base font-medium text-[#262626] break-all">{successData.referenceNumber || '-'}</span>
                            </div>
                        {:else if successData.paymentMethod?.toLowerCase() === 'bank transfer'}
                            <div class="flex flex-col items-center justify-center gap-1 text-center">
                                <span class="text-sm text-[#8C8D8F]">Reference Number</span>
                                <span class="text-base font-medium text-[#262626] break-all">{successData.referenceNumber || '-'}</span>
                            </div>
                        {/if}
                    </div>

                </div>
            </div>
        </div>

        <div class="mt-10 flex w-[345px] flex-col items-center">
            <div 
                class="w-[132px] cursor-pointer px-1.5 hover:bg-[#F3F0FF] rounded-md py-1 flex justify-center"
                role="button"
                tabindex="0"
                onclick={handleDownloadReceipt}
                onkeydown={(e) => e.key === 'Enter' && handleDownloadReceipt()}
            >
                {#if isDownloading}
                    <LoadingSpinnerIcon size={20} class="animate-spin" />
                {:else}
                    <button class="text-sm font-medium cursor-pointer text-[#623CEA]">
                        Print Receipt
                    </button>
                {/if}
            </div>
        </div>

    </div>

    <div
        class="flex w-full flex-row h-22 gap-3 items-center justify-center bg-[#F9FAFB] px-6 py-6"
        style="box-shadow: 0 -4px 6px 0 rgba(0, 0, 0, 0.03);"
    >
        <PrimaryButton
            handleButtonClick={handleClose}
            buttonTitle="Close"
            buttonType="secondary"
            buttonWidth="210px"
            buttonHeight="44px"
        />

        <PrimaryButton
            handleButtonClick={handleRecordAnother}
            buttonTitle="Record Another Payment"
            buttonWidth="210px"
            buttonHeight="44px"
        />
    </div>

    {#if showReceiptGenerator}
        <PaymentReceipt
            {paymentDetails} 
            onDownloadComplete={handleDownloadComplete} 
        />
    {/if}

</div>