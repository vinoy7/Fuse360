// Currency definitions and cash denomination sets, one entry per currency.
//
// Used by the cash denomination breakdown on payments: the business's
// default_currency picks a config, and its `denominations` drive the note/coin
// rows the user counts into.
//
// Every monetary value here is in MINOR UNITS (cents) as an integer. Counting
// cash means multiplying a denomination by a count and summing — done in
// floats, 0.25 and 0.05 introduce rounding error into a total that gets
// reconciled against a physical drawer. Integer cents keep that arithmetic
// exact; divide by minorUnitsPerMajor once, at display time.
//
// - code:               ISO 4217 code, also the key
// - symbol:             what the UI prints before an amount (e.g. SR 24,500.00)
// - minorUnitsPerMajor: cents per unit, for converting to/from display amounts
// - decimalPlaces:      digits after the point when formatting
// - imageBasePath:      directory holding this currency's note/coin art
// - denominations:      largest first — the order the UI renders rows in
//   - value: face value in minor units
//   - type:  note or coin; drives the "81 Notes, 0 Coins" summary, so a
//            currency where a given face value is a coin rather than a note
//            needs no code change
//   - label: printed on the row. Not derivable from `value` (25 minor units is
//            "25c" here but conventions differ), so it stays explicit.
//   - image: filename within imageBasePath; resolve with denominationImage().
//            Optional — the UI falls back to the label alone.

export const DENOMINATION_TYPE = {
	NOTE: 'note',
	COIN: 'coin'
};

export const CURRENCY_CONFIGS = {
	SCR: {
		code: 'SCR',
		symbol: 'SR',
		name: 'Seychellois Rupee',
		minorUnitsPerMajor: 100,
		minorUnitLabel: 'cent',
		decimalPlaces: 2,
		imageBasePath: '/currency/scr',
		denominations: [
			{ value: 50000, type: DENOMINATION_TYPE.NOTE, label: '500', image: 'note-500.png' },
			{ value: 10000, type: DENOMINATION_TYPE.NOTE, label: '100', image: 'note-100.png' },
			{ value: 5000, type: DENOMINATION_TYPE.NOTE, label: '50', image: 'note-50.png' },
			{ value: 2500, type: DENOMINATION_TYPE.NOTE, label: '25', image: 'note-25.png' },
			{ value: 1000, type: DENOMINATION_TYPE.COIN, label: '10', image: 'coin-10.png' },
			{ value: 500, type: DENOMINATION_TYPE.COIN, label: '5', image: 'coin-5.png' },
			{ value: 100, type: DENOMINATION_TYPE.COIN, label: '1', image: 'coin-1.png' },
			{ value: 25, type: DENOMINATION_TYPE.COIN, label: '25c', image: 'coin-25c.png' },
			{ value: 10, type: DENOMINATION_TYPE.COIN, label: '10c', image: 'coin-10c.png' },
			{ value: 5, type: DENOMINATION_TYPE.COIN, label: '5c', image: 'coin-5c.png' },
			{ value: 1, type: DENOMINATION_TYPE.COIN, label: '1c', image: 'coin-1c.png' }
		]
	},

	MUR: {
		code: 'MUR',
		symbol: 'Rs',
		name: 'Mauritian Rupee',
		minorUnitsPerMajor: 100,
		minorUnitLabel: 'cent',
		decimalPlaces: 2,
		imageBasePath: '/currency/mur',
		denominations: [
			{ value: 200000, type: DENOMINATION_TYPE.NOTE, label: '2,000', image: 'note-2000.png' },
			{ value: 100000, type: DENOMINATION_TYPE.NOTE, label: '1,000', image: 'note-1000.png' },
			{ value: 50000, type: DENOMINATION_TYPE.NOTE, label: '500', image: 'note-500.png' },
			{ value: 20000, type: DENOMINATION_TYPE.NOTE, label: '200', image: 'note-200.png' },
			{ value: 10000, type: DENOMINATION_TYPE.NOTE, label: '100', image: 'note-100.png' },
			{ value: 5000, type: DENOMINATION_TYPE.NOTE, label: '50', image: 'note-50.png' },
			{ value: 2500, type: DENOMINATION_TYPE.NOTE, label: '25', image: 'note-25.png' },
			{ value: 2000, type: DENOMINATION_TYPE.COIN, label: '20', image: 'coin-20.png' },
			{ value: 1000, type: DENOMINATION_TYPE.COIN, label: '10', image: 'coin-10.png' },
			{ value: 500, type: DENOMINATION_TYPE.COIN, label: '5', image: 'coin-5.png' },
			{ value: 100, type: DENOMINATION_TYPE.COIN, label: '1', image: 'coin-1.png' },
			{ value: 50, type: DENOMINATION_TYPE.COIN, label: '50c', image: 'coin-50c.png' },
			{ value: 20, type: DENOMINATION_TYPE.COIN, label: '20c', image: 'coin-20c.png' },
			{ value: 5, type: DENOMINATION_TYPE.COIN, label: '5c', image: 'coin-5c.png' }
		]
	}
};

export const DEFAULT_CURRENCY_CODE = 'SCR';

const CURRENCY_ALIASES = {
	SR: 'SCR',
	SCR: 'SCR',
	RS: 'MUR',
	MUR: 'MUR'
};

export function getCurrencyConfig(currency) {
	const key =
		CURRENCY_ALIASES[
			String(currency ?? '')
				.trim()
				.toUpperCase()
		];
	return CURRENCY_CONFIGS[key] ?? CURRENCY_CONFIGS[DEFAULT_CURRENCY_CODE];
}

/** Full path to a denomination's art, or null when it has none. */
export function denominationImage(denomination, config) {
	if (!denomination?.image) return null;
	return `${config.imageBasePath}/${denomination.image}`;
}

/** Display amount (24500.5) -> minor units (2450050). */
export function toMinorUnits(majorAmount, config) {
	return Math.round(Number(majorAmount || 0) * config.minorUnitsPerMajor);
}

/** Minor units (2450050) -> display amount (24500.5). */
export function toMajorUnits(minorUnits, config) {
	return Number(minorUnits || 0) / config.minorUnitsPerMajor;
}

/**
 * counts is keyed by denomination value in minor units: { 50000: 41, 10000: 30 }
 * Returns the tendered total in minor units — an exact integer.
 */
export function calculateBreakdownTotal(counts, config) {
	return config.denominations.reduce(
		(total, denomination) =>
			total + denomination.value * (Number(counts?.[denomination.value]) || 0),
		0
	);
}

/** Piece counts behind the "81 Notes, 0 Coins" summary line. */
export function countPieces(counts, config) {
	return config.denominations.reduce(
		(tally, denomination) => {
			const count = Number(counts?.[denomination.value]) || 0;
			if (denomination.type === DENOMINATION_TYPE.NOTE) tally.notes += count;
			else tally.coins += count;
			return tally;
		},
		{ notes: 0, coins: 0 }
	);
}

/**
 * Shape persisted to payments.cash_denominations. Capture is optional, and the
 * total is not required to equal the payment amount — the breakdown records what
 * was counted, nothing more.
 *
 * currency and minorUnitsPerMajor are denormalised in on purpose: a payment
 * recorded today must still reconstruct to the amount physically counted even
 * if this file's config is edited or a denomination is demonetised later.
 * Zero-count rows are dropped — the record carries only what was tendered.
 */
export function buildDenominationRecord(counts, config) {
	const pieces = countPieces(counts, config);

	return {
		currency: config.code,
		minorUnitsPerMajor: config.minorUnitsPerMajor,
		breakdown: config.denominations
			.filter((denomination) => (Number(counts?.[denomination.value]) || 0) > 0)
			.map((denomination) => ({
				value: denomination.value,
				count: Number(counts[denomination.value])
			})),
		totalMinorUnits: calculateBreakdownTotal(counts, config),
		noteCount: pieces.notes,
		coinCount: pieces.coins
	};
}

/**
 * Rehydrates a stored record for display using the units it was saved with, not
 * the current config — historical payments must render as counted.
 */
export function readDenominationRecord(record) {
	// Correctly-written rows come back already parsed. Rows written before the
	// insert used tx.json() were double-encoded — a JSONB string wrapping the
	// JSON text — so parsing once yields another string and needs a second pass.
	// Bounded at two: anything still not an object after that is malformed.
	for (let i = 0; i < 2 && typeof record === 'string'; i++) {
		try {
			record = JSON.parse(record);
		} catch {
			return null;
		}
	}

	// Falsy covers NULL; the empty-breakdown case covers rows saved before a
	// breakdown was ever captured — either way there's nothing counted to render.
	if (!record || !Array.isArray(record.breakdown) || record.breakdown.length === 0) return null;

	const config = getCurrencyConfig(record.currency);
	const byValue = new Map(config.denominations.map((d) => [d.value, d]));

	return {
		...record,
		amount:
			Number(record.totalMinorUnits || 0) /
			(record.minorUnitsPerMajor || config.minorUnitsPerMajor),
		symbol: config.symbol,
		rows: (record.breakdown ?? []).map((entry) => {
			// A demonetised denomination is absent from the config but still in
			// the record; fall back to its face value so the row stays readable.
			const denomination = byValue.get(entry.value);

			return {
				...entry,
				label: denomination?.label ?? String(entry.value),
				type: denomination?.type ?? null,
				image: denomination ? denominationImage(denomination, config) : null,
				subtotalMinorUnits: entry.value * entry.count
			};
		})
	};
}
