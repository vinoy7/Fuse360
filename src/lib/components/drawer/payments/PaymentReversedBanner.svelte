<script>
	import PrimaryButton from '$lib/components/buttons/primaryButton.svelte';

	// Why the payment was undone, which decides the wording:
	//   'credit_note'  a cash refund undone because its credit note was deleted
	//   'order'        a cash sale's payment undone because the order was cancelled
	//   null           a payment a user chose to reverse directly
	let {
		reversedAt = null,
		reversedBy = null,
		onViewDetails = null,
		reversalCause = null
	} = $props();

	const HEADINGS = {
		credit_note: 'Payment has been reversed due to Credit Note Cancellation',
		order: 'Payment has been reversed due to Order Cancellation'
	};

	let heading = $derived(HEADINGS[reversalCause] ?? 'Payment has been reversed');
</script>

<!-- Amber for every reversal, whatever caused it. -->
<div class="flex w-full flex-col gap-3 rounded-xl border border-[#E07509] bg-[#FFFCF7] p-4">
	<div class="flex flex-col gap-1">
		<h1 class="text-base font-medium text-[#262626]">{heading}</h1>
		<h3 class="text-base font-normal text-[#8C8D8F]">
			{#if reversedAt && reversedBy}
				This payment was reversed on {reversedAt}, by {reversedBy}
			{:else if reversedAt}
				This payment was reversed on {reversedAt}
			{:else}
				This payment has been reversed
			{/if}
		</h3>
	</div>
	{#if onViewDetails}
		<div>
			<PrimaryButton
				handleButtonClick={onViewDetails}
				buttonTitle="View Reversal Details"
				buttonType="tertiary"
			/>
		</div>
	{/if}
</div>
