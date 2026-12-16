<script>
    import { copyPageStyles, stylesheetsReady } from '$lib/utils/iframeStyles.js';
    import { tick } from 'svelte';
    import html2canvas from 'html2canvas-pro';
    import { showToast } from '$lib/stores/globalStore';
    import { createPrintablePdf, printJsPdf } from '$lib/utils/printPdf';

    // Generic printable-page shell: renders whatever content is passed as
    // children into an off-screen 960px-wide page, then exposes
    // downloadPDF()/previewPDF() via bind:this. Any report PDF can compose
    // itself from this + the receipts/components building blocks
    // (Header, DashedDivider, Footer) instead of re-implementing the
    // html2canvas/jsPDF pagination logic each time.
    // orientation: 'portrait' (default, A4 210x297mm at a 960px capture width —
    // unchanged from before this prop existed) or 'landscape' (A4 Long
    // 420x210mm at a 1542px capture width, matching the trip sheet's format,
    // for reports with many side-by-side columns).
    let { filename = 'Report.pdf', orientation = 'portrait', children } = $props();

    const PAGE_DIMENSIONS = {
        portrait: { widthMm: 210, heightMm: 297, captureWidthPx: 960 },
        landscape: { widthMm: 420, heightMm: 210, captureWidthPx: 1542 }
    };

    let contentRef = $state(null);

    // buildPdf slices one tall canvas into pages: page 0 shows [0, H) and each
    // later page n shows up to H + n·(H − topMargin), so those are the break
    // lines. A [data-avoid-break] block that would straddle one is pushed down
    // to start just past it — unless it's taller than a page, where splitting
    // can't be avoided anyway.
    function pushBlocksPastPageBreaks(root, pageHeightPx, topMarginPx) {
        const step = pageHeightPx - topMarginPx;
        const gapPx = 8;
        for (const block of root.querySelectorAll('[data-avoid-break]')) {
            const rootTop = root.getBoundingClientRect().top;
            const rect = block.getBoundingClientRect();
            const top = rect.top - rootTop;
            const bottom = rect.bottom - rootTop;
            if (rect.height > step) continue;
            const n = top < pageHeightPx ? 0 : Math.floor((top - pageHeightPx) / step) + 1;
            const breakAt = pageHeightPx + n * step;
            if (bottom > breakAt) {
                const current = parseFloat(block.ownerDocument.defaultView.getComputedStyle(block).marginTop) || 0;
                block.style.marginTop = `${current + (breakAt - top) + gapPx}px`;
            }
        }
    }

    async function renderToCanvas(element) {
        const dims = PAGE_DIMENSIONS[orientation] ?? PAGE_DIMENSIONS.portrait;
        let captureWidthPx = dims.captureWidthPx;

        return new Promise(async (resolve, reject) => {
            const iframe = document.createElement('iframe');
            iframe.style.position = 'fixed';
            iframe.style.left = '-9999px';
            iframe.style.top = '0';
            iframe.style.width = `${captureWidthPx}px`;
            iframe.style.height = '100vh';
            iframe.style.border = 'none';
            iframe.style.zoom = '1';
            document.body.appendChild(iframe);

            const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;

            // Measuring before the styles apply lays the content out unstyled
            // (e.g. an item matrix stacks every column vertically), which locks
            // in a far-too-tall height (blank trailing pages) and a wrong width
            // (clipped table) — so wait for any stylesheet still linked and the
            // fonts before measuring.
            copyPageStyles(iframeDoc);
            await stylesheetsReady(iframeDoc);

            const clone = element.cloneNode(true);
            clone.style.width = `${captureWidthPx}px`;
            clone.style.transform = 'none';
            clone.style.zoom = '1';
            clone.classList.remove('min-h-screen', 'h-full');

            iframeDoc.body.style.margin = '0';
            iframeDoc.body.style.zoom = '1';
            iframeDoc.body.appendChild(clone);

            // Some content (e.g. an item-matrix table with many narrow columns)
            // is naturally wider than the page's base capture width — its
            // w-fit element overflows the fixed-width clone rather than
            // shrinking, so measure it and grow the capture to fit instead of
            // letting html2canvas clip everything past captureWidthPx.
            // Stacked tables (ItemMatrixTables) each carry the marker, and the
            // last one (with its Total column) can be the widest, so measure
            // them all rather than just the first.
            const wideContents = Array.from(clone.querySelectorAll('[data-measure-width]'));
            if (wideContents.length > 0) {
                const neededWidth =
                    Math.ceil(Math.max(...wideContents.map((el) => el.getBoundingClientRect().width))) + 80;
                if (neededWidth > captureWidthPx) {
                    captureWidthPx = neededWidth;
                    iframe.style.width = `${captureWidthPx}px`;
                    clone.style.width = `${captureWidthPx}px`;
                }
            }

            const pdfWidthMm = dims.widthMm;
            const pdfHeightMm = dims.heightMm;
            const topMarginMm = 15;

            const pxPerMm = captureWidthPx / pdfWidthMm;
            const pageHeightPx = pdfHeightMm * pxPerMm;
            const topMarginPx = topMarginMm * pxPerMm;

            clone.style.height = 'auto';
            pushBlocksPastPageBreaks(clone, pageHeightPx, topMarginPx);
            const naturalHeight = clone.scrollHeight;

            let targetHeight = pageHeightPx;

            if (naturalHeight > pageHeightPx) {
                const extraContentHeight = naturalHeight - pageHeightPx;
                const usablePageHeight = pageHeightPx - topMarginPx;
                const extraPages = Math.ceil(extraContentHeight / usablePageHeight);

                targetHeight = pageHeightPx + (extraPages * usablePageHeight);
            }

            clone.style.minHeight = `${targetHeight}px`;
            clone.style.height = `${targetHeight}px`;

            await stylesheetsReady(iframeDoc);

            try {
                const canvas = await html2canvas(clone, {
                    scale: 2,
                    useCORS: true,
                    logging: false,
                    backgroundColor: '#FFFFFF',
                    width: captureWidthPx,
                    height: targetHeight,
                    windowWidth: captureWidthPx,
                    scrollX: 0,
                    scrollY: 0
                });
                document.body.removeChild(iframe);
                resolve(canvas);
            } catch (err) {
                document.body.removeChild(iframe);
                reject(err);
            }
        });
    }

    async function buildPdf() {
        await tick();
        if (!contentRef) throw new Error('PDF content element not found');
        const canvas = await renderToCanvas(contentRef);
        const imgData = canvas.toDataURL('image/jpeg', 0.9);

        const dims = PAGE_DIMENSIONS[orientation] ?? PAGE_DIMENSIONS.portrait;
        const pdf = createPrintablePdf({ orientation, unit: 'mm', format: [dims.widthMm, dims.heightMm] });
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();

        const imgWidth = pdfWidth;
        const imgHeight = (canvas.height * imgWidth) / canvas.width;

        let heightLeft = imgHeight;
        let position = 0;
        const topMargin = 15;

        pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
        heightLeft -= pdfHeight;

        while (heightLeft > 0) {
            pdf.addPage();

            position -= (pdfHeight - topMargin);
            pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);

            pdf.setFillColor(255, 255, 255);
            pdf.rect(0, 0, pdfWidth, topMargin, 'F');

            heightLeft -= (pdfHeight - topMargin);
        }

        return pdf;
    }

    export async function downloadPDF() {
        try {
            const pdf = await buildPdf();
            pdf.save(filename);
            return true;
        } catch (error) {
            console.error(error);
            showToast('Failed to generate PDF', 'error');
            return false;
        }
    }

    export async function previewPDF() {
        try {
            const pdf = await buildPdf();
            const blobUrl = pdf.output('bloburl');
            const opened = window.open(blobUrl, '_blank');
            if (!opened) {
                showToast('Preview blocked by your browser. Please allow pop-ups for this site and try again.', 'error');
                return false;
            }
            return true;
        } catch (error) {
            console.error(error);
            showToast('Failed to generate PDF preview', 'error');
            return false;
        }
    }

    // Prints the same PDF download/preview produce, via a hidden iframe.
    export async function printPDF() {
        try {
            printJsPdf(await buildPdf());
            return true;
        } catch (error) {
            console.error(error);
            showToast('Failed to print PDF', 'error');
            return false;
        }
    }
</script>

<div
    bind:this={contentRef}
    class="mx-auto flex h-full min-h-screen w-full flex-col p-10 bg-white relative"
    style="position: absolute; left: -9999px; top: 0;"
>
    {@render children?.()}
</div>
