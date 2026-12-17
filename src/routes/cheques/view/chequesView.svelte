<script>
	// Cheque management. Opens in its own browser tab from Payments, in the
	// same shell as Vendor Invoices (navbar + title strip + one card, no sidebar).
	import NavbarComponent from '$lib/components/common/navbarComponent.svelte';
	import NavigationBar from '$lib/components/bars/navigationBar.svelte';
	import AnimatedTabs from '$lib/components/Tabs/animatedTabs.svelte';
	import PrimaryButton from '$lib/components/buttons/primaryButton.svelte';
	import SearchBar from '$lib/components/common/searchBar.svelte';
	import IconButton from '$lib/components/buttons/iconButton.svelte';
	import FiltersDrawer from '$lib/components/drawer/FiltersDrawer.svelte';
	import FilterPillGroup from '$lib/components/pill/filterPillGroup.svelte';
	import StatCard from '$lib/components/dashboard/statCard.svelte';
	import TotalDueIcon from '$lib/components/icons/dashboard/totalDueIcon.svelte';
	import ChequeClearedStatIcon from '$lib/components/icons/payments/chequeClearedStatIcon.svelte';
	import ChequeReturnStatIcon from '$lib/components/icons/payments/chequeReturnStatIcon.svelte';
	import ChequesTable from '$lib/components/tables/payments/chequesTable.svelte';
	import ChequeExportDrawer from '$lib/components/drawer/chequeExportDrawer.svelte';
	import { currentBusinessData, showToast } from '$lib/stores/globalStore';
	import { getCheques, CHEQUE_STATUSES } from '$lib/services/chequeService';
	import { onChequesChanged } from '$lib/mock/chequeData';
	import { buildChequeFilterSections, applyChequeFilters } from './chequeFilters.js';
	import { buildFilterPills } from '$lib/utils/filterPills.js';
	import { matchesAnySearch } from '$lib/utils/searchUtils.js';

	const tabs = CHEQUE_STATUSES;
	const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

	let activeTab = $state(tabs[0]);
	let isLoading = $state(true);
	let isFiltering = $state(false);
	let isSearching = $state(false);
	let cheques = $state([]);
	let businessId = $state(null);
	let highlightedChequeId = $state(null);
	let searchQuery = $state('');
	let filteredTabData = $state([]);

	let isFiltersOpen = $state(false);
	let isExportOpen = $state(false);
	let filterValues = $state({});
	let filterSections = $derived(buildChequeFilterSections(cheques));

	let activeFilterPills = $derived(
		buildFilterPills(filterSections, filterValues).map((pill) => ({
			...pill,
			onRemove: () => handleRemoveFilter(pill.key)
		}))
	);

	// Total amount and cheque count per status, across all cheques.
	let statCards = $derived(
		[
			{ status: 'Pending Deposit', icon: TotalDueIcon },
			{ status: 'Cleared', icon: ChequeClearedStatIcon },
			{ status: 'Returned', icon: ChequeReturnStatIcon }
		].map((card) => {
			const list = cheques.filter((c) => c.status === card.status);
			return {
				...card,
				count: list.length,
				amount: list.reduce((sum, c) => sum + c.amount, 0)
			};
		})
	);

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
		if (businessId) loadCheques();
	});

	// Another tab (the payment drawer) changed a cheque.
	$effect(() => onChequesChanged(() => loadCheques({ silent: true })));

	async function loadCheques({ silent = false } = {}) {
		if (!businessId) return;
		try {
			if (!silent) isLoading = true;
			cheques = await getCheques(businessId);
		} catch (error) {
			console.error('Error:', error);
			showToast('Failed to load cheques', 'error');
		} finally {
			isLoading = false;
		}
	}

	async function handleChequesChanged(chequeId) {
		await loadCheques({ silent: true });
		highlightedChequeId = chequeId;
		setTimeout(() => {
			highlightedChequeId = null;
		}, 1200);
	}

	let currentTabData = $derived(cheques.filter((c) => c.status === activeTab));

	$effect(() => {
		const sourceData = applyChequeFilters(currentTabData, filterValues);
		if (isLoading) return;

		if (searchQuery.trim() === '') {
			filteredTabData = sourceData;
			isSearching = false;
			return;
		}
		isSearching = true;

		const searchTimeout = setTimeout(() => {
			filteredTabData = sourceData.filter((item) =>
				matchesAnySearch(searchQuery, item.chequeNumber, item.vendor)
			);
			isSearching = false;
		}, 400);

		return () => clearTimeout(searchTimeout);
	});
</script>

<div class="flex h-screen w-full flex-col bg-[#F9FAFB]">
	<NavbarComponent />
	<NavigationBar title="Cheque Management" closeButton={false} backButton={false} />

	<div class="mx-auto flex min-h-0 w-full flex-1 flex-col px-5 pb-4 pt-5">
		<div
			class="flex h-full w-full flex-col gap-3 rounded-xl bg-[#FFFFFF] p-4 shadow-[0px_0px_6px_0px_#0000000A,0px_1px_3px_0px_#00000005]"
		>
			<div
				class="grid shrink-0 divide-x divide-(--Grey-75,#EDEDED) rounded-[10px] border border-(--Grey-75,#EDEDED) bg-white"
				style="grid-template-columns: repeat({statCards.length}, minmax(0, 1fr));"
			>
				{#each statCards as card (card.status)}
					<StatCard
						icon={card.icon}
						title={card.status}
						countLabel="{card.count} {card.count === 1 ? 'cheque' : 'cheques'}"
						amount={card.amount}
					/>
				{/each}
			</div>

			<div class="flex h-[42px] w-full shrink-0 items-center justify-between">
				<div>
					<AnimatedTabs {tabs} bind:selectedTab={activeTab} />
				</div>
				<div class="flex items-center gap-4">
					<SearchBar
						bind:value={searchQuery}
						label="Search by Cheque Number or Vendor Name"
						isDisabled={activeFilterPills.length > 0}
					/>

					<!-- separator -->
					<div class="h-[25px] w-px rounded bg-[#E3E3E5]"></div>
					<div class="flex gap-3">
						<IconButton onclick={() => (isFiltersOpen = true)} />

						<PrimaryButton
							buttonTitle="Export"
							handleButtonClick={() => (isExportOpen = true)}
							buttonPaddingY="10px"
							buttonHeight="40px"
						/>
					</div>
				</div>
			</div>

			{#if activeFilterPills.length}
				<FilterPillGroup filters={activeFilterPills} onClearAll={handleClearAllFilters} />
			{/if}

			<div class="min-h-0 w-full flex-1 overflow-hidden">
				<ChequesTable
					tableData={filteredTabData}
					status={activeTab}
					{isLoading}
					{isFiltering}
					{isSearching}
					filtersApplied={activeFilterPills.length > 0}
					{highlightedChequeId}
					{searchQuery}
					onChequesChanged={handleChequesChanged}
				/>
			</div>
		</div>
	</div>
</div>

{#if isFiltersOpen}
	<FiltersDrawer
		sections={filterSections}
		values={filterValues}
		onApply={handleApplyFilters}
		onClose={() => (isFiltersOpen = false)}
	/>
{/if}

{#if isExportOpen}
	<ChequeExportDrawer {cheques} onClose={() => (isExportOpen = false)} />
{/if}

<style>
	:global(body) {
		background-color: #f9fafb;
	}
</style>
