import { getVendorsForPayments } from '$lib/services/paymentService';

export const PAYMENT_TYPE_OPTIONS = [
	{ label: 'Cash', value: 'Cash' },
	{ label: 'Cheque', value: 'Cheque' },
	{ label: 'Bank Transfer', value: 'Bank Transfer' },
	{ label: 'Credit Adjustment', value: 'Credit Adjustment' }
];

// Cash Sales orders are recorded with Cash, Cheque or Bank Transfer (see
// recordPaymentStep.svelte, the form behind both Cash Sales order creation and
// settling a skipped sale) — Credit Adjustment only exists on Delivery payments.
export const CASH_SALES_PAYMENT_TYPE_OPTIONS = PAYMENT_TYPE_OPTIONS.filter(
	(o) => o.value === 'Cash' || o.value === 'Cheque' || o.value === 'Bank Transfer'
);

// 'Unpaid' marks a cash sale created with its payment skipped — the order
// exists and stock has moved, but no money has been collected yet.
export const CASH_SALES_STATUS_OPTIONS = [
	{ label: 'Received', value: 'Received' },
	{ label: 'Unpaid', value: 'Unpaid' }
];

// Cash Sales walk-in orders are created with vendorId "unknown", but the
// create-with-payment API route rewrites that to this fixed UUID before the
// row is persisted (see UNKNOWN_VENDOR_UUID in
// src/routes/api/order/create-with-payment/+server.js) — payments.vendor_id
// never actually stores the literal string. Not a real internal_vendors row,
// so it never comes back from getVendorsForPayments — prepend it manually
// for Cash Sales.
const UNKNOWN_VENDOR_UUID = '00000000-0000-0000-0000-000000000000';
const UNKNOWN_VENDOR_OPTION = {
	label: 'Cash Sale Vendor',
	value: { id: UNKNOWN_VENDOR_UUID, name: 'Cash Sale Vendor' }
};

export async function buildPaymentFilterSections(businessId, activeTab = 'Delivery') {
	const vendors = await getVendorsForPayments(businessId);
	const vendorOptions = vendors.map((v) => ({ label: v.label, value: { id: v.value, name: v.label } }));
	const isCashSales = activeTab === 'Cash Sales';

	return [
		{
			key: 'vendor',
			label: 'Vendor',
			type: 'checkbox-list',
			options: isCashSales ? [UNKNOWN_VENDOR_OPTION, ...vendorOptions] : vendorOptions,
			collapsedCount: 5
		},
		{
			key: 'paymentMode',
			label: 'Payment Type',
			type: 'checkbox-list',
			options: isCashSales ? CASH_SALES_PAYMENT_TYPE_OPTIONS : PAYMENT_TYPE_OPTIONS,
			collapsedCount: 5
		},
		// Cash sales can be created with payment skipped, so the tab now spans
		// collected and uncollected sales and needs a way to isolate each.
		...(isCashSales
			? [
					{
						key: 'paymentStatus',
						label: 'Status',
						type: 'checkbox-list',
						options: CASH_SALES_STATUS_OPTIONS,
						collapsedCount: 5
					}
				]
			: []),
		{
			key: 'paymentDate',
			label: 'Payment Date',
			type: 'date-range'
		}
	];
}

export function applyPaymentFilters(payments, filters) {
	return payments.filter((payment) => {
		if (filters.vendor?.length) {
			const vendorIds = filters.vendor.map((v) => v.id);
			if (!vendorIds.includes(payment._raw?.vendor_id)) return false;
		}
		if (filters.paymentMode?.length && !filters.paymentMode.includes(payment.paymentMode)) {
			return false;
		}
		if (filters.paymentStatus?.length && !filters.paymentStatus.includes(payment.status)) {
			return false;
		}
		const { startDate, endDate } = filters.paymentDate ?? {};
		if (startDate || endDate) {
			if (!payment.sortDate) return false;
			const date = new Date(payment.sortDate);
			if (startDate) {
				const startOfDay = new Date(startDate);
				startOfDay.setHours(0, 0, 0, 0);
				if (date < startOfDay) return false;
			}
			if (endDate) {
				const endOfDay = new Date(endDate);
				endOfDay.setHours(23, 59, 59, 999);
				if (date > endOfDay) return false;
			}
		}
		return true;
	});
}
