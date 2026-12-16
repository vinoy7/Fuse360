<script>
	import { formatAndSplitMonetaryValue } from '$lib/utils/GlobalUtilityFunction';
	import { countUp } from '$lib/utils/countUp.svelte.js';

	// animate: count up from 0 to the amount when shown (see countUp).
	let { amount = 0, animate = false, wholeClass = 'text-2xl', decimalClass = 'text-xl' } = $props();

	const counter = countUp(() => amount);
	let value = $derived(animate ? counter.current : Number(amount) || 0);

	// A negative amount reads "- SR 1,500.00", the sign ahead of the currency.
	let isNegative = $derived(value < 0);
	let parts = $derived(formatAndSplitMonetaryValue(Math.abs(value)));
</script>

<!-- tabular-nums: equal-width digits, so a counting value doesn't wobble -->
<span class="flex items-baseline font-medium whitespace-nowrap text-(--Font-Primary,#262626) tabular-nums">
	<span class={wholeClass}>{isNegative ? '- ' : ''}SR {parts.whole}</span>
	<span class={decimalClass}>.{parts.decimal}</span>
</span>
