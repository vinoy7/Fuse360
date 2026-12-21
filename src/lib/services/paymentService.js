// PROTO MOCK of paymentService: same exports and row shape as the real one,
// backed by the mock cheque data instead of Supabase.
import { readCheques, writeCheques, OTHER_PAYMENTS, TODAY, CURRENT_USER, nowTime } from '$lib/mock/chequeData';
import { BANKS_NAME_CONSTANTS } from '$lib/utils/constants/CommonConstants';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function base(p) {
	const recordedAt = `${p.receivedDate}T${p.receivedTime.padStart(5, '0')}:00`;
	const dateObj = new Date(recordedAt);
	const date = dateObj.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: '2-digit' });
	const time = dateObj.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
	return {
		id: p.id,
		_raw: { vendor_id: p.vendor },
		paymentNumber: p.paymentNumber,
		date,
		sortDate: recordedAt,
		recordedAt,
		dateTime: `${date}, ${time}`,
		subText: time,
		vendor: p.vendor,
		vendorArea: p.vendorArea,
		amount: p.amount,
		displayAmount: p.amount,
		createdBy: p.createdBy,
		role: 'admin',
		invoiceNumbers: [],
		isReversal: false,
		isReversed: false
	};
}

export async function getPaymentsByType(businessId, paymentType) {
	await wait(400);
	if (paymentType !== 'Delivery') return [];
	const cheques = readCheques().map((c) => ({
		...base(c),
		paymentMode: 'Cheque',
		referenceNumber: c.chequeNumber,
		bankId: c.bankId,
		chequeBank: BANKS_NAME_CONSTANTS.find((b) => b.id === c.bankId)?.name || '',
		chequeDate: c.chequeDate,
		// The payment itself always reads Received; the cheque lifecycle lives in chequeStatus.
		status: 'Received',
		returnReason: c.returnReason,
		chequeStatus: c.status,
		clearedOn: c.clearedOn,
		clearedTime: c.clearedTime,
		bankReference: c.bankReference,
		returnedOn: c.returnedOn,
		returnedTime: c.returnedTime,
		clearedBy: c.clearedBy,
		returnedBy: c.returnedBy
	}));
	const others = OTHER_PAYMENTS.map((p) => ({
		...base(p),
		paymentMode: p.method,
		referenceNumber: p.referenceNumber,
		remarks: p.remarks,
		status: 'Received'
	}));
	return [...cheques, ...others].sort((a, b) => b.sortDate.localeCompare(a.sortDate));
}

export async function getVendorsForPayments(businessId) {
	const names = [...new Set([...readCheques(), ...OTHER_PAYMENTS].map((p) => p.vendor))].sort();
	return names.map((name) => ({ label: name, value: name }));
}

export async function markPaymentAsReturned(paymentId, reason) {
	await wait(900);
	const list = readCheques();
	const cheque = list.find((c) => c.id === paymentId);
	if (cheque) {
		Object.assign(cheque, { status: 'Returned', returnReason: reason, returnedOn: TODAY, returnedTime: nowTime(), returnedBy: CURRENT_USER });
		writeCheques(list);
	}
	return { success: true, returnedTime: cheque?.returnedTime };
}

// Not part of the cheque prototype.
export async function reversePayment() { return { success: true }; }
export async function getOutstandingInvoicesForPayment() { return []; }
export async function recordPayment() { return { success: true }; }
export async function recordCashSalesPayment() { return { success: true }; }
export async function fetchPaymentsForOrder() { return []; }
export async function fetchOrderAllocations() { return []; }
