<script>
	import { formatAndSplitMonetaryValue } from '$lib/utils/GlobalUtilityFunction';
	import DashedDivider from './dashedDivider.svelte';

	let {
		qtyHeader = 'Qty. Ordered',
		columns = [
			{ key: 'name', label: 'Item Name', align: 'left' },
			{ key: 'package', label: 'Package', align: 'left' },
			{ key: 'qty', label: 'Qty. Ordered', align: 'left' },
			{ key: 'price', label: 'Price (SR)', align: 'right' },
			{ key: 'amount', label: 'Amount (SR)', align: 'right' }
		],
		rows = [
			{
				name: 'PET Cocoktail 50cl',
				package: '50cl x 6',
				qty: 10,
				price: '500.00',
				amount: '5,000.00'
			},
			{
				name: 'PET Cocoktail 90cl',
				package: '90cl x 6',
				qty: 10,
				price: '1,000.00',
				amount: '10,000.00'
			},
			{
				name: 'Red Bull Coconut Edition Energy Drink',
				package: '335 ml x 24',
				qty: 20,
				price: '600.02',
				amount: '12,004.00'
			},
			{
				name: 'Soda 50cl PET',
				package: '50cl x 10',
				qty: 20,
				price: '500.00',
				amount: '10,000.00'
			},
			{
				name: 'Plastic Crates + Bottles',
				package: '1Pcs x 10',
				qty: 60,
				price: '120.00',
				amount: '7,200.00'
			},
			{
				name: 'Plastic Crates + Bottles Returned',
				package: '1Pcs x 5',
				qty: 4,
				price: '120.00',
				amount: '- 4,800.00'
			}
		],
		gridCols = '320fr 140fr 120fr 140fr 160fr',
		isVendorReport = false,
		vendorName = '',
		vendorArea = '',
		openingBalance = '0.00',
		closingBalance = '0.00',
		totalLabelColumn = 'name',
		totals = {},
		showTotals = true
	} = $props();
	let displayColumns = $derived(
		columns.map(col =>
			col.key === 'qty' ? { ...col, label: qtyHeader } : col
		)
	);

	const alignClass = {
		left: 'text-left',
		center: 'text-center',
		right: 'text-right'
	};
</script>

<div class="w-full" style="color:#262626">
	{#if isVendorReport}
		<!-- items-end keeps Opening Balance on the Area line (the last line on the left). -->
		<div class="mb-2 flex items-end justify-between">
			<div class="flex flex-col gap-0.5">
				{#if vendorName}
					<span class="text-sm"><span class="font-medium">Vendor:</span> {vendorName}</span>
				{/if}
				{#if vendorArea}
					<span class="text-sm"><span class="font-medium">Area:</span> {vendorArea}</span>
				{/if}
			</div>
			<div style="display:inline-flex; align-items:center; gap:12px;">
				<span class="text-sm font-medium">Opening Balance:</span>
				<span class="text-sm font-normal">
					{formatAndSplitMonetaryValue(openingBalance).whole}.{formatAndSplitMonetaryValue(
						openingBalance
					).decimal}</span
				>
			</div>
		</div>
	{/if}

	<DashedDivider marginTop="16px" marginBottom="" />

	<div class="grid py-2" style="grid-template-columns: {gridCols}">
		{#each displayColumns as col}
			<span class="min-w-0 {col.key === 'qty' ? 'pr-3' : 'pr-2'} pl-2 text-sm font-medium {alignClass[col.align ?? 'left']}">
				{col.label}
			</span>
		{/each}
	</div>

	<DashedDivider marginTop="" marginBottom="" />

	{#each rows as row}
		<div class="grid pt-1" style="grid-template-columns: {gridCols}">
			{#each displayColumns as col}
				<span
					class="min-w-0 py-1 {col.key === 'qty' ? 'pr-3' : 'pr-2'} pl-2 text-sm font-normal {alignClass[col.align ?? 'left']} {col.key === 'name' ? 'truncate block' : ''} {isVendorReport && col.key === 'date' ? 'whitespace-nowrap' : ''}"
					title={col.key === 'name' ? String(row[col.key] ?? '') : undefined}
				>
					{#if col.key === 'price' || col.key === 'amount'}
						{formatAndSplitMonetaryValue(row[col.key]).whole}.{formatAndSplitMonetaryValue(
							row[col.key]
						).decimal}
					{:else if col.key === 'debit' || col.key === 'credit'}
						{#if row[col.key] !== undefined && row[col.key] !== null && row[col.key] !== ''}
							{formatAndSplitMonetaryValue(row[col.key]).whole}.{formatAndSplitMonetaryValue(
								row[col.key]
							).decimal}
						{/if}
					{:else}
						{row[col.key]}
					{/if}
				</span>
			{/each}
		</div>
	{/each}

	{#if showTotals}
		<DashedDivider marginTop="0px" marginBottom="0px" />
		<div
			class="grid items-center"
			style="grid-template-columns: {gridCols}; height: 44px; max-height: 44px; padding: 7px 0;"
		>
			{#each displayColumns as col}
				{#if col.key === totalLabelColumn}
					<span class="min-w-0 pl-2 font-normal {alignClass[col.align ?? 'left']}">Total</span>
				{:else if totals[col.key] !== undefined}
					<span class="min-w-0 {col.key === 'qty' ? 'pr-3' : 'pr-2'} pl-2 font-medium {alignClass[col.align ?? 'left']}">
						{#if col.key === 'price' || col.key === 'amount' || col.key === 'debit' || col.key === 'credit'}
							{formatAndSplitMonetaryValue(totals[col.key]).whole}.{formatAndSplitMonetaryValue(totals[col.key]).decimal}
						{:else}
							{totals[col.key]}
						{/if}
					</span>
				{:else}
					<span class="min-w-0"></span>
				{/if}
			{/each}
		</div>
		<DashedDivider marginTop="0px" marginBottom="0px" />
	{/if}

	{#if isVendorReport}
		<div style="margin-top:20px;" class="flex justify-end">
			<div style="display:inline-flex; align-items:center; gap:12px;">
				<span class="text-sm font-medium">Closing Balance:</span>
				<span class="text-sm font-normal">
					{formatAndSplitMonetaryValue(closingBalance).whole}.{formatAndSplitMonetaryValue(
						closingBalance
					).decimal}</span
				>
			</div>
		</div>
	{/if}
</div>
