<script>
	// Export cheques: same shell and inputs as FiltersDrawer, with the report
	// options the cheque report needs (date type, date range, statuses).
	import PrimaryButton from '$lib/components/buttons/primaryButton.svelte';
	import CloseCross from '$lib/components/buttons/closeCross.svelte';
	import { fade, fly } from 'svelte/transition';
	import MCQInput from '../inputs/MCQInput.svelte';
	import DateRangeInput from '../inputs/DateRangeInput.svelte';
	import RadioGroup from '../buttons/radioGroup.svelte';
	import { showToast } from '$lib/stores/globalStore';
	import {
		CHEQUE_STATUSES,
		filterChequesForExport,
		buildChequeReportCsv
	} from '$lib/services/chequeService';

	let { cheques = [], onClose } = $props();

	const dateTypeOptions = [
		{ label: 'Cheque Date', value: 'chequeDate' },
		{ label: 'Payment Received Date', value: 'receivedDate' }
	];
	const statusOptions = CHEQUE_STATUSES.map((s) => ({ label: s, value: s }));

	let dateType = $state('chequeDate');
	let dateRange = $state({ startDate: null, endDate: null });
	let statuses = $state([...CHEQUE_STATUSES]);
	let isExporting = $state(false);

	let matching = $derived(
		filterChequesForExport(cheques, { dateType, ...dateRange, statuses })
	);
	let canExport = $derived(statuses.length > 0 && matching.length > 0);

	const fileDate = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);

	async function exportReport() {
		if (!canExport) return;
		isExporting = true;
		await new Promise((resolve) => setTimeout(resolve, 600));

		const range = dateRange.startDate
			? `_${fileDate(dateRange.startDate)}_to_${fileDate(dateRange.endDate ?? dateRange.startDate)}`
			: '';
		const link = document.createElement('a');
		link.href = URL.createObjectURL(new Blob([buildChequeReportCsv(matching)], { type: 'text/csv' }));
		link.download = `Cheque_Report${range}.csv`;
		link.click();
		URL.revokeObjectURL(link.href);

		isExporting = false;
		showToast('Cheque report downloaded', 'success', true);
		onClose?.();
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
				<h2 class="text-xl font-medium text-(--Font-Primary)">Export Cheques</h2>
				<CloseCross closeForm={onClose} />
			</div>

			<div class="flex flex-1 flex-col gap-3 overflow-y-auto p-4">
				<div class="flex w-full flex-col gap-3 rounded-xl border border-(--Grey-50) bg-white p-4">
					<h1 class="text-base font-semibold text-(--Font-Primary)">Date Type</h1>
					<RadioGroup name="chequeExportDateType" options={dateTypeOptions} bind:value={dateType} />
				</div>

				<DateRangeInput
					title="Date Range"
					startDate={dateRange.startDate}
					endDate={dateRange.endDate}
					onChange={(next) => (dateRange = next)}
				/>

				<MCQInput
					title="Cheque Status"
					options={statusOptions}
					selected={statuses}
					onChange={(next) => (statuses = next)}
				/>
			</div>

			<div
				class="z-20 flex h-18 shrink-0 items-center justify-between bg-white px-4 shadow-[0_-4px_6px_0_rgba(0,0,0,0.03)]"
			>
				<h2 class="text-base text-(--Font-Primary)">
					{matching.length} {matching.length === 1 ? 'cheque' : 'cheques'}
				</h2>
				<div class="flex items-center justify-end gap-3">
					<PrimaryButton
						buttonTitle="Cancel"
						handleButtonClick={onClose}
						buttonType="secondary"
						buttonWidth="100px"
						buttonHeight="40px"
						buttonPaddingY="10px"
						buttonPaddingX="16px"
					/>
					<PrimaryButton
						buttonTitle="Export"
						buttonWidth="100px"
						handleButtonClick={exportReport}
						buttonHeight="40px"
						buttonPaddingY="10px"
						buttonPaddingX="16px"
						buttonDisabled={!canExport}
						showSpinner={isExporting}
					/>
				</div>
			</div>
		</div>
	</div>
</div>
