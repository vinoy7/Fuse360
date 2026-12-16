import { supabase } from '$lib/supabaseClient';
import { getBoostedCreditLimit, toBoostIncrease } from '$lib/utils/constants';

// Temporary credit limit boosts, applied wherever vendors are read for display.
// A boost never changes internal_vendors.credit_limit; it only changes the limit
// shown (and checked against on the order screen) while it runs.

/**
 * The boost in effect today for each of a business's vendors:
 * { [vendorId]: { boostId, increaseType, percentage, increaseAmount, startsOn,
 * endsOn } }. "Today" is the
 * business's own calendar day, as the active_credit_limit_boosts view decides.
 * A failed lookup returns {} so vendors still load, at their own limits.
 */
export async function fetchActiveCreditLimitBoosts(businessId) {
	if (!businessId) return {};

	const { data, error } = await supabase
		.from('active_credit_limit_boosts')
		.select('vendor_id, boost_id, increase_type, percentage, increase_amount, starts_on, ends_on')
		.eq('businessid', businessId);

	if (error) {
		console.error('Error fetching active credit limit boosts:', error);
		return {};
	}

	return toActiveBoostMap(data);
}

/**
 * active_credit_limit_boosts rows → { [vendorId]: boost }, the shape
 * resolveCreditLimit reads. Shared with /api/vendor/options, which returns
 * the raw rows.
 */
export function toActiveBoostMap(data) {
	return Object.fromEntries(
		(data || []).map((row) => [
			row.vendor_id,
			{
				boostId: row.boost_id,
				...toBoostIncrease(row),
				startsOn: row.starts_on,
				endsOn: row.ends_on
			}
		])
	);
}

/**
 * The credit limit fields a vendor read exposes, given its stored limit and its
 * boost today (or none):
 *   creditLimit                 the limit in effect today, boosted while a boost runs
 *   originalCreditLimit         the stored limit, what the edit form shows
 *   isCreditLimitBoosted        whether a boost applies today
 *   creditLimitBoostPercentage  the % increase, 0 when not boosted or boosted by an amount
 */
export function resolveCreditLimit(storedCreditLimit, boost = null) {
	const originalCreditLimit = parseFloat(storedCreditLimit) || 0;
	return {
		creditLimit: boost ? getBoostedCreditLimit(originalCreditLimit, boost) : originalCreditLimit,
		originalCreditLimit,
		isCreditLimitBoosted: !!boost,
		creditLimitBoostPercentage: boost?.percentage ?? 0
	};
}
