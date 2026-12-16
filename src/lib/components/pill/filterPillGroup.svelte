<script>
	import FilterPill from './filterPill.svelte';
	import PrimaryButton from '$lib/components/buttons/primaryButton.svelte';

	let { filters = [], onClearAll = () => {}, showClearAll = true } = $props();
</script>

{#if filters.length}
	<div class="flex flex-wrap items-center gap-2">
		{#each filters as filter (filter.key ?? filter.label)}
			<FilterPill
				label={filter.label}
				onRemove={filter.onRemove}
				tooltipItems={filter.tooltipItems}
				tooltipText={filter.tooltipText}
			/>
		{/each}

		{#if showClearAll}
			<PrimaryButton buttonType="tertiary" buttonTitle="Clear All" handleButtonClick={onClearAll} />
		{/if}
	</div>
{/if}
