// This Function masks email addresses for privacy protection
export function maskEmail(email) {
	if (!email) return email;

	const [localPart, domain] = email.split("@");
	if (!localPart || !domain) return email;

	const length = localPart.length;

	if (length === 1) {
		return "*@" + domain;
	} else if (length === 2) {
		return localPart[0] + "*@" + domain;
	} else if (length === 3) {
		return localPart[0] + "*" + localPart[2] + "@" + domain;
	} else {
		const start = localPart[0];
		const end = localPart.slice(-2);
		const maskLength = length - 3;
		const mask = "*".repeat(maskLength);

		return start + mask + end + "@" + domain;
	}
}

// This Function masks phone numbers showing country code +248 and last 3 digits
export function maskPhone(phone) {
	if (!phone) return phone;

	// Check if phone starts with +248
	if (phone.startsWith("+248")) {
		const phoneWithoutCountryCode = phone.substring(4); // Remove +248
		const length = phoneWithoutCountryCode.length;

		if (length <= 3) {
			// If 3 or fewer digits after country code, show all with space
			return "+248 " + phoneWithoutCountryCode;
		} else {
			// Show +248 + space + masked middle + last 3 digits
			const last3 = phoneWithoutCountryCode.slice(-3);
			const maskLength = length - 3;
			const mask = "*".repeat(maskLength);
			return "+248 " + mask + last3;
		}
	} else {
		// Handle phone without country code - just show last 3 digits
		const length = phone.length;
		if (length <= 3) {
			return phone;
		} else {
			const last3 = phone.slice(-3);
			const maskLength = length - 3;
			const mask = "*".repeat(maskLength);
			return mask + last3;
		}
	}
}