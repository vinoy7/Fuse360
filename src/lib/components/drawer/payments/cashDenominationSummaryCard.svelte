<script>
	import { DENOMINATION_TYPE } from '$lib/utils/constants/CurrencyConstants';
	import { formatAndSplitMonetaryValue } from '$lib/utils/GlobalUtilityFunction';
	import MultiplyIcon from '$lib/components/icons/payments/multiplyIcon.svelte';

	let { record } = $props();

	let totalSplit = $derived(record ? formatAndSplitMonetaryValue(record.amount) : null);
</script>

{#if record}
	<div class="flex flex-col gap-4 rounded-xl border border-[#F4F4F5] bg-white p-4">
		{#each record.rows as row (row.value)}
			{@const subtotalSplit = formatAndSplitMonetaryValue(row.subtotalMinorUnits / record.minorUnitsPerMajor)}
			<div class="flex items-center gap-4">
				<div class="flex h-10 w-[74px] shrink-0 items-center justify-center  bg-[#EDEDED] p-1">
					{#if row.image}
						<img
							src={row.image}
							alt={row.label}
							class="h-full w-full object-contain {row.type === DENOMINATION_TYPE.NOTE
								? 'shadow-[0px_1px_2px_0px_#0000003D]'
								: ''}"
						/>
					{/if}
				</div>

				<span class="w-10 text-[18px] font-normal text-[#262626]">{row.label}</span>
				<MultiplyIcon />
				<span class="text-[18px] font-normal text-[#262626]">{row.count}</span>
				<span class="text-[18px] font-normal text-[#262626]">=</span>

				<span class="ml-auto whitespace-nowrap text-right">
					<span class="text-[18px] font-medium text-[#262626]">{subtotalSplit.whole}.</span
					><span class="text-[16px] font-medium text-[#262626]">{subtotalSplit.decimal}</span>
				</span>
			</div>
		{/each}

		<div class="h-px w-full bg-[#EDEDED]"></div>

		<div class="flex items-center justify-between">
			<span class="text-[18px] font-normal text-[#8C8D8F]">{record.noteCount} Notes, {record.coinCount} coins</span>
			<span class="whitespace-nowrap text-right">
				<span class="text-[18px] font-medium text-[#262626]">{record.symbol} {totalSplit.whole}.</span
				><span class="text-[16px] font-medium text-[#262626]">{totalSplit.decimal}</span>
			</span>
		</div>
	</div>
{/if}
