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
		padding = 'px-4 py-3',
		class: className = ''
	} = $props();
</script>

<!-- Figma Visual-Design 8366:13922: own bordered card, 32px icon on top, title, then value -->
<div
	class="flex min-w-0 flex-col justify-center gap-7 rounded-lg border border-(--Grey-75,#EDEDED) bg-white {padding} {className}"
>
	<div class="flex items-start justify-between gap-2">
		<Icon size={32} class="shrink-0" />

		{#if info}
			<HoverTooltip text={info} maxWidth="200px" textAlign="center">
				<InfoIcon size={18} class="shrink-0" />
			</HoverTooltip>
		{/if}
	</div>

	<div class="flex min-w-0 flex-col gap-0.5">
		<span class="truncate text-sm leading-5 text-(--Font-Secondary,#8C8D8F)">{title}</span>
		<div class="flex items-center gap-3">
			{#if countLabel}
				<span class="text-xl font-medium whitespace-nowrap text-(--Font-Primary,#262626)"
					>{countLabel}</span
				>
				<!-- 6px dot in Grey-200 -->
				<span class="size-1.5 shrink-0 rounded-full bg-(--Grey-200,#D4D4D6)"></span>
			{/if}
			<MoneyValue {amount} animate wholeClass="text-xl" decimalClass="text-sm" />
		</div>
	</div>
</div>
