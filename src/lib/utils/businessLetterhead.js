/**
 * The business details printed at the top of invoices, receipts and reports,
 * from the business's own `businesses` row. Used by the on-screen documents
 * (Header component, browser print) and by the print-helper renderer, so all of
 * them carry the same details for whichever business is printing.
 *
 * `businesses` has no tagline column; one can be stored as `settings.tagline`.
 *
 * @param {Record<string, any> | null | undefined} business a `businesses` row
 * @returns {{ companyName: string, tagline: string, address: string,
 *   phone: string, email: string, tin: string,
 *   bank: { beneficiary: string, bank: string, account: string } }}
 */
export function toLetterhead(business) {
	const companyName = business?.legal_name || business?.name || '';

	// "Mont Fleuri" + "Mahe" → "Mont Fleuri, Mahe", without repeating a part the
	// street address already spells out.
	const street = (business?.address || '').trim();
	const extraParts = [business?.city, business?.region]
		.map((part) => (part || '').trim())
		.filter((part, i, parts) => part && parts.indexOf(part) === i)
		.filter((part) => !street.toLowerCase().includes(part.toLowerCase()));
	const address = [street, ...extraParts].filter(Boolean).join(', ');

	// Bank-transfer instructions on a proforma: the account set on the Company
	// Profile ("Bank Details"), paid to the business itself.
	const bankDetails = business?.bankTransferDetails;
	const bank = {
		beneficiary: companyName || '-',
		bank: bankDetails?.name || '-',
		account: bankDetails?.accountNumber || '-'
	};

	return {
		companyName,
		tagline: business?.settings?.tagline || '',
		address,
		phone: business?.phone || '',
		email: business?.email || '',
		tin: business?.tax_id || '',
		bank
	};
}

/** "Ph: … Email: …" on one line, either half dropped when it's empty. */
export function letterheadContactLine(letterhead) {
	return [
		letterhead.phone ? `Ph: ${letterhead.phone}` : '',
		letterhead.email ? `Email: ${letterhead.email}` : ''
	]
		.filter(Boolean)
		.join('   ');
}

/**
 * The letterhead as text lines for the monospace print layouts (browser
 * dot-matrix fallback and the print helper): the name in bold, then tagline,
 * address, contact and TIN, each left out when the business has none.
 *
 * @returns {Array<{ text: string, bold: boolean }>}
 */
export function letterheadLines(letterhead) {
	return [
		{ text: letterhead.companyName, bold: true },
		{ text: letterhead.tagline, bold: false },
		{ text: letterhead.address, bold: false },
		{ text: letterheadContactLine(letterhead), bold: false },
		{ text: letterhead.tin ? `TIN No : ${letterhead.tin}` : '', bold: false }
	].filter((line) => line.text);
}
