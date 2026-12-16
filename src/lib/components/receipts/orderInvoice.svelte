<script>
	// Renders the order invoice in the template chosen for the business
	// (Settings > invoice_template). STANDARD_TEMPLATE_1 (the default) is the
	// newer sales invoice; STANDARD_TEMPLATE_2 is the original invoice.svelte.
	import { businessSettings } from '$lib/stores/globalStore';
	import { INVOICE_TEMPLATES } from '$lib/utils/constants/businessSettings.js';
	import { ORDER_TYPE } from '$lib/utils/constants';
	import StandardTemplate1 from './standardInvoice1.svelte';
	import StandardTemplate2 from './invoice.svelte';

	const TEMPLATE_COMPONENTS = {
		[INVOICE_TEMPLATES.STANDARD_TEMPLATE_1]: StandardTemplate1,
		[INVOICE_TEMPLATES.STANDARD_TEMPLATE_2]: StandardTemplate2
	};

	// Template 1 covers sales invoices and Return Items credit notes; proformas
	// keep Template 2's layout. Crate collections don't come through here — the
	// invoice page picks their template itself.
	const TEMPLATE_1_ORDER_TYPES = [ORDER_TYPE.DELIVERY, ORDER_TYPE.CASH_SALES, ORDER_TYPE.CREDIT_NOTE];

	const props = $props();

	let Template = $derived.by(() => {
		const template = $businessSettings.invoice_template ?? INVOICE_TEMPLATES.STANDARD_TEMPLATE_1;
		const Component = TEMPLATE_COMPONENTS[template] ?? StandardTemplate1;
		if (
			Component === StandardTemplate1 &&
			!TEMPLATE_1_ORDER_TYPES.includes(props.orderDetails?.orderType)
		) {
			return StandardTemplate2;
		}
		return Component;
	});
</script>

<Template {...props} />
