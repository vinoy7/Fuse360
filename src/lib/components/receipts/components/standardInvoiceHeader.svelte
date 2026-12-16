<script>
	import { currentBusinessData } from '$lib/stores/globalStore';
	// `title` replaces the invoice number with a plain heading ("VAT Report").
	const { id = '', title = '', rows = [], business = null } = $props();

	let biz = $derived(business ?? $currentBusinessData ?? {});
	// "+2482590082" → "+248 2590082".
	let bizPhone = $derived(biz.phone ? String(biz.phone).trim().replace(/^\+248\s*/, '+248 ') : '');
	let bizRegNo = $derived(biz.tax_id || biz.registration_number || '');

	// "INV-MF-26-00001" → light "INV-MF-26-" + bold "00001".
	let idPrefix = $derived.by(() => {
		const value = String(id ?? '');
		const cut = value.lastIndexOf('-');
		return cut === -1 ? '' : value.slice(0, cut + 1);
	});
	let idNumber = $derived(String(id ?? '').slice(idPrefix.length));
</script>

<div class="flex justify-between gap-6 border-b border-[#EDEDED] pb-2 text-[#262626]">
	<div class="flex shrink-0 flex-col justify-between">
		{#if title}
			<p class="text-[18px] leading-7 font-semibold">{title}</p>
		{:else}
			<p class="text-[20px] leading-7">
				<span class="font-normal">{idPrefix}</span><span class="font-semibold">{idNumber}</span>
			</p>
		{/if}
		<div class="flex flex-col text-[12px] leading-[18px]">
			{#each rows as row}
				<p>
					<span class="text-[#8C8D8F]">{row.label} :</span>
					{row.value}
				</p>
			{/each}
		</div>
	</div>
	<div class="flex max-w-[62%] min-w-0 flex-col text-[12px] leading-[18px] wrap-break-word">
		<p class="text-[14px] font-semibold">{biz.name ?? ''}</p>
		{#if biz.address}<p>{biz.address}</p>{/if}
		{#if bizPhone}<p>{bizPhone}</p>{/if}
		{#if biz.email}<p>{biz.email}</p>{/if}
		{#if bizRegNo}<p>TIN : {bizRegNo}</p>{/if}
	</div>
</div>
