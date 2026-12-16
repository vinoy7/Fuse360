<script>
	import { formatAndSplitMonetaryValue } from '$lib/utils/GlobalUtilityFunction';

	// cashDenominations is a readDenominationRecord()-shaped record: { rows, amount, symbol, minorUnitsPerMajor, ... }
	let { cashDenominations, billAmount = 0 } = $props();

	function formatSigned(value) {
		const isNegative = value < 0;
		const split = formatAndSplitMonetaryValue(Math.abs(value));
		return { sign: isNegative ? '– ' : '', ...split };
	}

	let cashReceived = $derived(cashDenominations?.amount || 0);
	let returnBalance = $derived(cashReceived - billAmount);

	let receivedParts = $derived(formatSigned(cashReceived));
	let billParts = $derived(formatSigned(-Math.abs(billAmount)));
	let balanceParts = $derived(formatSigned(returnBalance));
</script>

{#snippet amount(parts, symbol = '')}
	<span class="text-[#262626]">
		<span class="text-[16px] font-medium">{parts.sign}{symbol ? symbol + ' ' : ''}{parts.whole}.</span
		><span class="text-[14px] font-medium">{parts.decimal}</span
		>
	</span>
{/snippet}

{#snippet summaryRow(label, parts)}
	<div class="flex items-center justify-between">
		<span class="text-[14px] font-normal text-[#8C8D8F]">{label}</span>
		{@render amount(parts, cashDenominations.symbol)}
	</div>
{/snippet}

{#if cashDenominations}
	<div class="flex w-[260px] flex-col gap-2 rounded-lg bg-white p-3 shadow-[0px_0px_10px_0px_#00000014,0px_2px_4px_0px_#0000000A]">
		{#each cashDenominations.rows as row (row.value)}
			{@const rowSplit = formatAndSplitMonetaryValue(
				row.subtotalMinorUnits / cashDenominations.minorUnitsPerMajor
			)}
			<div class="flex items-center justify-between">
				<span class="text-[16px] font-normal text-[#262626]">{row.label} × {row.count} =</span>
				{@render amount({ sign: '', ...rowSplit }, '')}
			</div>
		{/each}

		<div class="h-px w-[236px] rounded bg-[#E3E3E5]"></div>

		{@render summaryRow('Cash Received', receivedParts)}
		{@render summaryRow('Receipt Amount', billParts)}

		<div class="h-px w-[236px] rounded bg-[#E3E3E5]"></div>

		{@render summaryRow('Return Balance', balanceParts)}
	</div>
{/if}
