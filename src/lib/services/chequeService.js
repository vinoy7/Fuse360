// PROTO MOCK service for cheque management. Same shape a real
// `/api/cheque/*`-backed service would return; data lives in localStorage.
import { readCheques, writeCheques, TODAY, CURRENT_USER, nowTime } from '$lib/mock/chequeData';
import { BANKS_NAME_CONSTANTS } from '$lib/utils/constants/CommonConstants';

export const CHEQUE_STATUSES = ['Pending Deposit', 'Cleared', 'Returned'];

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const formatChequeDate = (iso) =>
	iso
		? new Date(iso + 'T00:00:00').toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: '2-digit' })
		: '-';

// Drawer rows: full month, with the time when there is one ("December 16, 2026, 1:07 PM").
export const formatChequeDateTime = (iso, time) => {
	if (!iso) return null;
	const d = new Date(`${iso}T${(time || '00:00').padStart(5, '0')}:00`);
	const date = d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: '2-digit' });
	return time ? `${date}, ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}` : date;
};

function toRow(c) {
	return {
		...c,
		chequeDateLabel: formatChequeDate(c.chequeDate),
		receivedDateLabel: formatChequeDate(c.receivedDate),
		clearedOnLabel: c.clearedOn ? formatChequeDate(c.clearedOn) : null,
		returnedOnLabel: c.returnedOn ? formatChequeDate(c.returnedOn) : null,
		chequeBank: BANKS_NAME_CONSTANTS.find((b) => b.id === c.bankId)?.name || '-'
	};
}

export async function getCheques(businessId) {
	await wait(400);
	return readCheques().map(toRow);
}

export async function markChequeAsCleared(chequeId, bankReference) {
	await wait(300);
	const list = readCheques();
	const cheque = list.find((c) => c.id === chequeId);
	if (!cheque) throw new Error('Cheque not found');
	Object.assign(cheque, { status: 'Cleared', bankReference, clearedOn: TODAY, clearedTime: nowTime(), clearedBy: CURRENT_USER });
	writeCheques(list);
	return toRow(cheque);
}

export async function markChequeAsReturned(chequeId, reason) {
	await wait(900);
	const list = readCheques();
	const cheque = list.find((c) => c.id === chequeId);
	if (!cheque) throw new Error('Cheque not found');
	Object.assign(cheque, { status: 'Returned', returnReason: reason, returnedOn: TODAY, returnedTime: nowTime(), returnedBy: CURRENT_USER });
	writeCheques(list);
	return toRow(cheque);
}

/** Filters for the export report, then builds the CSV text. */
export function filterChequesForExport(cheques, { dateType, startDate, endDate, statuses }) {
	const iso = (d) => (d ? new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10) : null);
	const from = iso(startDate);
	const to = iso(endDate);
	return cheques.filter(
		(c) => statuses.includes(c.status) && (!from || c[dateType] >= from) && (!to || c[dateType] <= to)
	);
}

export function buildChequeReportCsv(cheques) {
	const columns = [
		['Cheque Number', 'chequeNumber'],
		['Cheque Date', 'chequeDate'],
		['Payment Received Date', 'receivedDate'],
		['Payment Number', 'paymentNumber'],
		['Vendor', 'vendor'],
		['Area', 'vendorArea'],
		['Bank Name', 'chequeBank'],
		['Amount (SR)', 'amount'],
		['Status', 'status'],
		['Cleared On', 'clearedOn'],
		['Bank Reference Number', 'bankReference'],
		['Returned On', 'returnedOn'],
		['Reason for Return', 'returnReason'],
		['Recorded By', 'createdBy']
	];
	const cell = (v) => `"${String(v ?? '').replaceAll('"', '""')}"`;
	return [
		columns.map((c) => cell(c[0])),
		...cheques.map((row) => columns.map(([, key]) => cell(key === 'amount' ? row.amount.toFixed(2) : row[key])))
	]
		.map((line) => line.join(','))
		.join('\n');
}
