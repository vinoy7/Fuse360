export function formatAndSplitMonetaryValue(value) {
	if (!value) return { whole: "0", decimal: "00" };

	// 1. Remove commas before parsing to a float
	// This ensures that "1,223" becomes "1223" before conversion
	let cleanValue = String(value).replace(/,/g, "");

	// 2. Convert to a number
	const numericValue = parseFloat(cleanValue);

	// Handle cases where the value might not be a valid number after cleaning
	if (isNaN(numericValue)) {
		console.warn("Invalid monetary value:", value); // Log a warning for debugging
		return { whole: "0", decimal: "00" };
	}

	// 3. Format the full number with commas and ensure 2 decimal places
	const formattedValue = numericValue.toLocaleString("en-US", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2
	});

	// 4. Split the formatted value
	const [whole, decimal] = formattedValue.split(".");

	return { whole, decimal };
}

/**
 * Edit history stores amounts as preformatted strings ("SR 300000.00"), so
 * entries already in the DB lack thousands separators. Rewrites any
 * "SR <number>" value to "SR 300,000.00"; other values pass through.
 */
export function formatHistoryAmount(value) {
	if (typeof value !== "string") return value;
	const match = value.match(/^SR\s*(-?[\d,]+(?:\.\d+)?)$/);
	if (!match) return value;
	const numericValue = parseFloat(match[1].replace(/,/g, ""));
	if (isNaN(numericValue)) return value;
	return `SR ${numericValue.toLocaleString("en-US", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2
	})}`;
}

/**
 * An addend row's value split into `sign`, `whole` and `decimal`.
 *
 * Addend rows (VAT, Non-Taxable) render a leading sign to show how they reach
 * the total. Hardcoding '+' in the markup prints "+ SR -100.00" when the value
 * is negative, so the sign is derived here and the magnitude formatted from the
 * absolute value.
 */
export function formatSignedMonetaryValue(value) {
	const numericValue = parseFloat(String(value ?? 0).replace(/,/g, "")) || 0;
	return {
		sign: numericValue < 0 ? "-" : "+",
		...formatAndSplitMonetaryValue(Math.abs(numericValue))
	};
}

export const getVendorLogo = (vendorName) => {
    const logos = [
        '/vendorLogo1.svg',
        '/vendorLogo2.svg',
        '/vendorLogo3.svg',
        '/vendorLogo4.svg',
        '/vendorLogo5.svg',
    ];

    if (!vendorName) return logos[0];
    if (vendorName === 'Cash Sale Vendor') return '/greyedVendorLogo.svg';

    let sum = 0;
    for (let i = 0; i < vendorName.length; i++) {
        sum += vendorName.charCodeAt(i);
    }
    const index = sum % logos.length;
    return logos[index];
};

export const getUserAvatar = (userName) => {
    const avatars = [
         '/user1.svg',
         '/user2.svg',
         '/user3.svg',
         '/user4.svg',
         '/user5.svg',
    ];

    if (!userName) return avatars[0]; 

    let sum = 0;
    for (let i = 0; i < userName.length; i++) {
        sum += userName.charCodeAt(i);
    }
    const index = sum % avatars.length;
    return avatars[index];
};