<script>
	import PageLayout from '$lib/components/layouts/pageLayout.svelte';
	import AnimatedTabs from '$lib/components/Tabs/animatedTabs.svelte';
	import PrimaryButton from '$lib/components/buttons/primaryButton.svelte';
	import PaymentsTable from '$lib/components/tables/payments/paymentsTable.svelte';
	import RecordPayment from '../recordPayment/recordPayment.svelte';
	import RecordCashSalesPayment from '../recordPayment/recordCashSalesPayment.svelte';
	import { currentBusinessData, showToast } from '$lib/stores/globalStore';
	import { getPaymentsByType } from '$lib/services/paymentService';
	import { onChequesChanged } from '$lib/mock/chequeData';
	import SearchBar from '$lib/components/common/searchBar.svelte';
	import IconButton from '$lib/components/buttons/iconButton.svelte';
	import FiltersDrawer from '$lib/components/drawer/FiltersDrawer.svelte';
	import FilterPillGroup from '$lib/components/pill/filterPillGroup.svelte';
	import { buildPaymentFilterSections, applyPaymentFilters } from './paymentFilters.js';
	import { buildFilterPills } from '$lib/utils/filterPills.js';
	import { matchesAnySearch } from '$lib/utils/searchUtils.js';
	import { base } from '$app/paths';

	const tabs = ['Delivery', 'Cash Sales'];
	const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

	let activeTab = $state(tabs[0]);
	let showRecordPaymentForm = $state(false);
	// The unpaid cash sale currently being settled full-screen, if any.
	let recordingCashSalePayment = $state(null);
	let isLoading = $state(false);
	let isFiltering = $state(false);
	let deliveryPayments = $state([]);
	let cashSalesPayments = $state([]);
	let businessId = $state(null);
	let highlightedPaymentId = $state(null);
	let pendingHighlightId = $state(null);
	let searchQuery = $state('');
	let isSearching = $state(false);
	let filteredTabData = $state([]);

	let isFiltersOpen = $state(false);
	let filterSections = $state([]);
	let filterValues = $state({});

	let activeFilterPills = $derived(
		buildFilterPills(filterSections, filterValues).map((pill) => ({
			...pill,
			onRemove: () => handleRemoveFilter(pill.key)
		}))
	);

	function handlePaymentCreated(newId) {
		if (newId) {
			pendingHighlightId = newId;
		}
		loadPayments();
	}

	// A skipped cash sale was just settled from the drawer. Unlike the Delivery
	// record form there is no full-screen close to hang the highlight off, so it
	// runs here directly once the reloaded row is on screen.
	async function handlePaymentRecorded(paymentId) {
		await loadPayments();
		if (!paymentId) return;
		highlightedPaymentId = paymentId;
		setTimeout(() => {
			highlightedPaymentId = null;
		}, 1200);
	}

	function handleOpenFilters() {
		isFiltersOpen = true;
	}

	function handleCloseFilters() {
		isFiltersOpen = false;
	}

	async function applyFilterChange(nextValues) {
		filterValues = nextValues;
		isFiltering = true;
		await wait(350);
		isFiltering = false;
	}

	function handleApplyFilters(values) {
		isFiltersOpen = false;
		applyFilterChange(values);
	}

	function handleRemoveFilter(key) {
		applyFilterChange({ ...filterValues, [key]: Array.isArray(filterValues[key]) ? [] : null });
	}

	function handleClearAllFilters() {
		applyFilterChange({});
	}

	$effect(() => {
		businessId = $currentBusinessData?.id;
		if (businessId) {
			loadPayments();
		}
	});

	$effect(() => {
		if (businessId && activeTab) {
			loadPayments();
			searchQuery = '';
			filterValues = {};
			buildPaymentFilterSections(businessId, activeTab).then((sections) => (filterSections = sections));
		}
	});

	// PROTO: the Cheque Management tab cleared or returned a cheque.
	$effect(() => onChequesChanged(() => loadPayments({ silent: true })));

	async function loadPayments({ silent = false } = {}) {
		if (!businessId) return;

		try {
			if (!silent) isLoading = true;
			const payments = await getPaymentsByType(businessId, activeTab);

			if (activeTab === 'Delivery') {
				deliveryPayments = payments;
			} else {
				cashSalesPayments = payments;
			}
		} catch (error) {
			console.error('Error:', error);
			showToast('Failed to load payments', 'error');
		} finally {
			isLoading = false;
		}
	}

	function handleCloseRecordForm() {
		showRecordPaymentForm = false;

		if (pendingHighlightId) {
			highlightedPaymentId = pendingHighlightId;
			pendingHighlightId = null;

			setTimeout(() => {
				highlightedPaymentId = null;
			}, 1200);
		}
	}

	// Cheque management lives on its own standalone page, opened in a new tab.
	function openCheques() {
		window.open(`${base}/cheques`, '_blank', 'noopener');
	}

	let currentTabData = $derived(activeTab === 'Delivery' ? deliveryPayments : cashSalesPayments);

	$effect(() => {
		const sourceData = applyPaymentFilters(currentTabData, filterValues);
		if (isLoading) return;

		if (searchQuery.trim() === '') {
			filteredTabData = sourceData;
			isSearching = false;
			return;
		}
		isSearching = true;

		const searchTimeout = setTimeout(() => {
			filteredTabData = sourceData.filter((item) =>
				matchesAnySearch(searchQuery, item.vendor, item.displayAmount ?? item.amount)
			);
			isSearching = false;
		}, 400);

		return () => clearTimeout(searchTimeout);
	});
</script>

<PageLayout title="Payments">
	{#snippet headerActions()}
		<PrimaryButton
			buttonType="tertiary"
			buttonTitle="View Cheques"
			buttonHeight="28px"
			buttonPaddingX="6px"
			buttonPaddingY="4px"
			handleButtonClick={openCheques}
		/>
	{/snippet}
	<div class="relative flex h-full w-full flex-col gap-3">
		<div class="flex h-[42px] w-full shrink-0 items-center justify-between">
			<div>
				<AnimatedTabs {tabs} bind:selectedTab={activeTab} />
			</div>
			<div class="flex items-center gap-4">
				<SearchBar
					bind:value={searchQuery}
					label="Search by Amount or Vendor Name"
					isDisabled={activeFilterPills.length > 0}
				/>

				{#if activeTab === 'Delivery'}
					<!-- separator -->
					<div class="h-[25px] w-px rounded bg-[#E3E3E5]"></div>
					<div class="flex gap-3">
						<IconButton onclick={handleOpenFilters} />
						
						<PrimaryButton
						buttonTitle="Record Payment"
						handleButtonClick={() => (showRecordPaymentForm = true)}
						buttonPaddingY="10px"
						buttonHeight="40px"
					/>
					</div>
                {:else}

                    <div class="h-[25px] w-px rounded bg-[#E3E3E5]"></div>
                    <IconButton onclick={handleOpenFilters} />


				{/if}
			</div>
		</div>

		{#if activeFilterPills.length}
			<FilterPillGroup filters={activeFilterPills} onClearAll={handleClearAllFilters} />
		{/if}

		<div class="w-full flex-1 overflow-hidden">
			<PaymentsTable
				tableData={filteredTabData}
				paymentType={activeTab}
				{isLoading}
				{isFiltering}
				{isSearching}
				filtersApplied={activeFilterPills.length > 0}
				{highlightedPaymentId}
				{searchQuery}
				onRecordPaymentRequested={(payment) => (recordingCashSalePayment = payment)}
				onPaymentsChanged={loadPayments}
			/>
		</div>

		{#if showRecordPaymentForm}
			<div class="fixed inset-0 z-50 flex flex-col bg-[#F9FAFB]">
				<div class="flex-1 overflow-hidden shadow-[0px_-4px_12px_rgba(0,0,0,0.05)]">
					<RecordPayment
						closeForm={handleCloseRecordForm}
						onPaymentCreated={handlePaymentCreated}
					/>
				</div>
			</div>
		{/if}

		{#if recordingCashSalePayment}
			<div class="fixed inset-0 z-50 flex flex-col bg-[#F9FAFB]">
				<div class="flex-1 overflow-hidden shadow-[0px_-4px_12px_rgba(0,0,0,0.05)]">
					<RecordCashSalesPayment
						payment={recordingCashSalePayment}
						closeForm={() => (recordingCashSalePayment = null)}
						onRecorded={handlePaymentRecorded}
					/>
				</div>
			</div>
		{/if}

		{#if isFiltersOpen}
			<FiltersDrawer
				sections={filterSections}
				values={filterValues}
				onApply={handleApplyFilters}
				onClose={handleCloseFilters}
			/>
		{/if}
	</div>
</PageLayout>

<style>
	:global(body) {
		background-color: #f9fafb;
	}
</style>
