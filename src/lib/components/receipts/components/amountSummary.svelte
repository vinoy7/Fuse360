<script>
	import {
		formatAndSplitMonetaryValue,
		formatSignedMonetaryValue
	} from '$lib/utils/GlobalUtilityFunction';
	import DashedDivider from './dashedDivider.svelte';

	const {
		rows = [
			{ label: 'Taxable Amount', value: 37004.0 },
			{ label: 'VAT (15%)', value: 5000.0 },
			{ label: 'Non-Taxable Amount', value: 2400.0 }
		],
		totalLabel = 'Total Amount',
		totalValue = '44,404.00'
	} = $props();
</script>

<div class="w-full text-xs" style="color: #262626">
	{#each rows as { label, value, signed, dividerAfter }, i}
		{@const amount = formatSignedMonetaryValue(value)}
		<!-- By default the first row is the base the rest add onto, so it carries
		     no sign; a row can say otherwise with `signed`. -->
		{@const sign = (signed ?? i > 0) ? `${amount.sign} ` : ''}
		<div class="flex justify-between px-2 py-1 text-sm">
			<span class="font-medium">{label}</span>
			<span class="font-medium">{sign}{amount.whole}.{amount.decimal}</span>
		</div>
		{#if dividerAfter}
			<DashedDivider width="300px" marginBottom="4px" marginTop="4px" />
		{/if}
	{/each}

	<DashedDivider width="300px" marginBottom="4px" marginTop="4px" />

	<!-- Total row -->
	<div class="flex justify-between px-2 py-1 text-sm">
		<span class="font-medium">{totalLabel}</span>
		<span class="font-medium">
			{formatAndSplitMonetaryValue(totalValue).whole}.{formatAndSplitMonetaryValue(totalValue)
				.decimal}</span
		>
	</div>

	<DashedDivider width="300px" marginTop="4px" />
</div>
