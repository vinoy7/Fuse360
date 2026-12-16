import jsPDF from 'jspdf';

// Browser print for every document we render to page images: invoices,
// proformas, crate collections, purchase orders, trip sheets, bulk invoice/PO
// and the PDF reports.
//
// Chrome / Edge: print the PDF itself. PDF page sizes are exact, and the
// print dialog fits the page to whatever paper is loaded (A4 or Letter).
//
// Safari / Firefox: printing a PDF loaded in an iframe is unreliable there
// (blank page, or the app screen instead of the document). So the PDF is
// built with createPrintablePdf, which records what is drawn on each page,
// and those same images are printed as an HTML page instead.

/**
 * A jsPDF that also records what is drawn on each page, so printJsPdf can
 * rebuild the pages as HTML. Records what our print paths use: addPage,
 * addImage, filled rects (the white top margin on continuation pages) and
 * the title from setProperties.
 * @param {any} options - jsPDF constructor options
 */
export function createPrintablePdf(options) {
	const pdf = new jsPDF(options);
	/** @type {{ width: number, height: number, ops: any[] }[]} */
	const pages = [];
	const startPage = () =>
		pages.push({
			width: pdf.internal.pageSize.getWidth(),
			height: pdf.internal.pageSize.getHeight(),
			ops: []
		});
	const currentOps = () => pages[pages.length - 1].ops;
	startPage();

	let fillColor = 'rgb(0,0,0)';
	const { addPage, addImage, rect, setFillColor, setProperties } = pdf;

	pdf.addPage = function (...args) {
		const result = addPage.apply(this, args);
		startPage();
		return result;
	};
	pdf.addImage = function (imageData, format, x, y, w, h, ...rest) {
		const src = typeof imageData === 'string' ? imageData : imageData?.toDataURL?.('image/jpeg', 0.9);
		if (src) currentOps().push({ kind: 'image', src, x, y, w, h });
		return addImage.call(this, imageData, format, x, y, w, h, ...rest);
	};
	pdf.setFillColor = function (r, g, b, ...rest) {
		if (typeof r === 'number' && typeof g === 'number' && typeof b === 'number') {
			fillColor = `rgb(${r},${g},${b})`;
		} else if (typeof r === 'string') {
			fillColor = r;
		}
		return setFillColor.call(this, r, g, b, ...rest);
	};
	pdf.rect = function (x, y, w, h, style, ...rest) {
		if (style === 'F' || style === 'FD' || style === 'DF') {
			currentOps().push({ kind: 'rect', x, y, w, h, color: fillColor });
		}
		return rect.call(this, x, y, w, h, style, ...rest);
	};
	pdf.setProperties = function (props, ...rest) {
		if (props?.title) pdf.__printTitle = props.title;
		return setProperties.call(this, props, ...rest);
	};

	pdf.__printPages = pages;
	return pdf;
}

// Chrome and Edge (and other Chromium browsers); not Safari or Firefox.
function isChromium() {
	const ua = navigator.userAgent;
	return /Chrome\/|Chromium\//.test(ua) && !/Firefox\//.test(ua);
}

/** Prints a built jsPDF: the PDF itself in Chromium, its recorded pages as HTML elsewhere. */
export function printJsPdf(pdf, title) {
	const pages = pdf.__printPages;
	if (!isChromium() && pages?.length) {
		printHtmlDocument(pagesToHtml(pages, title || pdf.__printTitle || 'Print'));
		return;
	}
	printPdfFile(pdf);
}

// Off-screen but full size: the PDF viewer isn't created for a 0x0 or hidden
// frame, so print() would have nothing to render.
function createOffscreenFrame(width = '794px', height = '1123px') {
	const iframe = document.createElement('iframe');
	Object.assign(iframe.style, {
		position: 'fixed',
		top: '-10000px',
		left: '-10000px',
		width,
		height,
		border: 'none',
		opacity: '0',
		pointerEvents: 'none'
	});
	return iframe;
}

function printPdfFile(pdf) {
	const blobUrl = pdf.output('bloburl');
	const iframe = createOffscreenFrame();
	let printed = false;
	const cleanup = () => {
		iframe.remove();
		URL.revokeObjectURL(blobUrl);
	};
	iframe.onload = () => {
		if (printed) return;
		printed = true;
		iframe.contentWindow.focus();
		iframe.contentWindow.print();
		// Removing the frame while the dialog is open would cancel the print.
		setTimeout(cleanup, 60000);
	};
	iframe.src = blobUrl;
	document.body.appendChild(iframe);
}

/**
 * Prints a complete HTML document from an off-screen iframe. Waits until the
 * document has loaded, its images are decoded and two frames have been laid
 * out (so the @page size is applied) before opening the dialog — printing
 * earlier can capture an unsized page — and removes the frame only after the
 * dialog closes, since Safari's print() doesn't block.
 * @param {string} html
 */
export function printHtmlDocument(html) {
	const iframe = createOffscreenFrame();
	let removed = false;
	const cleanup = () => {
		if (removed) return;
		removed = true;
		iframe.remove();
	};

	iframe.onload = async () => {
		const win = iframe.contentWindow;
		const doc = iframe.contentDocument;
		if (!win || !doc) return cleanup();
		await Promise.all(Array.from(doc.images).map((img) => img.decode().catch(() => {})));
		await new Promise((resolve) => win.requestAnimationFrame(() => win.requestAnimationFrame(resolve)));
		win.addEventListener('afterprint', () => setTimeout(cleanup, 500), { once: true });
		setTimeout(cleanup, 120000); // in case afterprint never fires
		win.focus();
		win.print();
	};
	iframe.srcdoc = html;
	document.body.appendChild(iframe);
}

const escapeHtml = (s) =>
	String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Each recorded page becomes a box the size of the page, with its images (and
// white margin rects) at the same mm positions as in the PDF. Each box is 1mm
// shorter than the sheet and clips its content: an exact-size box can come
// out a fraction of a pixel taller than the printable area after rounding
// (297mm = 1122.52px), which spills onto a blank extra page.
function pagesToHtml(pages, title) {
	const { width, height } = pages[0];
	const mm = (n) => `${Number(n).toFixed(3)}mm`;
	const box = (op) => `left:${mm(op.x)};top:${mm(op.y)};width:${mm(op.w)};height:${mm(op.h)}`;
	const pagesHtml = pages
		.map((page) => {
			const ops = page.ops
				.map((op) =>
					op.kind === 'image'
						? `<img src="${op.src}" alt="" style="${box(op)}">`
						: `<div style="${box(op)};background:${op.color}"></div>`
				)
				.join('');
			return `<section style="width:${mm(page.width)};height:${mm(page.height - 1)}">${ops}</section>`;
		})
		.join('');

	return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
@page{size:${mm(width)} ${mm(height)};margin:0}
html,body{margin:0;background:#fff}
section{position:relative;overflow:hidden;break-after:page;page-break-after:always}
section:last-child{break-after:auto;page-break-after:auto}
section>*{position:absolute;display:block}
</style></head><body>${pagesHtml}</body></html>`;
}
