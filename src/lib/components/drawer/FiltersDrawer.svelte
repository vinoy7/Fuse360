<script>
	import PrimaryButton from '$lib/components/buttons/primaryButton.svelte';
	import CloseCross from '$lib/components/buttons/closeCross.svelte';
	import { fade, fly } from 'svelte/transition';
	import MCQInput from '../inputs/MCQInput.svelte';
	import DateRangeInput from '../inputs/DateRangeInput.svelte';
	import { showToast } from '$lib/stores/globalStore';

	let { sections = [], values: initialValues = {}, onApply, onClose } = $props();

	// Local draft, seeded from the currently-applied filters. Nothing here
	// reaches the parent (and therefore nothing re-filters the table) until
	// Apply is clicked.
	let draftValues = $state({ ...initialValues });

	function countValue(v) {
		if (Array.isArray(v)) return v.length;
		if (v && typeof v === 'object') return v.startDate || v.endDate ? 1 : 0;
		return v ? 1 : 0;
	}

	let selectedCount = $derived(
		Object.values(draftValues).reduce((count, v) => count + countValue(v), 0)
	);

	function setSectionValue(key, next) {
		draftValues = { ...draftValues, [key]: next };
	}

	function clearAll() {
		draftValues = {};
	}

	function apply() {
		if (selectedCount === 0) {
			showToast('No filters selected. Select at least one filter to apply.', 'error',true);
			return;
		}
		onApply?.(draftValues);
	}
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div transition:fade={{ duration: 200 }} class="modal-overlay fixed inset-0 z-40" onclick={onClose}>
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="fixed top-4 right-4 bottom-4 z-50 w-full max-w-[532px] overflow-y-auto rounded-2xl"
		transition:fly={{ duration: 300, x: '100%' }}
		onclick={(e) => e.stopPropagation()}
	>
		<div class="flex h-full flex-col bg-(--Grey-25) shadow-xl">
			<div
				class="relative z-10 flex shrink-0 items-center justify-between bg-white p-4 shadow-[0_2px_8px_0_rgba(0,0,0,0.04)]"
			>
				<h2 class="text-xl font-medium text-(--Font-Primary)">Filters</h2>

				<CloseCross closeForm={onClose} />
			</div>

			<div class="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
				{#each sections as section (section.key)}
					{#if section.type === 'checkbox-list'}
						<MCQInput
							title={section.label}
							options={section.options}
							selected={draftValues[section.key] ?? []}
							collapsedCount={section.collapsedCount}
							onChange={(next) => setSectionValue(section.key, next)}
						/>
					{:else if section.type === 'date-range'}
						<DateRangeInput
							title={section.label}
							startDate={draftValues[section.key]?.startDate ?? null}
							endDate={draftValues[section.key]?.endDate ?? null}
							onChange={(next) => setSectionValue(section.key, next)}
						/>
					{/if}
				{/each}
			</div>

			<div
				class="z-20 flex h-18 shrink-0 items-center justify-between bg-white px-4 shadow-[0_-4px_6px_0_rgba(0,0,0,0.03)]"
			>
				<h2 class="text-base text-(--Font-Primary)">{selectedCount} selected</h2>
				<div class="flex items-center justify-end gap-3">
					{#if selectedCount > 0}
						<PrimaryButton
							buttonTitle="Clear All"
							handleButtonClick={clearAll}
							buttonType="secondary"
							buttonWidth="100px"
							buttonHeight="40px"
							buttonPaddingY="10px"
							buttonPaddingX="16px"
						/>
					{/if}
					<PrimaryButton
						buttonTitle="Apply"
						buttonWidth="100px"
						handleButtonClick={apply}
						buttonHeight="40px"
						buttonPaddingY="10px"
						buttonPaddingX="16px"
						buttonDisabled={selectedCount === 0}
					/>
				</div>
			</div>
		</div>
	</div>
</div>
