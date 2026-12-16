<script>
	import { formatAndSplitMonetaryValue, getVendorLogo } from '$lib/utils/GlobalUtilityFunction';

	let { vendorName = '-', area = '-', amount = 0 } = $props();

	let amountSplit = $derived(formatAndSplitMonetaryValue(amount || 0));

	// The vendor's location, matching the header on the Review step. A walk-in
	// cash sale has no area on file, so this can legitimately be empty.
	let subtitle = $derived(area && area !== '-' ? area : '');
</script>

<div
	class="flex w-full items-center justify-between gap-4 bg-white"
	style="border-radius:12px;border-width:1px;border-style:solid;border-color:#F4F4F5;padding:16px;"
>
	<div class="flex min-w-0 items-center gap-3">
		<img
			src={getVendorLogo(vendorName)}
			alt={vendorName}
			class="h-10 w-10 shrink-0 rounded-full object-cover"
		/>

		<div class="flex min-w-0 flex-col" style="gap:2px;">
			<span
				class="truncate text-[#262626]"
				style="font-weight:500;font-size:16px;"
				title={vendorName}
			>
				{vendorName}
			</span>

			{#if subtitle}
				<span class="truncate text-[#8C8D8F]" style="font-weight:400;font-size:14px;">
					{subtitle}
				</span>
			{/if}
		</div>
	</div>

	<div class="flex shrink-0 items-baseline text-[#262626]">
		<span style="font-weight:600;font-size:24px;">SR {amountSplit.whole}.</span><span
			style="font-weight:600;font-size:18px;">{amountSplit.decimal}</span
		>
	</div>
</div>
