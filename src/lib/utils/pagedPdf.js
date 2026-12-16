import { copyPageStyles, stylesheetsReady } from '$lib/utils/iframeStyles.js';
import html2canvas from 'html2canvas-pro';
import { showToast } from '$lib/stores/globalStore';
import { createPrintablePdf, printJsPdf } from '$lib/utils/printPdf';

// Paged A4 documents (Standard Template 1): each `[data-invoice-page]` element
// under the root is drawn to an image, then downloaded, previewed or printed.

/**
 * @param {HTMLElement} root
 * @param {{ width: number, height: number, scale: number }} page
 */
export async function renderPages(root, page) {
	const images = [];
	for (const pageEl of root.querySelectorAll('[data-invoice-page]')) {
		const canvas = await renderToCanvas(/** @type {HTMLElement} */ (pageEl), page);
		images.push(canvas.toDataURL('image/jpeg', 0.9));
	}
	return images;
}

/**
 * @param {string[]} images
 * @param {'download' | 'preview' | 'print'} mode
 * @param {string} fileTitle - "Invoice-INV-MF-26-00001"; also the print tab title
 */
export async function outputPages(images, mode, fileTitle) {
	const pdf = createPrintablePdf({ orientation: 'portrait', unit: 'mm', format: [210, 297] });
	pdf.setProperties({ title: fileTitle });
	images.forEach((img, i) => {
		if (i > 0) pdf.addPage([210, 297], 'portrait');
		pdf.addImage(img, 'JPEG', 0, 0, 210, 297);
	});

	// Print the same pages Download and Preview produce (see printPdf.js for
	// how each browser prints them without a blank extra page).
	if (mode === 'print') {
		printJsPdf(pdf);
		return;
	}

	if (mode === 'preview') {
		const blob = new Blob([pdf.output('arraybuffer')], { type: 'application/pdf' });
		const url = URL.createObjectURL(blob);
		const previewWindow = window.open(url, '_blank');
		if (!previewWindow) {
			showToast('Popup blocked! Please allow popups to preview the document.', 'error');
		}
		setTimeout(() => URL.revokeObjectURL(url), 10000);
	} else {
		pdf.save(`${fileTitle}.pdf`);
	}
}

async function renderToCanvas(element, { width, height, scale }) {
	const iframe = document.createElement('iframe');
	Object.assign(iframe.style, {
		position: 'fixed',
		left: '-9999px',
		top: '0',
		width: `${width}px`,
		height: `${height + 40}px`,
		border: 'none'
	});
	document.body.appendChild(iframe);
	try {
		const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
		copyPageStyles(iframeDoc);
		const clone = element.cloneNode(true);
		iframeDoc.body.style.margin = '0';
		iframeDoc.body.appendChild(clone);

		await stylesheetsReady(iframeDoc);

		return await html2canvas(/** @type {HTMLElement} */ (clone), {
			scale,
			useCORS: true,
			logging: false,
			backgroundColor: '#FFFFFF',
			width,
			windowWidth: width,
			scrollX: 0,
			scrollY: 0
		});
	} finally {
		document.body.removeChild(iframe);
	}
}
