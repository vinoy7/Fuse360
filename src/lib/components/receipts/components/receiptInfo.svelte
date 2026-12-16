<script>
	let {
		leftRows = [
			{ label: 'Vendor', value: 'Atlas Digital Systems' },
			{ label: 'Area', value: 'Mahe' },
			{ label: 'Order Type', value: 'Delivery / Cash Sales' }
		],
		rightRows = [
			{ label: 'Invoice No.', value: '987661' },
			{ label: 'Invoice Date', value: 'Dec 18, 2025' },
			{ label: 'Invoice Due Date', value: 'Dec 24, 2025' }
		],
		splitMode = false 
	} = $props();
</script>

{#if splitMode}
<!-- One line per row rather than two columns, so a value that wraps (a list of
     invoice numbers) pushes the rows below it down instead of drifting out of
     line with its label. Only the payment receipt uses this mode, and it reads
     the same list for both sides. -->
<div class="flex flex-col gap-6 text-sm px-1.5" style="color: #262626">
	{#each leftRows as { label, value }}
		<div class="flex items-start justify-between gap-6">
			<span class="font-normal whitespace-nowrap">{label}</span>
			<span class="font-medium text-right max-w-[60%] break-words">{value}</span>
		</div>
	{/each}
</div>
{:else}
<div class="flex justify-between text-sm px-1.5" style="color: #262626">
	<div class="flex flex-col gap-1">
		{#each leftRows as { label, value }}
			<p>
				<span class="font-normal">{label}</span>
				: <span class="font-medium">{value}</span>
			</p>
		{/each}
	</div>

	<div class="flex flex-col gap-1 text-left">
		{#each rightRows as { label, value }}
			<p>
				<span class="font-normal">{label}:</span>
				<span class="font-medium">{value}</span>
			</p>
		{/each}
	</div>
</div>
{/if}
