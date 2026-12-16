<script>
	import { currentBusinessData } from '$lib/stores/globalStore';
	import { toLetterhead } from '$lib/utils/businessLetterhead.js';

	// Each line defaults to the current business's details; pass a value to
	// override it, or '' to leave that line out (reports drop the contact lines).
	const props = $props();

	let letterhead = $derived(toLetterhead($currentBusinessData));
	let companyName = $derived(props.companyName ?? letterhead.companyName);
	let tagline = $derived(props.tagline ?? letterhead.tagline);
	let address = $derived(props.address ?? letterhead.address);
	let phone = $derived(props.phone ?? letterhead.phone);
	let email = $derived(props.email ?? letterhead.email);
	let tin = $derived(props.tin ?? letterhead.tin);
</script>

<div class="text-center">
	<p class="text-lg font-semibold" style="color: #262626">{companyName}</p>

	<div class="mt-0.5 flex flex-col gap-1" style="color: #262626">
		<div class="flex flex-col gap-0.5 text-sm font-normal">
			{#if tagline}<p>{tagline}</p>{/if}
			{#if address}<p>{address}</p>{/if}
		</div>
		{#if phone || email}
			<div class="flex items-center justify-center gap-3">
				{#if phone}<p class="text-base font-medium">Ph: {phone}</p>{/if}
				{#if email}<p class="text-base font-medium">Email: {email}</p>{/if}
			</div>
		{/if}
		{#if tin}<p class="text-base font-medium">TIN No : {tin}</p>{/if}
	</div>
</div>
