<script>
	import CrossIcon from '$lib/components/icons/common/crossIcon.svelte';
	import TooltipComponent from '$lib/components/common/tooltipComponent.svelte';

	let {
		label = '',
		onRemove = () => {},
		tooltipItems = null,
		tooltipText = null,
		showTooltip = true,
		ariaLabel = null
	} = $props();

	let isPillHovered = $state(false);
	let isCrossHovered = $state(false);
	const tooltipContent = $derived(tooltipItems?.length ? tooltipItems.join('<br/>') : tooltipText);
	const hasTooltip = $derived(showTooltip && !!tooltipContent);
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="relative inline-flex items-center gap-1 cursor-default  rounded-lg py-1 pr-1 pl-2 transition-colors duration-150 {isPillHovered &&
	!isCrossHovered
		? 'bg-[#EBE5FF]'
		: 'bg-[#F3F0FF]'}"
	onmouseenter={() => (isPillHovered = true)}
	onmouseleave={() => (isPillHovered = false)}
>
	<span class="text-base font-normal whitespace-nowrap text-[#623CEA]">{label}</span>

	<button
		type="button"
		onclick={onRemove}
		onmouseenter={() => (isCrossHovered = true)}
		onmouseleave={() => (isCrossHovered = false)}
		aria-label={ariaLabel ?? `Remove ${label} filter`}
		class="flex h-6 w-6 items-center justify-center rounded transition-colors duration-150 {isCrossHovered
			? 'bg-[#E7E0FF]'
			: ''}"
	>
		<CrossIcon size={16} color="#623CEA" />
	</button>

	{#if hasTooltip && isPillHovered && !isCrossHovered}
		<div class="absolute top-full left-0 z-50 mt-1.5 whitespace-nowrap">
			<TooltipComponent textContent={tooltipContent} htmlContent={true} />
		</div>
	{/if}
</div>
