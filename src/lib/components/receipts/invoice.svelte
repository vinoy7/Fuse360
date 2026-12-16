<script>
	import { copyPageStyles, stylesheetsReady } from '$lib/utils/iframeStyles.js';
	import { onMount } from 'svelte';
	import html2canvas from 'html2canvas-pro';
	import jsPDF from 'jspdf';
	import {
		showToast,
		currentBusinessId,
		businessSettings,
		currentBusinessData
	} from '$lib/stores/globalStore';
	import { toLetterhead, letterheadLines } from '$lib/utils/businessLetterhead.js';
	import { PRINTER_TYPES } from '$lib/utils/constants/businessSettings.js';
	import { printWithHelper } from '$lib/services/printDispatch';
	import { createPrintablePdf, printJsPdf, printHtmlDocument } from '$lib/utils/printPdf';
	import { toInvoicePrintPayload } from '$lib/utils/printPayloads';

	import AmountSummary from '$lib/components/receipts/components/amountSummary.svelte';
	import { invoiceSummaryRows } from '$lib/utils/invoiceSummary.js';
	import DashedDivider from '$lib/components/receipts/components/dashedDivider.svelte';
	import Footer from '$lib/components/receipts/components/footer.svelte';
	import Header from '$lib/components/receipts/components/header.svelte';
	import HeadingName from '$lib/components/receipts/components/headingName.svelte';
	import ReceiptInfo from '$lib/components/receipts/components/receiptInfo.svelte';
	import Table from '$lib/components/receipts/components/table.svelte';

	const { orderDetails, onDownloadComplete = null, mode = 'download' } = $props();

	const ITEMS_PER_FIRST_PAGE = 28;
	const ITEMS_PER_PAGE = 30;

	// The business's own details (its `businesses` row), as on the Header.
	let letterhead = $derived(toLetterhead($currentBusinessData));

	let receiptRef = $state(null);

	let isProforma = $derived(orderDetails.orderType === 'Proforma');
	let isCrateCollection = $derived(orderDetails.orderType === 'Collection');
    let isReturn = $derived(orderDetails.orderType === 'Credit Note' || isCrateCollection);
    let creditNoteType = $derived(orderDetails.creditNoteType || orderDetails.type || orderDetails._raw?.creditNoteType || '');

	let docTitle = $derived(isProforma ? 'Proforma Invoice' : 'Invoice');

	let invoiceLeftRows = $derived(
		isProforma
			? [
				  { label: 'Vendor', value: orderDetails.vendor },
				  { label: 'Sales Point', value: orderDetails.salesPoint ?? orderDetails.area ?? '-' }
			  ]
			: isCrateCollection
			? [
				  { label: 'Vendor', value: orderDetails.vendor },
				  { label: 'Area', value: orderDetails.area ?? '-' },
				  { label: 'Credit Note Type', value: creditNoteType }
			  ]
			: isReturn
			? [
				  { label: 'Vendor', value: orderDetails.vendor },
				  { label: 'Area', value: orderDetails.area ?? '-' },
				  { label: 'Credit Note Type', value: creditNoteType || 'Return' },
				  { label: 'Reason for Return', value: orderDetails.reasonForReturn || '-' }
			  ]
			: [
				  { label: 'Vendor', value: orderDetails.vendor },
				  {
					  label: orderDetails.salesPoint != null ? 'Sales Point' : 'Area',
					  value: orderDetails.salesPoint ?? orderDetails.area ?? '-'
				  },
				  { label: 'Order Type', value: orderDetails.orderType }
			  ]
	);

	let invoiceRightRows = $derived(
		isProforma
			? [
				  { label: 'Proforma No.', value: orderDetails.id },
				  { label: 'Proforma Date', value: orderDetails.date }
			  ]
			: isCrateCollection
			? [
				  { label: 'Invoice No.', value: orderDetails.id },
				  { label: 'Invoice Date', value: orderDetails.date },
				  { label: 'Collection Date', value: orderDetails._raw?.collectionDate || orderDetails.date }
			  ]
			: isReturn
			? [
				  { label: 'Invoice No.', value: orderDetails.id },
				  { label: 'Invoice Date', value: orderDetails.date },
				  { label: 'Return Date', value: orderDetails.date }
			  ]
			: [
				  { label: 'Invoice No.', value: orderDetails.id },
				  { label: 'Invoice Date', value: orderDetails.date },
				  { label: 'Invoice Due Date', value: orderDetails.dueDate }
			  ]
	);

	let tableColumns = $derived(
		isCrateCollection
			? [
				  { key: 'emptyDeposit', label: 'Empty Crates – Deposit', align: 'center' },
				  { key: 'emptyReturn', label: 'Empty Crates – Return', align: 'center' },
				  { key: 'fullStandardReturn', label: 'Full Crates Standard – Return', align: 'center' },
				  { key: 'fullArrangedReturn', label: 'Full Crates Arranged – Return', align: 'center' }
			  ]
			: undefined
	);

	let tableRows = $derived(
		isCrateCollection
			? [{
				  emptyDeposit: orderDetails.items[0]?.emptyCratesDeposit ?? orderDetails.items[0]?.emptyCratesLoaned ?? '0',
				  emptyReturn: orderDetails.items[0]?.emptyCratesReturn ?? orderDetails.items[0]?.emptyCratesReturned ?? '0',
				  fullStandardReturn: orderDetails.items[0]?.fullCratesStandardReturn ?? orderDetails.items[0]?.fullCratesReturned ?? '0',
				  fullArrangedReturn: orderDetails.items[0]?.fullCratesArrangedReturn ?? '0'
			  }]
			: orderDetails.items.map((item) => ({
				  name: item.name,
				  package: item.pkg,
				  qty: item.qty,
				  price: item.qty > 0 ? (item.amount / item.qty).toFixed(2) : 0,
				  amount: item.amount
			  }))
	);

	let qtyHeaderLabel = $derived(isReturn && !isCrateCollection ? 'Qty. Returned' : 'Qty.');

	// Packaging (crates/bottles) is shown in its own section on the invoice, with
	// a Deposit/Return suffix — the item vs packaging split from the rest of the app.
	function invoiceName(item) {
		if (item?.itemType !== 'packaging') return item?.name;
		return `${item.name} – ${item.packagingMode === 'return' ? 'Return' : 'Deposit'}`;
	}
	const toInvoiceRow = (item) => ({
		name: invoiceName(item),
		qty: item.qty,
		price: item.qty > 0 ? (item.amount / item.qty).toFixed(2) : 0,
		amount: item.amount
	});
	const sectionTotals = (list) => ({
		qty: list.reduce((s, i) => s + (Number(i.qty) || 0), 0).toString(),
		amount: list.reduce((s, i) => s + (Number(i.amount) || 0), 0)
	});

	let regularItems = $derived(
		isCrateCollection ? [] : (orderDetails.items || []).filter((i) => i.itemType !== 'packaging')
	);
	let packagingItems = $derived(
		isCrateCollection ? [] : (orderDetails.items || []).filter((i) => i.itemType === 'packaging')
	);
	let regularRows = $derived(regularItems.map(toInvoiceRow));
	let packagingRows = $derived(packagingItems.map(toInvoiceRow));
	let regularTotals = $derived(sectionTotals(regularItems));
	let packagingTotals = $derived(sectionTotals(packagingItems));

	// Qty first, right-aligned; no Package column.
	const invoiceItemColumns = [
		{ key: 'qty', label: 'Qty.', align: 'right' },
		{ key: 'name', label: 'Name', align: 'left' },
		{ key: 'price', label: 'Price (SR)', align: 'right' },
		{ key: 'amount', label: 'Amount (SR)', align: 'right' }
	];
	const invoicePackagingColumns = [
		{ key: 'qty', label: 'Qty.', align: 'right' },
		{ key: 'name', label: 'Returnable Name', align: 'left' },
		{ key: 'price', label: 'Price (SR)', align: 'right' },
		{ key: 'amount', label: 'Amount (SR)', align: 'right' }
	];

	let tableGridCols = $derived(
		// Return invoices widen Qty so "Qty. Returned" fits on one line; Name gives up the space.
		isCrateCollection
			? '1fr 1fr 1fr 1fr'
			: isReturn
				? '140fr 400fr 150fr 170fr'
				: '90fr 450fr 150fr 170fr'
	);

	let pageChunks = $derived.by(() => {
		// Packaging always rides on the last page, so only the item list drives paging.
		const source = isCrateCollection ? tableRows : regularRows;
		if (!source || source.length <= ITEMS_PER_FIRST_PAGE) {
			return [source];
		}
		const chunks = [];
		let remaining = [...source];
		chunks.push(remaining.splice(0, ITEMS_PER_FIRST_PAGE));
		while (remaining.length > 0) {
			chunks.push(remaining.splice(0, ITEMS_PER_PAGE));
		}
		return chunks;
	});

	let totalTotals = $derived({
		qty: !isCrateCollection
			? orderDetails.items.reduce((sum, i) => sum + i.qty, 0).toString()
			: undefined,
		amount: orderDetails.financials.total
	});

	onMount(async () => {
		await downloadReceiptPDF();
	});

	function escHtml(str) {
		if (str == null) return '-';
		return String(str)
			.replace(/&/g, '&amp;')
			.replace(/</g, '&lt;')
			.replace(/>/g, '&gt;')
			.replace(/"/g, '&quot;');
	}

	const PRINT_LINE_WIDTH = 80;

	function padRight(str, width) {
		str = String(str ?? '');
		if (str.length > width) return width > 1 ? str.slice(0, width - 1) + '…' : str.slice(0, width);
		return str + ' '.repeat(width - str.length);
	}

	function padLeft(str, width) {
		str = String(str ?? '');
		if (str.length > width) return width > 1 ? str.slice(0, width - 1) + '…' : str.slice(0, width);
		return ' '.repeat(width - str.length) + str;
	}

	function padCenter(str, width) {
		str = String(str ?? '');
		if (str.length >= width) return str.slice(0, width);
		const left = Math.floor((width - str.length) / 2);
		return ' '.repeat(left) + str + ' '.repeat(width - str.length - left);
	}

	function divider(char = '-', width = PRINT_LINE_WIDTH) {
		return char.repeat(width);
	}

	// 28cm measured page height @ 96dpi, minus the .page's own 20px top/bottom
	// padding, divided by the <pre> line height.
	const PRINT_FONT_SIZE = 15;
	const PRINT_LINE_HEIGHT = 1.5;
	const PRINT_PAGE_HEIGHT_PX = 1058;
	const PRINT_LINES_PER_PAGE = Math.floor((PRINT_PAGE_HEIGHT_PX - 40) / (PRINT_FONT_SIZE * PRINT_LINE_HEIGHT));

	function wrapText(str, width) {
		const words = String(str ?? '').split(/\s+/).filter(Boolean);
		const lines = [];
		let line = '';
		for (const word of words) {
			const next = line ? `${line} ${word}` : word;
			if (next.length > width) {
				if (line) lines.push(line);
				line = word;
			} else {
				line = next;
			}
		}
		if (line) lines.push(line);
		return lines;
	}

	function buildInvoicePrintHTML() {
		const W = PRINT_LINE_WIDTH;
		const fmt = (n) => {
			if (n == null || n === '' || n === '-') return String(n ?? '-');
			const num = parseFloat(n);
			if (isNaN(num)) return String(n);
			return num.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
		};
		// Sign-prefixed variant for amount-summary addend rows (VAT,
		// Non-Taxable) — they add onto (or, if negative, subtract from) the
		// Taxable Amount base to reach the total, matching amountSummary.svelte.
		const fmtSigned = (n) => {
			const num = parseFloat(n) || 0;
			return (num < 0 ? '- ' : '+ ') + fmt(Math.abs(num));
		};

		const title = isProforma
			? 'Proforma Invoice'
			: isCrateCollection
				? 'Crate Collection'
				: 'Invoice';
		const qtyLabel = isReturn && !isCrateCollection ? 'Qty. Returned' : 'Qty.';

		// Column widths (chars) + the gaps below sum to PRINT_LINE_WIDTH —
		// without an explicit gap, a column exactly as wide as its header (e.g.
		// "Qty. Returned" = 13 chars) leaves zero space before the next column
		// and the two run together. The Qty column is sized to its own label
		// (+2) and right-aligned, with a wider gap before Name so its
		// digits never crowd the name; Name absorbs the freed width.
		const GAP_DEFAULT = 3;
		const GAP_QTY_NAME = 2;
		const qtyColW = qtyLabel.length + 2;
		const totalGap = isCrateCollection ? GAP_DEFAULT * 3 : GAP_QTY_NAME + GAP_DEFAULT * 2;
		const colWidths = isCrateCollection
			? [16, 16, 19, 19]
			: [qtyColW, W - qtyColW - 12 - 12 - totalGap, 12, 12];
		const rightAlign = isCrateCollection ? [false, false, false, false] : [true, false, true, true];
		const colGaps = isCrateCollection
			? [GAP_DEFAULT, GAP_DEFAULT, GAP_DEFAULT]
			: [GAP_QTY_NAME, GAP_DEFAULT, GAP_DEFAULT];
		// Kept short so each heading fits one line on the fixed-width receipt;
		// the on-screen invoice / detail card carry the full labels.
		const headers = isCrateCollection
			? ['Empty Deposit', 'Empty Return', 'Full Std Return', 'Full Arr Return']
			: [qtyLabel, 'Name', 'Price (SR)', 'Amount (SR)'];

		const buildRow = (cells) => {
			let line = '';
			cells.forEach((c, i) => {
				if (i > 0) line += ' '.repeat(colGaps[i - 1]);
				line += rightAlign[i] ? padLeft(c, colWidths[i]) : padRight(c, colWidths[i]);
			});
			return line;
		};

		const headerLine = buildRow(headers);

		const safeRow = (cells) => escHtml(buildRow(cells));
		const boldRow = (cells) => `<b>${escHtml(buildRow(cells))}</b>`;

		let dataLines;
		if (isCrateCollection) {
			dataLines = [
				safeRow([
					tableRows[0]?.emptyDeposit ?? '0',
					tableRows[0]?.emptyReturn ?? '0',
					tableRows[0]?.fullStandardReturn ?? '0',
					tableRows[0]?.fullArrangedReturn ?? '0'
				])
			];
		} else {
			dataLines = [];
			if (regularRows.length > 0) {
				dataLines.push(
					...regularRows.map((row) => safeRow([row.qty, row.name, fmt(row.price), fmt(row.amount)])),
					divider('-'),
					boldRow([String(regularTotals.qty), '', '', fmt(regularTotals.amount)]),
					divider('-')
				);
			}
			if (packagingRows.length > 0) {
				if (dataLines.length > 0) dataLines.push('');
				dataLines.push(
					divider('-'),
					boldRow([qtyLabel, 'Returnable Name', 'Price (SR)', 'Amount (SR)']),
					divider('-'),
					...packagingRows.map((row) =>
						safeRow([row.qty, row.name, fmt(row.price), fmt(row.amount)])
					),
					divider('-'),
					boldRow([String(packagingTotals.qty), '', '', fmt(packagingTotals.amount)]),
					divider('-')
				);
			}
		}

		// Per-section subtotals replace the single grand-total row; the amount
		// summary block still follows.
		const totalLine = '';

		// Two-column delivery info block (label : value on each side). The right
		// column hugs the right margin — its width is the longest right-hand line,
		// not a fixed half-page — so there's no dead space trailing the values.
		const infoRowCount = Math.max(invoiceLeftRows.length, invoiceRightRows.length);
		const rightInfoStrs = invoiceRightRows.map((row) => `${row.label}: ${row.value ?? '-'}`);
		const rightInfoWidth = Math.max(0, ...rightInfoStrs.map((s) => s.length));
		const infoLines = [];
		for (let i = 0; i < infoRowCount; i++) {
			const l = invoiceLeftRows[i] ? `${invoiceLeftRows[i].label}: ${invoiceLeftRows[i].value ?? '-'}` : '';
			const r = rightInfoStrs[i] ?? '';
			infoLines.push(padRight(l, W - rightInfoWidth) + r);
		}

		// Right-aligned amount summary block (matches amountSummary.svelte content).
		const summaryLines = !isCrateCollection
			? (() => {
					const f = orderDetails.financials;
					const totalLabel = isReturn ? 'Total Amount Reimbursed' : 'Total Amount';
					const summaryBoxWidth = Math.round(W * 0.625); // ~300px box out of a ~480px page, ported as a ratio
					const labelWidth = summaryBoxWidth - 20;
					const indent = ' '.repeat(W - summaryBoxWidth);
					const lines = [];
					for (const row of invoiceSummaryRows(f)) {
						const value = row.signed ? fmtSigned(row.value) : fmt(row.value);
						lines.push(indent + padRight(row.label, labelWidth) + padLeft(value, 20));
						if (row.dividerAfter) lines.push(indent + divider('-', summaryBoxWidth));
					}
					lines.push(indent + divider('-', summaryBoxWidth));
					lines.push(indent + padRight(totalLabel, labelWidth) + padLeft(fmt(f.total), 20));
					lines.push(indent + divider('-', summaryBoxWidth));
					return lines;
			  })()
			: [];

		const footerText =
			'This receipt is issued by Fusepay Pty. Ltd., a licensed Payment Service Provider under the Central Bank of Seychelles. It serves as confirmation of the payment recorded and does not constitute proof of settlement between the parties involved. This receipt does not include any fees charged by Fusepay. For a full breakdown of charges and transaction history, please refer to the Fusepay mobile app or web app.';
		const footerLines = isProforma
			? [
					'Bank Transfer Instructions',
					`Beneficiary: ${letterhead.bank.beneficiary}`,
					`Bank: ${letterhead.bank.bank}`,
					`SCR A/c Number: ${letterhead.bank.account}`
			  ]
			: wrapText(footerText, W);

		const sigLine = isProforma
			? ''
			: padRight('Business Signature: ' + '_'.repeat(20), Math.floor(W / 2)) +
				"Customer's Signature: " +
				'_'.repeat(20);

		const bold = (s) => `<b>${escHtml(s)}</b>`;
		// Underline only the title word itself, not the padding around it —
		// centering is done with plain spaces outside the <u> tag.
		const centeredUnderlinedTitle = (s) => {
			const padTotal = Math.max(0, W - s.length);
			const left = Math.floor(padTotal / 2);
			const right = padTotal - left;
			return ' '.repeat(left) + `<b><u>${escHtml(s)}</u></b>` + ' '.repeat(right);
		};

		// Page 1 starts with the company header, title and delivery info;
		// every subsequent page just repeats the item table header. The
		// generic "Name" header is skipped when there are no regular
		// items — a packaging-only invoice goes straight to the packaging
		// section, which carries its own "Returnable Name" header.
		const tableHeaderLines = [divider('-'), bold(headerLine), divider('-')];
		const showRegularHeader = isCrateCollection || regularRows.length > 0 || packagingRows.length === 0;
		const firstPagePrefix = [
			...letterheadLines(letterhead).map((line) =>
				line.bold ? bold(padCenter(line.text, W)) : escHtml(padCenter(line.text, W))
			),
			divider('='),
			'',
			centeredUnderlinedTitle(title.toUpperCase().split('').join(' ')),
			'',
			...infoLines.map(escHtml),
			...(showRegularHeader ? tableHeaderLines : [])
		];

		// Greedily chunk item rows across pages, repeating tableHeaderLines
		// at the top of every page after the first.
		/** @type {{ prefix: string[]; rows: string[] }[]} */
		const itemPages = [];
		let current = [];
		let isFirst = true;
		let usedLines = firstPagePrefix.length;
		for (const rowHtml of dataLines) {
			if (usedLines >= PRINT_LINES_PER_PAGE) {
				itemPages.push({ prefix: isFirst ? firstPagePrefix : tableHeaderLines, rows: current });
				current = [];
				isFirst = false;
				usedLines = tableHeaderLines.length;
			}
			current.push(rowHtml);
			usedLines += 1;
		}
		itemPages.push({ prefix: isFirst ? firstPagePrefix : tableHeaderLines, rows: current });

		// Total + amount-summary attach immediately after the last item row —
		// no gap — spilling to a fresh page only if they don't fit.
		const totalSummaryBlock = [];
		if (totalLine) totalSummaryBlock.push(divider('-'), bold(totalLine), divider('-'));
		summaryLines.forEach((l) => totalSummaryBlock.push(escHtml(l)));

		let lastPage = itemPages[itemPages.length - 1];
		let lastPageUsed = lastPage.prefix.length + lastPage.rows.length;
		let remaining = PRINT_LINES_PER_PAGE - lastPageUsed;

		if (totalSummaryBlock.length <= remaining) {
			lastPage.rows.push(...totalSummaryBlock);
		} else {
			lastPage = { prefix: [], rows: [...totalSummaryBlock] };
			itemPages.push(lastPage);
		}

		// Footer + signature, docked to the bottom of whichever page they land
		// on (blank-line padding, not CSS positioning).
		// A proforma has no signature line, so it doesn't reserve the two
		// spacer lines + signature row either — those three phantom lines were
		// enough to push its bank details onto a second, otherwise empty sheet
		// when the Preview/Download PDF fit on one page.
		const footerBlock = ['', '', ...footerLines.map(escHtml), ...(sigLine ? ['', '', escHtml(sigLine)] : [])];
		lastPage = itemPages[itemPages.length - 1];
		lastPageUsed = lastPage.prefix.length + lastPage.rows.length;
		remaining = PRINT_LINES_PER_PAGE - lastPageUsed;

		if (footerBlock.length <= remaining) {
			const filler = Array(remaining - footerBlock.length).fill('');
			lastPage.rows.push(...filler, ...footerBlock);
		} else {
			const filler = Array(Math.max(0, PRINT_LINES_PER_PAGE - footerBlock.length)).fill('');
			itemPages.push({ prefix: [], rows: [...filler, ...footerBlock] });
		}

		const pagesHtml = itemPages
			.map((p) => `<div class="page"><pre>${[...p.prefix, ...p.rows].join('\n')}</pre></div>`)
			.join('');

		return `<!DOCTYPE html><html><head><meta charset="utf-8">
<style>
*{margin:0;padding:0;box-sizing:border-box}
html,body{min-height:100%}
.page{width:100%;height:${PRINT_PAGE_HEIGHT_PX}px;padding:20px 20px;overflow:hidden;page-break-after:always;break-after:page}
.page:last-child{page-break-after:auto;break-after:auto}
pre{font-family:'Courier New',Courier,monospace;font-size:${PRINT_FONT_SIZE}px;line-height:${PRINT_LINE_HEIGHT};color:#000;white-space:pre;width:${W}ch;margin:0 auto}
u{text-underline-offset:3px;text-decoration-thickness:1px}
@page{size:215mm 280mm;margin:0}
</style></head><body>${pagesHtml}</body></html>`;
	}

	async function downloadReceiptPDF() {
		try {
			if (mode === 'print') {
				// Till with the print helper installed: it prints the ESC/P version
				// of this same data. Otherwise (no helper, or any failure before it
				// claims the job) fall through to the browser print below.
				const printedByHelper = await printWithHelper({
					documentType: 'invoice',
					businessId: $currentBusinessId,
					orderId: orderDetails.id,
					buildPayload: () => toInvoicePrintPayload(orderDetails)
				});
				if (printedByHelper) {
					onDownloadComplete?.();
					return true;
				}

				// Inkjet: print exactly what Preview / Download show. The monospace
				// text layout is only for a dot-matrix till without the helper — it's
				// sized to the 28cm continuous form, not A4.
				if ($businessSettings.printer_type !== PRINTER_TYPES.DOT_MATRIX) {
					await printRenderedPages();
					onDownloadComplete?.();
					return true;
				}

				// Waits for layout before printing and keeps the frame until the
				// dialog closes (a fixed 1s removal could cut off Safari's dialog).
				printHtmlDocument(buildInvoicePrintHTML());
				onDownloadComplete?.();
				return true;
			}

			if (!receiptRef) throw new Error('Receipt element not found');
			if (mode === 'download') showToast(`Downloading ${docTitle}...`, 'info', true);

			const pages = await renderInvoicePages();
			const pdf = new jsPDF({
				orientation: 'portrait',
				unit: 'mm',
				format: [pages[0].width, pages[0].height]
			});
			pages.forEach((page, i) => {
				if (i > 0) pdf.addPage([page.width, page.height], 'portrait');
				pdf.addImage(page.imgData, 'JPEG', 0, 0, page.width, page.height);
			});

			const filename = `${isProforma ? 'Proforma' : 'Invoice'}-${orderDetails.id}.pdf`;
		    if (mode === 'preview') {
                const pdfData = pdf.output('arraybuffer');
                const blob = new Blob([pdfData], { type: 'application/pdf' });
                const url = URL.createObjectURL(blob);
                const previewWindow = window.open(url, '_blank');

                if (!previewWindow) {
                    showToast('Popup blocked! Please allow popups to preview the document.', 'error');
                }
                setTimeout(() => {
                    URL.revokeObjectURL(url);
                    if (onDownloadComplete) onDownloadComplete(); 
                }, 10000);}
			else {
				pdf.save(filename);
				showToast(`${docTitle} Downloaded`, 'success', true);
			}

			onDownloadComplete?.();
			return true;
		} catch (error) {
			console.error('PDF generation error:', error);
			// Without this the caller's mode stays 'print' and its header button
			// spinner never stops (poInvoice.svelte already does the same).
			onDownloadComplete?.();
			return false;
		}
	}

	// The invoice as page images (mm sizes): A4 pages when it's paginated,
	// otherwise one page as tall as the content. Shared by Preview, Download
	// and Print so all three come out identical.
	async function renderInvoicePages() {
		if (!receiptRef) throw new Error('Receipt element not found');
		const pageEls = receiptRef.querySelectorAll('[data-invoice-page]');

		if (pageEls.length > 0) {
			const pages = [];
			for (const pageEl of pageEls) {
				const canvas = await renderToCanvas(pageEl);
				pages.push({ imgData: canvas.toDataURL('image/jpeg', 0.9), width: 210, height: 297 });
			}
			return pages;
		}

		const canvas = await renderToCanvas(receiptRef);
		const width = 210;
		return [
			{
				imgData: canvas.toDataURL('image/jpeg', 0.9),
				width,
				height: (canvas.height * width) / canvas.width
			}
		];
	}

	// Prints the rendered pages as an A4 PDF. Printing the images through
	// HTML/CSS with a custom @page sized to the image overflowed onto a blank
	// second page: a one-page invoice is min-h-screen in a 1400px capture
	// (~306mm, taller than A4), and even exact-A4 images spill a fraction of
	// a pixel from rounding. Each page is scaled to fit one A4 sheet instead
	// (a one-page invoice shrinks ~3%), and printJsPdf waits for the PDF to
	// load before opening the dialog (see printPdf.js for Safari/Firefox).
	async function printRenderedPages() {
		const pages = await renderInvoicePages();
		const A4_W = 210;
		const A4_H = 297;
		const pdf = createPrintablePdf({ orientation: 'portrait', unit: 'mm', format: [A4_W, A4_H] });
		pdf.setProperties({ title: `${docTitle}-${orderDetails.id}` });
		pages.forEach((page, i) => {
			if (i > 0) pdf.addPage([A4_W, A4_H], 'portrait');
			const fit = Math.min(A4_W / page.width, A4_H / page.height, 1);
			const w = page.width * fit;
			const h = page.height * fit;
			pdf.addImage(page.imgData, 'JPEG', (A4_W - w) / 2, 0, w, h);
		});
		printJsPdf(pdf);
	}

	async function renderToCanvas(element) {
		return new Promise(async (resolve, reject) => {
			const iframe = document.createElement('iframe');
			iframe.style.position = 'fixed';
			iframe.style.left = '-9999px';
			iframe.style.top = '0';
			iframe.style.width = '960px';
			iframe.style.height = '1400px';
			iframe.style.border = 'none';
			iframe.style.zoom = '1';
			document.body.appendChild(iframe);

			const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;

			copyPageStyles(iframeDoc);

			const clone = element.cloneNode(true);
			clone.style.width = '960px';
			clone.style.transform = 'none';
			clone.style.zoom = '1';
			iframeDoc.body.style.margin = '0';
			iframeDoc.body.style.zoom = '1';
			iframeDoc.body.appendChild(clone);

			await stylesheetsReady(iframeDoc);

			try {
				const canvas = await html2canvas(clone, {
					scale: 2,
					useCORS: true,
					logging: false,
					backgroundColor: '#FFFFFF',
					width: 960,
					windowWidth: 960,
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
</script>

<div
	bind:this={receiptRef}
	style="position: absolute; left: -9999px; top: 0;"
>
	{#if pageChunks.length === 1}
		<div class="mx-auto flex h-full min-h-screen w-full flex-col p-10">
			<Header />

			<div class="flex flex-col items-center justify-center">
				<DashedDivider />
				<HeadingName title={docTitle} />
			</div>

			<ReceiptInfo
				leftRows={invoiceLeftRows}
				rightRows={invoiceRightRows}
			/>
			{#if isCrateCollection}
				<Table
					qtyHeader={qtyHeaderLabel}
					columns={tableColumns}
					gridCols={tableGridCols}
					rows={tableRows}
					totalLabelColumn="fullArrangedReturn"
					totals={totalTotals}
					showTotals={false}
				/>
			{:else}
				{#if regularRows.length > 0}
					<Table
						qtyHeader={qtyHeaderLabel}
						columns={invoiceItemColumns}
						gridCols={tableGridCols}
						rows={regularRows}
						totalLabelColumn=""
						totals={regularTotals}
						showTotals={true}
					/>
				{/if}
				{#if packagingRows.length > 0}
					<div class="mt-6">
						<Table
							qtyHeader={qtyHeaderLabel}
							columns={invoicePackagingColumns}
							gridCols={tableGridCols}
							rows={packagingRows}
							totalLabelColumn=""
							totals={packagingTotals}
							showTotals={true}
						/>
					</div>
				{/if}
			{/if}

			{#if !isCrateCollection}
				<div class="mt-6 flex w-full justify-end">
					<div class="w-[300px]">
						<AmountSummary
							rows={invoiceSummaryRows(orderDetails.financials)}
							totalLabel={isReturn ? 'Total Amount Reimbursed' : 'Total Amount'}
							totalValue={orderDetails.financials.total}
						/>
					</div>
				</div>
			{/if}

			<div class="mt-auto pt-10">
				<Footer bankTransfer={isProforma ? letterhead.bank : null} />
			</div>
		</div>
	{:else}
		{#each pageChunks as chunk, pageIndex}
			{@const isFirstPage = pageIndex === 0}
			{@const isLastPage = pageIndex === pageChunks.length - 1}
			<div
				data-invoice-page
				class="flex flex-col p-10"
				style="width: 960px; height: 1357px; overflow: hidden; box-sizing: border-box;"
			>
				{#if isFirstPage}
					<Header />
					<div class="flex flex-col items-center justify-center">
						<DashedDivider />
						<HeadingName title={docTitle} />
					</div>
					<ReceiptInfo
						leftRows={invoiceLeftRows}
						rightRows={invoiceRightRows}
					/>
				{/if}

				<Table
					qtyHeader={qtyHeaderLabel}
					columns={invoiceItemColumns}
					gridCols={tableGridCols}
					rows={chunk}
					totalLabelColumn=""
					totals={isLastPage ? regularTotals : {}}
					showTotals={isLastPage}
				/>

				{#if isLastPage}
					{#if packagingRows.length > 0}
						<div class="mt-6">
							<Table
								qtyHeader={qtyHeaderLabel}
								columns={invoicePackagingColumns}
								gridCols={tableGridCols}
								rows={packagingRows}
								totalLabelColumn=""
								totals={packagingTotals}
								showTotals={true}
							/>
						</div>
					{/if}
					{#if !isCrateCollection}
						<div class="mt-6 flex w-full justify-end">
							<div class="w-[300px]">
								<AmountSummary
									rows={invoiceSummaryRows(orderDetails.financials)}
									totalLabel={isReturn ? 'Total Amount Reimbursed' : 'Total Amount'}
									totalValue={orderDetails.financials.total}
								/>
							</div>
						</div>
					{/if}
					<div class="mt-auto pt-10">
						<Footer bankTransfer={isProforma ? letterhead.bank : null} />
					</div>
				{/if}
			</div>
		{/each}
	{/if}
</div>
