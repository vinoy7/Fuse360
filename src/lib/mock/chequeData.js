// PROTO MOCK: cheque payments for the cheque management prototype.
// Persisted in localStorage so the Payments tab and the Cheques tab (a second
// browser tab) share one dataset.
import { BANKS_NAME_CONSTANTS } from '$lib/utils/constants/CommonConstants';

export const TODAY = '2026-12-16';
const KEY = 'f360-cheques-v3';

const VENDORS = [
	['Beau Vallon Mini Mart', 'Beau Vallon'],
	['Anse Royale Supermarket', 'Anse Royale'],
	['Victoria Corner Shop', 'Victoria'],
	['Takamaka Bay Store', 'Takamaka'],
	['Baie Lazare Grocers', 'Baie Lazare'],
	['Mont Fleuri Traders', 'Mont Fleuri'],
	['Cascade Food Centre', 'Cascade'],
	['Glacis Bottle Shop', 'Glacis'],
	['Anse Boileau Retail', 'Anse Boileau'],
	['Providence Wholesale', 'Providence'],
	['Bel Ombre Kiosk', 'Bel Ombre'],
	['Port Glaud Mart', 'Port Glaud']
];
const STAFF = ['Marie Payet', 'Jean Hoareau', 'Aisha Laporte'];
const REASONS = ['Insufficient balance', 'Cheque returned to issuer', 'Incorrect information in Cheque'];

export function addDays(iso, n) {
	const d = new Date(iso + 'T00:00:00Z');
	d.setUTCDate(d.getUTCDate() + n);
	return d.toISOString().slice(0, 10);
}

function seed() {
	let s = 7;
	const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
	const pick = (a) => a[Math.floor(rnd() * a.length)];
	const out = [];
	for (let i = 0; i < 42; i++) {
		const receivedDate = addDays(TODAY, -Math.floor(rnd() * 45));
		const age = (new Date(TODAY) - new Date(receivedDate)) / 864e5;
		const chequeDate = addDays(receivedDate, rnd() < 0.25 ? Math.ceil(rnd() * 6) : -Math.floor(rnd() * 3));
		const [vendor, vendorArea] = pick(VENDORS);
		const r = rnd();
		const settled = addDays(chequeDate, 2 + Math.floor(rnd() * 3));
		// A cheque cannot be settled in the future, so those stay pending.
		const status = age < 6 || settled > TODAY ? 'Pending Deposit' : r < 0.14 ? 'Returned' : r < 0.25 ? 'Pending Deposit' : 'Cleared';
		const bank = pick(BANKS_NAME_CONSTANTS);
		out.push({
			id: 'chq-' + i,
			paymentNumber: 'PAY-' + String(1240 + i).padStart(6, '0'),
			chequeNumber: String(100000 + Math.floor(rnd() * 899999)),
			chequeDate,
			receivedDate,
			receivedTime: `${9 + Math.floor(rnd() * 8)}:${String(Math.floor(rnd() * 60)).padStart(2, '0')}`,
			vendor,
			vendorArea,
			bankId: bank.id,
			amount: Math.round((800 + rnd() * 38000) * 100) / 100,
			status,
			clearedOn: status === 'Cleared' ? settled : null,
			bankReference: status === 'Cleared' ? 'BR' + settled.replaceAll('-', '') + String(i).padStart(3, '0') : null,
			returnedOn: status === 'Returned' ? settled : null,
			returnReason: status === 'Returned' ? pick(REASONS) : null,
			createdBy: pick(STAFF)
		});
	}
	return out;
}

// The user the prototype is signed in as: whoever clears or returns a cheque here.
export const CURRENT_USER = STAFF[0];

// Clock time ("13:07") stored when a cheque is cleared or returned here. The date stays TODAY.
export const nowTime = () => new Date().toTimeString().slice(0, 5);

// Seeded cheques (and data stored before these fields existed) get a staff
// member as the one who cleared or returned them.
function withSettledBy(list) {
	list.forEach((c, i) => {
		const staff = STAFF[(i + 1) % STAFF.length];
		if (c.status === 'Cleared' && !c.clearedBy) c.clearedBy = staff;
		if (c.status === 'Returned' && !c.returnedBy) c.returnedBy = staff;
		// Same for the time of day it was cleared or returned (working hours).
		let time = `${9 + ((i * 7) % 8)}:${String((i * 13) % 60).padStart(2, '0')}`;
		// Settled the day it was recorded: keep it after the recorded time.
		const mins = (t) => +t.split(':')[0] * 60 + +t.split(':')[1];
		if ((c.clearedOn || c.returnedOn) === c.receivedDate && mins(time) <= mins(c.receivedTime)) {
			const m = Math.min(mins(c.receivedTime) + 45, 23 * 60 + 59);
			time = `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
		}
		if (c.status === 'Cleared' && !c.clearedTime) c.clearedTime = time;
		if (c.status === 'Returned' && !c.returnedTime) c.returnedTime = time;
	});
	return list;
}

export function readCheques() {
	try {
		const stored = JSON.parse(localStorage.getItem(KEY));
		if (stored) return withSettledBy(stored);
	} catch {}
	const fresh = withSettledBy(seed());
	writeCheques(fresh);
	return fresh;
}

export function writeCheques(list) {
	localStorage.setItem(KEY, JSON.stringify(list));
}

/** Calls `fn` when another browser tab changes the cheques. Returns an unsubscribe. */
export function onChequesChanged(fn) {
	const handler = (e) => e.key === KEY && fn();
	window.addEventListener('storage', handler);
	return () => window.removeEventListener('storage', handler);
}

// Non-cheque payments, only so the Payments list looks real.
export const OTHER_PAYMENTS = VENDORS.slice(0, 10).map(([vendor, vendorArea], i) => {
	const methods = ['Cash', 'Bank Transfer', 'Cash', 'Credit Adjustment'];
	return {
		id: 'pay-' + i,
		paymentNumber: 'PAY-' + String(1300 + i).padStart(6, '0'),
		receivedDate: addDays(TODAY, -i * 3 - 1),
		receivedTime: `${10 + (i % 6)}:${String((i * 7) % 60).padStart(2, '0')}`,
		vendor,
		vendorArea,
		amount: 1500 + i * 2375.5,
		method: methods[i % 4],
		referenceNumber: methods[i % 4] === 'Bank Transfer' ? 'FT26' + (34012 + i) : null,
		remarks: methods[i % 4] === 'Credit Adjustment' ? 'Opening balance correction' : null,
		createdBy: STAFF[i % 3]
	};
});
