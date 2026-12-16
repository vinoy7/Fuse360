<script>
    import { onMount } from 'svelte';
    import { currentBusinessId } from '$lib/stores/globalStore';
    import { printWithHelper } from '$lib/services/printDispatch';
    import { toPaymentReceiptPayload } from '$lib/utils/printPayloads';
    import { toAmountDue } from '$lib/utils/constants/vendorLedger.js';

    import AmountSummary from '$lib/components/receipts/components/amountSummary.svelte';
    import DashedDivider from '$lib/components/receipts/components/dashedDivider.svelte';
    import Footer from '$lib/components/receipts/components/footer.svelte';
    import Header from '$lib/components/receipts/components/header.svelte';
    import HeadingName from '$lib/components/receipts/components/headingName.svelte';
    import ReceiptInfo from '$lib/components/receipts/components/receiptInfo.svelte';
    
    let { paymentDetails, onDownloadComplete } = $props();

    let receiptContainer = $state(null);

    const REFERENCE_NUMBER_METHODS = ['cheque', 'bank transfer'];

    const showReferenceNumber = $derived(
        REFERENCE_NUMBER_METHODS.includes(paymentDetails.paymentMethod?.toLowerCase())
    );
    
    const isCheque = $derived(paymentDetails.paymentMethod?.toLowerCase() === 'cheque');

    const formatCurrency = (value) => {
        if (value == null || value === '') return '-';

        return `SR ${new Intl.NumberFormat('en-IN', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(value)}`;
    };

    const formatDateTime = (dateInput) => {
        if (!dateInput) return '-';

        if (typeof dateInput === 'string' && dateInput.match(/^\d{2}\/\d{2}\/\d{4}/)) {
            const [datePart, timePart] = dateInput.split(', ');
            const [day, month, year] = datePart.split('/');
            const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
            const monthName = months[parseInt(month, 10) - 1];

            let formattedTime = '';
            if (timePart) {
                const [h, m] = timePart.split(':');
                let hours = parseInt(h, 10);
                const minutes = m.padStart(2, '0');
                const ampm = hours >= 12 ? 'PM' : 'AM';
                hours = hours % 12 || 12;
                formattedTime = `  ${hours.toString().padStart(2, '0')}:${minutes}${ampm}`;
            }
            return `${monthName} ${parseInt(day, 10)}, ${year}${formattedTime}`;
        }
        if (typeof dateInput === 'string' && dateInput.match(/^[A-Za-z]{3}\s\d{1,2},\s\d{4}/)) {
            const d = new Date(dateInput);
            if (!isNaN(d.getTime())) {
                const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
                let hours = d.getHours();
                const minutes = d.getMinutes().toString().padStart(2, '0');
                const ampm = hours >= 12 ? 'PM' : 'AM';
                hours = hours % 12 || 12;
                return `${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}  ${hours.toString().padStart(2, '0')}:${minutes}${ampm}`;
            }
            const match = dateInput.match(/^([A-Za-z]{3}\s\d{1,2},\s\d{4}),\s(\d{1,2}:\d{2})\s(AM|PM)$/);
            if (match) {
                return `${match[1]}  ${match[2].padStart(5, '0')}${match[3]}`;
            }
        }

        return dateInput;
    };

   const rows = $derived([
        { label: 'Vendor', value: paymentDetails.vendor ?? '-' },
        { label: 'Payment Number', value: paymentDetails.paymentNumber ?? '-' },
        ...(paymentDetails.invoiceNumbers?.length
            ? [{ label: 'Invoice Number', value: paymentDetails.invoiceNumbers.join(', ') }]
            : []),
        { label: 'Date and Time', value: formatDateTime(paymentDetails.dateTime ?? paymentDetails.date) },
        { label: 'Amount', value: formatCurrency(paymentDetails.amount) },
        { label: 'Payment Collector', value: paymentDetails.paymentCollector ?? '-' },
        { label: 'Payment Method', value: paymentDetails.paymentMethod ?? '-' },
        ...(isCheque
            ? [
                { label: 'Bank Name', value: paymentDetails.chequeBank || '-' },
                { 
                    label: 'Cheque Date', 
                    value: paymentDetails.chequeDate 
                        ? new Date(paymentDetails.chequeDate).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) 
                        : '-' 
                }
              ]
            : []),
        ...(showReferenceNumber
            ? [{ label: 'Reference Number', value: paymentDetails.referenceNumber || '-' }]
            : []),
        { label: 'Balance after the payment', value: formatCurrency(toAmountDue(paymentDetails.closingBalance)) },
    ]);

    onMount(() => {
        if (receiptContainer) {
            document.body.appendChild(receiptContainer);
        }

        let isCompleted = false;
        let unmounted = false;

        const finishPrinting = () => {
            if (!isCompleted) {
                isCompleted = true;
                if (onDownloadComplete) onDownloadComplete();
            }
        };

        window.addEventListener('afterprint', finishPrinting);

        // Till with the print helper installed: it prints the ESC/P version of
        // this receipt. Otherwise (no helper, or any failure before it claims
        // the job) fall through to the browser print below, unchanged.
        (async () => {
            const printedByHelper = await printWithHelper({
                documentType: 'payment_receipt',
                businessId: $currentBusinessId,
                orderId: paymentDetails.paymentNumber,
                buildPayload: () => toPaymentReceiptPayload(paymentDetails)
            });
            if (unmounted) return;

            if (printedByHelper) {
                finishPrinting();
                return;
            }

            setTimeout(() => {
                window.print();
                setTimeout(finishPrinting, 500);
            }, 150);
        })();

        return () => {
            unmounted = true;
            window.removeEventListener('afterprint', finishPrinting);
            if (receiptContainer && receiptContainer.parentNode) {
                receiptContainer.parentNode.removeChild(receiptContainer);
            }
        };
    });
</script>

<style>
    @media print {
        :global(html, body) {
            height: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
        }

        :global(body > *:not(#print-receipt-container)) {
            display: none !important;
        }

        #print-receipt-container {
            display: block !important;
            width: 100% !important;
            height: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            background-color: white !important;
        }

        @page {
            margin: 0.5cm;
            size: A4;
        }
    }

    #print-receipt-container {
        width: 100%;
        height: 100%;
    }

    .receipt-wrapper {
        position: relative;
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: column;
        box-sizing: border-box;
    }

    .receipt-footer {
        position: absolute;
        bottom: 0;
        left: 0;
        right: 0;
    }
</style>

<div
    id="print-receipt-container"
    bind:this={receiptContainer}
    class="hidden bg-white text-black"
>
    <div class="receipt-wrapper max-w-3xl mx-auto p-10">
        <Header />

        <div class="flex flex-col items-center justify-center">
            <DashedDivider />
            <HeadingName title="Receipt" offset="underline-offset-3" />
        </div>

        <ReceiptInfo
            splitMode={true}
            leftRows={rows}
            rightRows={rows}
        />

        <div class="receipt-footer">
            <Footer
                minimalFooter={true}
                generatedDateText={`This receipt was electronically generated on ${formatDateTime(new Date().toLocaleString('en-US'))}`}
            />
        </div>
    </div>
</div>