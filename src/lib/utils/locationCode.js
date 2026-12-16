// Short location codes for warehouses and sales points (e.g. "Multi Friend" ->
// MF), used as the location segment of document ids like INV-MF-26-00001.
//
// The code is generated once, when the location is created, and stored. It is
// never re-derived: renaming a location keeps its code, and any change is made
// by hand on request.
//
// Codes must be unique within a business among locations of the same type
// (warehouses and sales points have separate codes). When the preferred code is taken we
// fall back through other letters of the name (Maria Fuller -> MA, MR, ...)
// before resorting to a numeric suffix (MF2, MF3, ...).

const CODE_LENGTH = 2;

// Used when a name has no usable Latin letters or digits (empty, symbols only,
// non-Latin script).
const FALLBACK_CODE = 'WH';

// Dropped when choosing initials, so "The Atlanta Store" gives AS, not TA.
const FILLER_WORDS = new Set(['THE', 'OF', 'AND', 'A', 'AN', 'AT', 'IN', 'ON', 'FOR']);

/**
 * Split a name into uppercase alphanumeric words. Accents are stripped
 * (Café -> CAFE) and any other character acts as a separator, so
 * "Multi-Friend" and "Multi_Friend" both give ["MULTI", "FRIEND"]. A
 * camelCase hump or a letter followed by a digit also starts a new word, so
 * "BareHouse" gives BH and "Test2" gives T2.
 * @param {string} name
 * @returns {string[]}
 */
function toWords(name) {
	const words = String(name ?? '')
		.normalize('NFD')
		.replace(/[̀-ͯ]/g, '')
		.replace(/([a-z])([A-Z])/g, '$1 $2')
		.replace(/([A-Za-z])(\d)/g, '$1 $2')
		.toUpperCase()
		.split(/[^A-Z0-9]+/)
		.filter(Boolean);

	const meaningful = words.filter((w) => !FILLER_WORDS.has(w));
	return meaningful.length ? meaningful : words;
}

/**
 * Candidate codes for a name, most preferred first, without duplicates.
 *
 * - Several words: first letter of each of the first two words (Primary Warehouse -> PW).
 * - One word: its first two characters (Atlanta -> AT).
 * - Then, for conflicts: the first letter paired with each later character of
 *   the name in order (Maria Fuller -> MA, MR, MI, MF, MU, ML, ME).
 * @param {string} name
 * @returns {string[]}
 */
export function locationCodeCandidates(name) {
	const words = toWords(name);
	if (!words.length) return [];

	const first = words[0][0];
	const candidates = [];

	if (words.length > 1) candidates.push(first + words[1][0]);
	else candidates.push(words[0].slice(0, CODE_LENGTH));

	for (const char of words.join('').slice(1)) candidates.push(first + char);

	return [...new Set(candidates)];
}

/**
 * Generate a unique short code for a new location.
 *
 * Tries each candidate from locationCodeCandidates() in turn; if all are taken,
 * appends the lowest free number to the preferred code (MF2, MF3, ...). The
 * bare code counts as the first, so numbering starts at 2.
 *
 * @param {string} name - the location / warehouse name
 * @param {Iterable<string>} [existingCodes] - codes already used in this business (case-insensitive)
 * @returns {string}
 */
export function generateLocationCode(name, existingCodes = []) {
	const taken = new Set([...existingCodes].map((c) => String(c).trim().toUpperCase()));

	const candidates = locationCodeCandidates(name);
	const free = candidates.find((code) => !taken.has(code));
	if (free) return free;

	const base = candidates[0] ?? FALLBACK_CODE;
	if (!taken.has(base)) return base;

	let n = 2;
	while (taken.has(`${base}${n}`)) n++;
	return `${base}${n}`;
}
