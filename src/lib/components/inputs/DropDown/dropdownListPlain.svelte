<script>
	import CheckBox from '$lib/components/buttons/checkBox.svelte';
	import CheckIcon from '$lib/components/icons/common/checkIcon.svelte';
	import AutomationLinkIcon from '$lib/components/icons/settings/automationLinkIcon.svelte';
	import TooltipComponent from '$lib/components/common/tooltipComponent.svelte';

	let {
		title = 'Title',
		hasCheckbox = false,
		isSelected = false,
		isIndeterminate = false,
		handleClick,
		automationExists = false,
		automationCategoryName = null,
		isDisabled = false
	} = $props();

	let iconEl = $state(null);
	let showTooltip = $state(false);
	let tooltipTop = $state(0);
	let tooltipLeft = $state(0);

	function handleIconEnter() {
		if (!iconEl) return;
		const rect = iconEl.getBoundingClientRect();
		tooltipTop = rect.bottom + 8;
		tooltipLeft = rect.left + rect.width / 2;
		showTooltip = true;
	}

	function handleIconLeave() {
		showTooltip = false;
	}

	function portal(node) {
		document.body.appendChild(node);
		return {
			destroy() {
				node.parentNode?.removeChild(node);
			}
		};
	}
</script>

{#if hasCheckbox}
	<button
		onclick={(e) => {
			e.stopPropagation();
			handleClick();
		}}
		class="group flex w-full items-center gap-1.5 rounded-lg p-2 duration-100"
	>
		<CheckBox isChecked={isSelected} dashBox={isIndeterminate} />
		<p class="text-sm">{title}</p>
	</button>
{:else}
	<button
		onclick={handleClick}
		disabled={isDisabled}
		class="flex w-full items-center justify-between gap-1.5 rounded-lg px-2 py-2.5 duration-100 {isDisabled
			? 'cursor-not-allowed text-[#C1C1C3]'
			: 'hover:bg-[#F3F0FF]'}"
	>
		<p class="text-sm {isDisabled ? 'text-[#C1C1C3]' : ''}">{title}</p>
		{#if isSelected}
			<CheckIcon size={20} />
		{/if}
		{#if automationExists}
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<span
				bind:this={iconEl}
				class="flex items-center justify-center"
				onmouseenter={handleIconEnter}
				onmouseleave={handleIconLeave}
			>
				<AutomationLinkIcon />
			</span>
		{/if}
	</button>
	{#if automationExists && showTooltip}
		<div
			use:portal
			class="pointer-events-none fixed z-9999"
			style="top: {tooltipTop}px; left: {tooltipLeft}px; transform: translateX(-50%);"
		>
			<TooltipComponent textContent={`Linked to ${automationCategoryName}`} />
		</div>
	{/if}
{/if}
