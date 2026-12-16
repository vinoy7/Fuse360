// Builds the request body for a helper print job from the exact objects the
// on-screen receipts already receive, so what prints is what the screen shows.
// Only the fields the server-side renderers (src/lib/server/printRenderer/)
// actually read are sent: callers hand these components whole DB rows in
// `_raw`, upload arrays in PO details, etc., none of which belongs on the wire.
import { CRATE_REPORT_COLUMNS, signedCrateAmount } from '$lib/services/pdfService';

const pick = (source, keys) => {
	const out = {};
	for (const key of keys) {
		if (source?.[key] !== undefined) out[key] = source[key];
	}
	return out;
};

const INVOICE_KEYS = [
	'id',
	'vendor',
	'area',
	'salesPoint',
	'orderType',
	'date',
	'dueDate',
	'creditNoteType',
	'type',
	'reasonForReturn'
];

const INVOICE_ITEM_KEYS = [
	'name',
	'qty',
	'amount',
	'itemType',
	'packagingMode',
	'emptyCratesDeposit',
	'emptyCratesLoaned',
	'emptyCratesReturn',
	'emptyCratesReturned',
	'fullCratesStandardReturn',
	'fullCratesReturned',
	'fullCratesArrangedReturn'
];

export function toInvoicePrintPayload(orderDetails) {
	return {
		orderDetails: {
			...pick(orderDetails, INVOICE_KEYS),
			items: (orderDetails.items ?? []).map((item) => pick(item, INVOICE_ITEM_KEYS)),
			financials: pick(orderDetails.financials, [
				'taxable',
				'nonTaxable',
				'vat',
				'total',
				// Subtotal / Discount rows (see invoiceSummaryRows)
				'subtotalAmount',
				'discountType',
				'discountValue',
				'discountAmount'
			]),
			_raw: pick(orderDetails._raw, ['creditNoteType', 'collectionDate'])
		}
	};
}

// Every selected invoice in one job, each laid out like a single invoice print.
export function toBulkInvoicePrintPayload(invoices) {
	return { invoices: invoices.map((invoice) => toInvoicePrintPayload(invoice).orderDetails) };
}

// "Jan 12, 2026 at 12:34 PM" — what the report PDFs' footers print, in the
// till's timezone (the server's is UTC).
function reportGeneratedAt() {
	const now = new Date();
	const date = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
	const time = now.toLocaleTimeString('en-US', {
		hour: 'numeric',
		minute: '2-digit',
		hour12: true
	});
	return `${date} at ${time}`;
}

// Amounts go out already signed (returns negative), the way
// crateCollectionInvoicePdf.svelte shows them; the server only lays them out.
export function toCrateCollectionPrintPayload(orderDetails) {
	const perColumn = (fn) => Object.fromEntries(CRATE_REPORT_COLUMNS.map((c) => [c.key, fn(c.key)]));

	return {
		crateCollection: {
			...pick(orderDetails, ['id', 'collectionName', 'collectionArea', 'collectionDate']),
			invoiceDate: orderDetails.collectionInvoiceDate,
			vendors: (orderDetails.vendorRows ?? []).map((vendor) => ({
				name: vendor.vendorName,
				qty: perColumn((key) => Number(vendor[key]) || 0),
				amount: perColumn((key) => signedCrateAmount(key, vendor.amounts?.[key] ?? 0))
			}))
		},
		generatedAt: reportGeneratedAt()
	};
}

function formatDateDDMMYYYY(date) {
	if (!date) return '';
	const d = new Date(date);
	return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

const pickWeeklyRows = (rows) =>
	(rows ?? []).map((row) => pick(row, ['name', 'quantities', 'amounts']));

/**
 * Vendor / Debtor Report, every selected vendor in one job. Each report is
 * either the weekly grid ({ kind: 'weekly', ...vendorWeeklyReportPdf props })
 * or the daily / custom ledger ({ kind: 'ledger', start, end, vendorName,
 * vendorArea, openingBalance, closingBalance, totals, rows }).
 */
export function toVendorReportPrintPayload(reports) {
	return {
		vendorReports: reports.map((report) =>
			report.kind === 'weekly'
				? {
						kind: 'weekly',
						...pick(report, [
							'vendorName',
							'vendorArea',
							'reportPeriodText',
							'openingBalance',
							'totalInvoiceAmount',
							'crateCollectionAmount',
							'paymentsAmount',
							'netPayable'
						]),
						columns: (report.columns ?? []).map((col) => ({ label: col.label })),
						items: pickWeeklyRows(report.items),
						returnables: pickWeeklyRows(report.returnables),
						crateColumns: (report.crateColumns ?? []).map((col) => ({ label: col.label })),
						crateRows: pickWeeklyRows(report.crateRows)
					}
				: {
						kind: 'ledger',
						// Same title reportPdfs.svelte prints for the Vendor Report.
						title: `Vendor Report from ${formatDateDDMMYYYY(report.start)} to ${formatDateDDMMYYYY(report.end)}`,
						...pick(report, [
							'vendorName',
							'vendorArea',
							'openingBalance',
							'closingBalance',
							'totals'
						]),
						rows: (report.rows ?? []).map((row) =>
							pick(row, ['date', 'type', 'refNo', 'debit', 'credit', 'balance'])
						)
					}
		),
		generatedAt: reportGeneratedAt()
	};
}

// PO print rows: returnables carry a Deposit/Return suffix, like the invoice
// print (invoiceRenderer.js). Plain hyphen so the text print stays ASCII.
export function withReturnableLabels(items = []) {
	return items.map((item) => {
		if (item.itemType !== 'packaging' || !item.packagingMode) return item;
		const mode = item.packagingMode === 'return' ? 'Return' : 'Deposit';
		return { ...item, name: `${item.name ?? item.itemName} - ${mode}` };
	});
}

export function toPoPrintPayload(poDetails, items = []) {
	return {
		poDetails: pick(poDetails, [
			'purchaseId',
			'purchaseDate',
			'vehicle',
			'pickupVehicle',
			'totals'
		]),
		items: items.map((item) => pick(item, ['name', 'package', 'quantity', 'amount'])),
		// The server clock is UTC; the till's isn't. Same text poInvoice.svelte prints.
		generatedAt: new Date().toLocaleString('en-US')
	};
}

// Every selected purchase order in one job, each laid out like a single PO print.
export function toBulkPoPrintPayload(pos) {
	return {
		purchaseOrders: pos.map((po) => {
			const { poDetails, items } = toPoPrintPayload(po, withReturnableLabels(po.items ?? []));
			return { poDetails, items };
		}),
		generatedAt: new Date().toLocaleString('en-US')
	};
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// "Sep 28, 2026  01:45PM", the same shape as the receipt's Date and Time row.
function formatGeneratedAt(date) {
	let hours = date.getHours();
	const minutes = date.getMinutes().toString().padStart(2, '0');
	const ampm = hours >= 12 ? 'PM' : 'AM';
	hours = hours % 12 || 12;
	return `${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}  ${hours
		.toString()
		.padStart(2, '0')}:${minutes}${ampm}`;
}

export function toPaymentReceiptPayload(paymentDetails) {
	const chequeDate = paymentDetails.chequeDate ? new Date(paymentDetails.chequeDate) : null;

	return {
		paymentDetails: pick(paymentDetails, [
			'vendor',
			'paymentNumber',
			'invoiceNumbers',
			'dateTime',
			'date',
			'amount',
			'paymentCollector',
			'paymentMethod',
			'chequeBank',
			'referenceNumber',
			'closingBalance'
		]),
		// Both depend on the user's timezone, which the server doesn't know.
		chequeDateText:
			chequeDate && !isNaN(chequeDate.getTime())
				? chequeDate.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
				: '-',
		generatedAt: formatGeneratedAt(new Date())
	};
}
