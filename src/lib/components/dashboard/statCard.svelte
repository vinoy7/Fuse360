<script>
	import InfoIcon from '$lib/components/icons/common/infoIcon.svelte';
	import HoverTooltip from '$lib/components/common/hoverTooltip.svelte';
	import MoneyValue from './moneyValue.svelte';

	// info: what the figure means, shown on hovering the info icon. No info, no icon.
	// countLabel: PROTO, optional text ahead of the amount ("3 cheques"), split from it by a dot.
	// padding: the card's own padding classes, for a card whose spacing differs.
	let {
		icon: Icon,
		title,
		amount = 0,
		countLabel = '',
		info = '',
		padding = 'px-4 py-[18px]',
		class: className = ''
	} = $props();
</script>

<div class="flex min-w-0 flex-col gap-1 {padding} {className}">
	<div class="flex items-center justify-between gap-2">
		<div class="flex min-w-0 items-center gap-3">
			<Icon class="shrink-0" />
			<span class="truncate text-base text-(--Font-Secondary,#8C8D8F)">{title}</span>
		</div>

		{#if info}
			<HoverTooltip text={info} maxWidth="200px" textAlign="center">
				<InfoIcon size={18} class="shrink-0" />
			</HoverTooltip>
		{/if}
	</div>

	<!-- Value lines up with the title text, past the 20px icon and 12px gap -->
	<div class="flex items-center gap-3 pl-8">
		{#if countLabel}
			<span class="text-2xl font-medium whitespace-nowrap text-(--Font-Primary,#262626)"
				>{countLabel}</span
			>
			<!-- 8px dot in Grey-200 -->
			<span class="size-2 shrink-0 rounded-full bg-(--Grey-200,#D4D4D6)"></span>
		{/if}
		<MoneyValue {amount} animate />
	</div>
</div>
