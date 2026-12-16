<script>
    import { onMount } from 'svelte';
    import PdfDocument from '$lib/components/pdf/pdfDocument.svelte';
    import ReportPdfTable from '$lib/components/pdf/reportPdfTable.svelte';
    import Header from '$lib/components/receipts/components/header.svelte';
    import DashedDivider from '$lib/components/receipts/components/dashedDivider.svelte';
    import HeadingName from '$lib/components/receipts/components/headingName.svelte';
    import ReceiptInfo from '$lib/components/receipts/components/receiptInfo.svelte';
    import Footer from '$lib/components/receipts/components/footer.svelte';
    import { CRATE_REPORT_COLUMNS, signedCrateAmount } from '$lib/services/pdfService';
    import { showToast, currentBusinessId } from '$lib/stores/globalStore';
    import { printWithHelper } from '$lib/services/printDispatch';
    import { toCrateCollectionPrintPayload } from '$lib/utils/printPayloads';

    // Crate collection invoice, built from the same pieces as the Crate
    // Collection Report (crateCollectionReportPdf.svelte) — one row per vendor.
    const { orderDetails, onDownloadComplete = null, mode = 'download' } = $props();

    let pdfDoc = $state(null);

    function formatAmount(value) {
        const num = Number(value) || 0;
        const abs = Math.abs(num).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        return num < 0 ? `– SR ${abs}` : `SR ${abs}`;
    }

    let vendorRows = $derived(orderDetails?.vendorRows || []);

    let rows = $derived(
        vendorRows.map((vendor) => {
            const cells = {};
            let vendorTotal = 0;
            for (const col of CRATE_REPORT_COLUMNS) {
                const amount = signedCrateAmount(col.key, vendor.amounts?.[col.key] ?? 0);
                vendorTotal += amount;
                cells[col.key] = { qty: String(Number(vendor[col.key]) || 0), amount: formatAmount(amount) };
            }
            return { label: vendor.vendorName || '-', cells, total: formatAmount(vendorTotal) };
        })
    );

    let totalRow = $derived.by(() => {
        const cells = {};
        let grandTotal = 0;
        for (const col of CRATE_REPORT_COLUMNS) {
            let qtySum = 0;
            let amountSum = 0;
            for (const vendor of vendorRows) {
                qtySum += Number(vendor[col.key]) || 0;
                amountSum += signedCrateAmount(col.key, vendor.amounts?.[col.key] ?? 0);
            }
            cells[col.key] = { qty: String(qtySum), amount: formatAmount(amountSum) };
            grandTotal += amountSum;
        }
        return { label: 'Total', cells, total: formatAmount(grandTotal) };
    });

    let leftRows = $derived([
        { label: 'Collection Name', value: orderDetails?.collectionName || '-' },
        { label: 'Vendor Area', value: orderDetails?.collectionArea || '-' },
        { label: 'Credit Note Type', value: 'Crate Collection' }
    ]);

    let rightRows = $derived([
        { label: 'Invoice No.', value: orderDetails?.id || '-' },
        { label: 'Invoice Date', value: orderDetails?.collectionInvoiceDate || '-' },
        { label: 'Collection Date', value: orderDetails?.collectionDate || orderDetails?.collectionInvoiceDate || '-' }
    ]);

    let generatedDateText = $derived.by(() => {
        const now = new Date();
        const datePart = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
        const timePart = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
        return `This report was electronically generated on ${datePart} at ${timePart}`;
    });

    let filename = $derived(`Invoice-${orderDetails?.id || 'Crate-Collection'}.pdf`.replace(/[\/\\?%*:|"<>]/g, '-'));

    onMount(async () => {
        try {
            if (mode === 'preview') {
                await pdfDoc?.previewPDF();
            } else if (mode === 'print') {
                // Till with the print helper: it prints the dot-matrix version.
                // Otherwise (no helper, or any failure before it claims the job)
                // the browser prints this PDF as before.
                const printedByHelper = await printWithHelper({
                    documentType: 'crate_collection_invoice',
                    businessId: $currentBusinessId,
                    orderId: orderDetails?.id,
                    buildPayload: () => toCrateCollectionPrintPayload(orderDetails)
                });
                if (!printedByHelper) await pdfDoc?.printPDF();
            } else {
                showToast('Downloading Invoice...', 'info', true);
                const success = await pdfDoc?.downloadPDF();
                if (success) showToast('Invoice Downloaded', 'success', true);
            }
        } finally {
            onDownloadComplete?.();
        }
    });
</script>

<PdfDocument bind:this={pdfDoc} {filename}>
    <Header address="" phone="" email="" tin="" />
    <div class="flex flex-col items-center justify-center">
        <DashedDivider />
        <HeadingName title="Invoice" />
    </div>

    <div class="mt-4 mb-4">
        <ReceiptInfo {leftRows} {rightRows} />
    </div>

    <ReportPdfTable columns={CRATE_REPORT_COLUMNS} {rows} {totalRow} totalRowClass="bg-[#EDEDED]" />

    <div class="mt-auto pt-10">
        <Footer minimalFooter={true} {generatedDateText} />
    </div>
</PdfDocument>
