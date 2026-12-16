<script>
	import { formatAndSplitMonetaryValue } from '$lib/utils/GlobalUtilityFunction';

	let { cashReceived = 0, billAmount = 0 } = $props();

	let returnBalance = $derived(cashReceived - billAmount);

	function formatSigned(value) {
		const isNegative = value < 0;
		const split = formatAndSplitMonetaryValue(Math.abs(value));
		return { sign: isNegative ? '– ' : '', ...split };
	}

	let receivedParts = $derived(formatSigned(cashReceived));
	let billParts = $derived(formatSigned(-Math.abs(billAmount)));
	let balanceParts = $derived(formatSigned(returnBalance));

	// Red while the customer still owes money (denominations entered so far fall
	// short of the bill), green once cash entered covers it and change is owed
	// back, black at the exact break-even point.
	let balanceColor = $derived(
		returnBalance < 0 ? '#E72D2D' : (returnBalance > 0 ? '#0E8F53' : '#262626')
	);
</script>

{#snippet row(label, parts, color = '#262626')}
	<div class="flex items-center justify-between">
		<span style="font-size:14px;font-weight:400;color:#8C8D8F;">{label}</span>
		<span style="color:{color};">
			<span style="font-size:16px;font-weight:500;">{parts.sign}SR {parts.whole}.</span><span
				style="font-size:14px;font-weight:500;">{parts.decimal}</span
			>
		</span>
	</div>
{/snippet}

<div
	class="flex w-[320px] flex-col bg-white"
	style="border-radius:12px;gap:16px;box-shadow:0px 4px 12px 0px #00000005, 0px 2px 6px 0px #0000000A;"
>
	<div
		class="w-full text-center"
		style="background:#EDEDED;padding:6px 8px;border-top-left-radius:10px;border-top-right-radius:10px;"
	>
		<span style="font-size:14px;font-weight:500;color:#262626;">Cash Counter Calculator</span>
	</div>

	<div style="padding:0 12px 12px 12px;">
		<div
			class="flex flex-col"
			style="border-radius:8px;border-width:1px;border-style:solid;border-color:#EDEDED;gap:12px;padding:12px;"
		>
			{@render row('Cash Received', receivedParts)}
			{@render row('Receipt Amount', billParts)}
			<div class="h-px w-full" style="background:#EDEDED;"></div>
			{@render row('Return Balance', balanceParts, balanceColor)}
		</div>
	</div>
</div>
