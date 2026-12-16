<script>
	import {
		formatAndSplitMonetaryValue,
		formatSignedMonetaryValue
	} from '$lib/utils/GlobalUtilityFunction';

	let { amount = 0, amountPending = 0, currency = 'SR' } = $props();

	const amountCollected = $derived(parseFloat(amount) || 0);
	// New amountPending after this payment: ADD the collected payment to running total
	const newAmountPending = $derived(amountPending + amountCollected);

	function formatAmount(value) {
		const isNegative = value < 0;
		const absValue = Math.abs(value);
		const split = formatAndSplitMonetaryValue(absValue);
		const sign = isNegative ? '- ' : '+ ';
		return `${sign}${currency} ${split.whole}.${split.decimal}`;
	}

	const pendingDisplay = $derived(formatAmount(amountPending));
	const collectedDisplay = $derived(formatAmount(amountCollected));
	const pendingToPayDisplay = $derived(formatAmount(newAmountPending));
</script>

<div class="border border-[#E5E7EB] rounded-lg p-3 flex flex-col gap-3 bg-white">
	<div class="flex justify-between items-center">
		<span class="text-[#8C8D8F] text-sm">Total Due</span>
		<span class="font-medium text-[#262626] text-sm">{pendingDisplay}</span>
	</div>

	<div class="flex justify-between items-center">
		<span class="text-[#8C8D8F] text-sm">Amount Collected</span>
		<span class="font-medium text-[#262626] text-sm">{formatSignedMonetaryValue(amountCollected).sign} {currency} {formatSignedMonetaryValue(amountCollected).whole}.{formatSignedMonetaryValue(amountCollected).decimal}</span>
	</div>

	<div class="h-px bg-[#E5E7EB] w-full my-1"></div>

	<div class="flex justify-between items-center">
		<span class="font-medium text-[#262626] text-sm">Updated Total Due</span>
		<span class="font-medium text-[#262626] text-sm">{pendingToPayDisplay}</span>
	</div>
</div>