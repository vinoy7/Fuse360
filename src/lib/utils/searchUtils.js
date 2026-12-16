// Single source of truth for fuzzy text search across the app.
// Strips spaces/punctuation before comparing so equivalent-looking names
// match regardless of formatting
function normalizeForSearch(text) {
	if (text === null || text === undefined) return '';
	return String(text)
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '');
}

// Does `text` match the search `query`? Empty/whitespace-only queries match everything.
export function matchesSearch(text, query) {
	const normalizedQuery = normalizeForSearch(query);
	if (!normalizedQuery) return true;
	return normalizeForSearch(text).includes(normalizedQuery);
}

// Convenience for the common "match if any of these fields match" case,
// e.g. matchesAnySearch(query, item.vendor, item.invoiceNumber, item.id)
export function matchesAnySearch(query, ...values) {
	const normalizedQuery = normalizeForSearch(query);
	if (!normalizedQuery) return true;
	return values.some((value) => normalizeForSearch(value).includes(normalizedQuery));
}
