// Full English name for an ISO 3166-1 alpha-2 code ("SC" → "Seychelles"), from
// the platform's own region names rather than a hand-kept list. Unknown or
// missing codes give ''.
export function countryName(code) {
	if (!code) return '';
	try {
		const name = new Intl.DisplayNames(['en'], { type: 'region' }).of(String(code).toUpperCase());
		return name && name !== String(code).toUpperCase() ? name : '';
	} catch {
		return '';
	}
}

// "Beau Vallon, Mahé, Seychelles": the non-empty parts joined by ", ", skipping
// '-' placeholders and any part already contained in an earlier one (so a
// free-text address that already ends in the country doesn't repeat it).
export function joinAddressParts(parts) {
	const kept = [];
	for (const part of parts) {
		const value = String(part ?? '').trim();
		if (!value || value === '-') continue;
		const lower = value.toLowerCase();
		if (kept.some((k) => k.toLowerCase().includes(lower))) continue;
		kept.push(value);
	}
	return kept.join(', ');
}
