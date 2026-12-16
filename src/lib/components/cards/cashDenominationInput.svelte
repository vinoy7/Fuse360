<script>
	import {
		denominationImage,
		calculateBreakdownTotal,
		countPieces,
		toMajorUnits,
		DENOMINATION_TYPE
	} from '$lib/utils/constants/CurrencyConstants';
	import { formatAndSplitMonetaryValue } from '$lib/utils/GlobalUtilityFunction';
	import QuantityInput from '$lib/components/inputs/quantityInput.svelte';
	import MultiplyIcon from '$lib/components/icons/payments/multiplyIcon.svelte';

	// Each count input gets `${idPrefix}${rowIndex}` as its id so a caller can
	// send focus into the grid (row 0), and Enter / Arrow keys then walk down the
	// rows; Enter on the last row moves on to nextFieldId when one is given.
	let { currencyConfig, counts = $bindable({}), idPrefix = 'cashDenominationInput', nextFieldId = null } = $props();

	const fieldId = (index) => `${idPrefix}${index}`;

	const pieces = $derived(countPieces(counts, currencyConfig));
	const totalSplit = $derived(
		formatAndSplitMonetaryValue(
			toMajorUnits(calculateBreakdownTotal(counts, currencyConfig), currencyConfig)
		)
	);

	function rowSubtotal(denomination) {
		const count = Number(counts[denomination.value]) || 0;
		return toMajorUnits(denomination.value * count, currencyConfig);
	}
</script>

<div class="flex flex-col gap-3 rounded-lg border border-[#F4F4F5] bg-white p-3">
	{#each currencyConfig.denominations as denomination, index (denomination.value)}
		{@const subtotalSplit = formatAndSplitMonetaryValue(rowSubtotal(denomination))}
		<div class="flex items-center gap-4">
			<div class="flex h-10 w-[74px] shrink-0 items-center justify-center bg-[#EDEDED] p-1">
				{#if denominationImage(denomination, currencyConfig)}
					<img
						src={denominationImage(denomination, currencyConfig)}
						alt={denomination.label}
						class="h-full w-full mix-blend-multiply {denomination.type === DENOMINATION_TYPE.NOTE
							? 'shadow-[0px_1px_2px_0px_#0000003D]'
							: 'object-contain'}"
					/>
				{/if}
			</div>

			<span class="w-10 text-[18px] font-normal text-[#262626]">{denomination.label}</span>
			<MultiplyIcon />

			<QuantityInput
				id={fieldId(index)}
				bind:value={counts[denomination.value]}
				widthClass="w-20"
				upFieldId={index > 0 ? fieldId(index - 1) : null}
				nextFieldId={index < currencyConfig.denominations.length - 1 ? fieldId(index + 1) : nextFieldId}
			/>

			<span class="text-[18px] font-normal text-[#262626]">=</span>

			<span class="ml-auto whitespace-nowrap text-right">
				<span class="text-[18px] font-medium text-[#262626]">{subtotalSplit.whole}.</span
				><span class="text-[16px] font-medium text-[#262626]">{subtotalSplit.decimal}</span>
			</span>
		</div>
	{/each}

	<div class="h-px w-full bg-[#EDEDED]"></div>

	<div class="flex items-center justify-between">
		<span class="text-[18px] font-normal text-[#8C8D8F]">{pieces.notes} Notes, {pieces.coins} Coins</span>
		<span class="whitespace-nowrap text-right">
			<span class="text-[18px] font-medium text-[#262626]">{currencyConfig.symbol} {totalSplit.whole}.</span
			><span class="text-[16px] font-medium text-[#262626]">{totalSplit.decimal}</span>
		</span>
	</div>
</div>
