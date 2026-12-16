<script>
	import { onMount, tick } from 'svelte';
	import { get } from 'svelte/store';
	import { flip } from 'svelte/animate';
	import { cubicOut } from 'svelte/easing';
	import DropdownInput from '$lib/components/inputs/DropDown/dropdownInput.svelte';
	import VendorDropdownItem from '$lib/components/inputs/DropDown/vendorDropdownItem.svelte';
	import QuantityInput from '$lib/components/inputs/quantityInput.svelte';
	import LottieLoader from '$lib/components/loading/lottieLoader.svelte';
	import { currentBusinessData, showToast } from '$lib/stores/globalStore';
	import { getVendorsForBusiness } from '$lib/services/orderService';
	import { getVendorLogo, formatSignedMonetaryValue } from '$lib/utils/GlobalUtilityFunction';
	import { matchesSearch } from '$lib/utils/searchUtils.js';
	import { focusFieldById } from '$lib/utils/keyboardNav';
	import {
		fetchCrateCollectionMappings,
		isCrateMappingComplete
	} from '$lib/services/Automations/CreditNotes/crateCollectionMapping';

	let {
		businessId = null,
		initialRows = [],
		isEditMode = false,
		readOnly = false,
		// Read-only only: shows each column's SR value and a Total Amount column.
		showAmounts = false,
		// Read-only only: the table stretches to fill its flex parent, with the
		// Total row at the bottom, pinned there while the page scrolls.
		fillHeight = false,
		onRowsChange = () => {},
		continueButtonId = null
	} = $props();

	const CRATE_FIELDS = [
		{ key: 'emptyCratesDeposit', label: 'Empty Crates – Deposit' },
		{ key: 'emptyCratesReturn', label: 'Empty Crates – Return' },
		{ key: 'fullCratesStandardReturn', label: 'Full Crates Standard – Return' },
		{ key: 'fullCratesArrangedReturn', label: 'Full Crates Arranged – Return' }
	];

	let rowSeq = 0;
	let vendors = $state([]);
	let isLoading = $state(!readOnly);
	let rows = $state([]);
	let errorRowIds = $state(new Set());
	let deletingRowId = $state(null);

	// All four crate columns must map to an item before a collection can move
	// stock, so an incomplete mapping locks the step behind an empty state.
	let isMappingComplete = $state(true);

	function numOrNull(v) {
		if (v === null || v === undefined || v === '') return null;
		const n = Number(v);
		return Number.isFinite(n) ? n : null;
	}

	const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
	// Stored rows carry the area as an id in `vendorArea`; only keep it if it is
	// already a readable label (the id is resolved from the vendor list on mount).
	function areaLabelOnly(v) {
		return v && !UUID_RE.test(String(v)) ? String(v) : '';
	}

	function blankRow() {
		return {
			rowId: `crate-row-${rowSeq++}`,
			vendorId: '',
			vendorName: '',
			subtitle: '',
			vendorAreaId: null,
			vendorAreaLabel: '',
			emptyCratesDeposit: null,
			emptyCratesReturn: null,
			fullCratesStandardReturn: null,
			fullCratesArrangedReturn: null,
			search: '',
			open: false
		};
	}

	function normalizeRow(item) {
		return {
			rowId: `crate-row-${rowSeq++}`,
			vendorId: item.vendorId ?? item.id ?? '',
			vendorName: item.vendorName ?? item.name ?? '',
			subtitle: item.subtitle ?? item.vendorCategory ?? '',
			vendorAreaId: item.vendorAreaId ?? item.vendorArea ?? null,
			vendorAreaLabel: item.vendorAreaLabel || areaLabelOnly(item.vendorArea),
			// `?? item.emptyCratesLoaned` etc. keep pre-split credit notes editable.
			emptyCratesDeposit: numOrNull(item.emptyCratesDeposit ?? item.emptyCratesLoaned),
			emptyCratesReturn: numOrNull(item.emptyCratesReturn ?? item.emptyCratesReturned),
			fullCratesStandardReturn: numOrNull(item.fullCratesStandardReturn ?? item.fullCratesReturned),
			fullCratesArrangedReturn: numOrNull(item.fullCratesArrangedReturn),
			amounts: item.amounts ?? {},
			totalAmount: Number(item.totalAmount) || 0,
			search: item.vendorName ?? item.name ?? '',
			open: false
		};
	}

	function money(value) {
		const { sign, whole, decimal } = formatSignedMonetaryValue(value);
		return `${sign === '-' ? '– ' : ''}SR ${whole}.${decimal}`;
	}

	onMount(async () => {
		const seeded = (initialRows || []).filter((r) => r && (r.vendorId || r.id)).map(normalizeRow);

		if (readOnly) {
			rows = seeded;
			return;
		}

		const bid = businessId || get(currentBusinessData)?.id;
		if (bid) {
			try {
				const [fetchedVendors, mappings] = await Promise.all([
					getVendorsForBusiness(bid),
					fetchCrateCollectionMappings(bid)
				]);
				vendors = fetchedVendors;
				isMappingComplete = isCrateMappingComplete(mappings);
			} catch (error) {
				console.error('Error loading vendors for crate collection:', error);
			}
		}

		// Seeded (edit) rows store the area as an id — resolve it to a label from
		// the vendor list so the review's Collection Area summary reads properly.
		if (seeded.length > 0 && vendors.length > 0) {
			for (const row of seeded) {
				if (row.vendorAreaLabel) continue;
				const match = vendors.find((v) => v.value === row.vendorId);
				const label = match?.vendorAreaLabel || match?.areaLabel || '';
				if (label) {
					row.vendorAreaLabel = label;
					if (!row.vendorAreaId) row.vendorAreaId = match?.vendorArea || null;
				}
			}
		}

		rows = seeded.length > 0 ? seeded : [blankRow()];
		isLoading = false;
		onRowsChange();

		// Land on the first row's vendor search, so the step is typeable without
		// clicking in. Edit mode renders the vendor as static text, and an
		// unmapped business has no table to focus into.
		if (!isEditMode && isMappingComplete) {
			await tick();
			focusFieldById(`${rows[0].rowId}-vendor`);
		}
	});

	function availableVendorsFor(row) {
		const takenIds = new Set(
			rows.filter((r) => r.rowId !== row.rowId && r.vendorId).map((r) => r.vendorId)
		);
		let opts = vendors.filter((v) => !takenIds.has(v.value));

		const term = (row.search || '').trim();
		const matchesSelected = row.vendorName && term.toLowerCase() === row.vendorName.toLowerCase();
		if (term && !matchesSelected) {
			opts = opts.filter((v) => matchesSearch(v.label, term));
		}
		return opts;
	}

	let totals = $derived.by(() => {
		const t = { amounts: {}, totalAmount: 0 };
		for (const field of CRATE_FIELDS) {
			t[field.key] = rows.reduce((sum, r) => sum + (Number(r[field.key]) || 0), 0);
			t.amounts[field.key] = rows.reduce((sum, r) => sum + (r.amounts?.[field.key] || 0), 0);
		}
		t.totalAmount = rows.reduce((sum, r) => sum + r.totalAmount, 0);
		return t;
	});

	function clearErrors() {
		if (errorRowIds.size > 0) errorRowIds = new Set();
	}

	function selectVendor(row, vendor) {
		row.vendorId = vendor.value;
		row.vendorName = vendor.label;
		row.subtitle = vendor.subtext || vendor.subCategory || '';
		row.vendorAreaId = vendor.vendorArea || null;
		row.vendorAreaLabel = vendor.vendorAreaLabel || vendor.areaLabel || '';
		row.search = vendor.label;
		row.open = false;
		rows = [...rows];
		clearErrors();
		onRowsChange();
	}

	function setCount(row, key, e) {
		const digits = String(e.target.value).replace(/[^0-9]/g, '');
		row[key] = digits === '' ? null : parseInt(digits, 10);
		rows = [...rows];
		clearErrors();
		onRowsChange();
	}

	async function addRow() {
		const row = blankRow();
		rows = [...rows, row];
		onRowsChange();
		await tick();
		focusFieldById(`${row.rowId}-vendor`);
	}

	async function removeRow(row) {
		if (deletingRowId) return;
		deletingRowId = row.rowId;
		await new Promise((resolve) => setTimeout(resolve, 450));
		rows = rows.filter((r) => r.rowId !== row.rowId);
		if (rows.length === 0) rows = [blankRow()];
		deletingRowId = null;
		clearErrors();
		onRowsChange();
	}

	function fieldId(row, col) {
		return col === 0 ? `${row.rowId}-vendor` : `${row.rowId}-${CRATE_FIELDS[col - 1].key}`;
	}
	function nextFieldId(rowIndex, col) {
		if (col < CRATE_FIELDS.length) return fieldId(rows[rowIndex], col + 1);
		const nextRow = rows[rowIndex + 1];
		return nextRow ? fieldId(nextRow, 0) : continueButtonId;
	}
	// Enter on the last column of the last row appends a fresh row and focuses
	// its vendor search (which auto-opens the dropdown), rather than jumping to
	// the Continue button — entering several vendors is the common case, and the
	// Continue button is still one Tab away.
	function enterFromLastColumn(rowIndex) {
		if (rowIndex === rows.length - 1) {
			addRow();
			return;
		}
		focusFieldById(nextFieldId(rowIndex, CRATE_FIELDS.length));
	}
	function upFieldId(rowIndex, col) {
		const prevRow = rows[rowIndex - 1];
		return prevRow ? fieldId(prevRow, col) : null;
	}

	export function hasAnyEntry() {
		if (!isMappingComplete) return false;
		return rows.some((r) => r.vendorId && CRATE_FIELDS.some((f) => Number(r[f.key]) > 0));
	}

	export function validate() {
		if (!isMappingComplete) {
			showToast('Crate items are not mapped yet. Contact your admin to continue.', 'error', true);
			return false;
		}
		if (hasAnyEntry()) return true;

		showToast('Enter a quantity for at least one crate type to continue', 'error', true);
		const withVendor = rows.filter((r) => r.vendorId).map((r) => r.rowId);
		errorRowIds = new Set(withVendor.length > 0 ? withVendor : rows.map((r) => r.rowId));
		setTimeout(() => {
			errorRowIds = new Set();
		}, 3000);
		return false;
	}

	export function getRows() {
		return rows
			.filter((r) => r.vendorId && CRATE_FIELDS.some((f) => Number(r[f.key]) > 0))
			.map((r) => ({
				vendorId: r.vendorId,
				vendorName: r.vendorName,
				name: r.vendorName,
				subtitle: r.subtitle || '',
				vendorAreaId: r.vendorAreaId || null,
				vendorArea: r.vendorAreaLabel || '',
				vendorAreaLabel: r.vendorAreaLabel || '',
				emptyCratesDeposit: r.emptyCratesDeposit ?? null,
				emptyCratesReturn: r.emptyCratesReturn ?? null,
				fullCratesStandardReturn: r.fullCratesStandardReturn ?? null,
				fullCratesArrangedReturn: r.fullCratesArrangedReturn ?? null
			}));
	}
</script>

{#snippet cols()}
	<colgroup>
		<col />
		{#each CRATE_FIELDS as field (field.key)}
			<col class="w-[140px]" />
		{/each}
		{#if !readOnly}
			<col class="w-11" />
		{/if}
	</colgroup>
{/snippet}

{#snippet signedAmount(value, wholeClass, decimalClass)}
	{@const split = formatSignedMonetaryValue(value)}
	<div class="flex items-baseline text-[#262626]">
		<span class={wholeClass}>{split.sign === '-' ? '– ' : ''}{split.whole}</span>
		<span class={decimalClass}>.{split.decimal}</span>
	</div>
{/snippet}

{#snippet readOnlyCols()}
	<colgroup>
		<col class={showAmounts ? 'w-[24%]' : 'w-[30%]'} />
		{#each CRATE_FIELDS as field (field.key)}
			<col class={showAmounts ? 'w-[15%]' : 'w-[17.5%]'} />
		{/each}
		{#if showAmounts}
			<col class="w-[16%]" />
		{/if}
	</colgroup>
{/snippet}

{#snippet totalsRow()}
	<tr class={showAmounts ? 'h-[69px]' : 'h-12'}>
		<td class="px-6 py-0 text-base font-medium text-[#262626]">Total</td>
		{#each CRATE_FIELDS as field (field.key)}
			<td class="px-6 py-0 text-base font-medium">
				{#if showAmounts}
					<div class="flex flex-col">
						<span class="text-[#262626]">{totals[field.key]}</span>
						<span class="text-[#8C8D8F]">{money(totals.amounts[field.key])}</span>
					</div>
				{:else}
					<span class="text-[#262626]">{totals[field.key]}</span>
				{/if}
			</td>
		{/each}
		{#if showAmounts}
			<td class="px-6 py-0 font-medium">{@render signedAmount(totals.totalAmount, 'text-base', 'text-sm')}</td>
		{/if}
	</tr>
{/snippet}

{#if readOnly}
	<!-- With fillHeight the outer box draws no border: the rows part draws the top
	     and sides, the pinned Total bar the sides and bottom, at the same edges,
	     so nothing overlaps or pokes past the scroll container. -->
	<div
		class="w-full {fillHeight
			? 'flex flex-1 flex-col'
			: 'overflow-hidden rounded-xl border border-[#EDEDED] bg-white'}"
	>
		<div
			class={fillHeight
				? 'shrink-0 grow overflow-hidden rounded-t-xl border border-b-0 border-[#EDEDED] bg-white'
				: ''}
		>
		<table class="min-w-full table-fixed">
			{@render readOnlyCols()}
			<thead class="bg-[#F4F4F5]">
				<tr>
					<th class="px-6 py-3 text-left text-xs font-medium text-[#8C8D8F]">Vendor</th>
					{#each CRATE_FIELDS as field (field.key)}
						<th class="px-6 py-3 text-left text-xs leading-4 font-medium text-[#8C8D8F]">
							{field.label}
						</th>
					{/each}
					{#if showAmounts}
						<th class="px-6 py-3 text-left text-xs font-medium text-[#8C8D8F]">Total Amount (SR)</th>
					{/if}
				</tr>
			</thead>
			<tbody class="divide-y divide-[#EDEDED] bg-white">
				{#if rows.length > 0}
					{#each rows as row (row.rowId)}
						<!-- Every row, including the last/only one, keeps its bottom divider. -->
						<tr class="border-b border-[#EDEDED]">
							<td class="px-6 py-4">
								{#if isEditMode}
									<span class="block truncate text-sm font-medium text-[#262626]">
										{row.vendorName || '-'}
									</span>
								{:else}
									<div class="flex min-w-0 items-center gap-3">
										<img
											src={getVendorLogo(row.vendorName)}
											alt={row.vendorName}
											class="h-10 w-10 shrink-0 rounded-full object-cover"
										/>
										<div class="flex min-w-0 flex-col">
											<span class="truncate text-sm font-medium text-[#262626]">
												{row.vendorName || '-'}
											</span>
											{#if row.vendorAreaLabel}
												<span class="truncate text-xs text-[#8C8D8F]">{row.vendorAreaLabel}</span>
											{/if}
										</div>
									</div>
								{/if}
							</td>
							{#each CRATE_FIELDS as field (field.key)}
								{#if showAmounts}
									<td class="px-6 py-4 text-sm">
										<div class="flex flex-col">
											<span class="text-[#262626]">{row[field.key] ?? 0}</span>
											<span class="text-[#8C8D8F]">{money(row.amounts[field.key])}</span>
										</div>
									</td>
								{:else}
									<td class="px-6 py-4 text-sm text-[#262626]">{row[field.key] || '-'}</td>
								{/if}
							{/each}
							{#if showAmounts}
								<td class="px-6 py-4">{@render signedAmount(row.totalAmount, 'text-sm', 'text-[10px]')}</td>
							{/if}
						</tr>
					{/each}
				{:else}
					<tr>
						<td
							colspan={CRATE_FIELDS.length + (showAmounts ? 2 : 1)}
							class="px-6 py-12 text-center text-sm text-[#8C8D8F]"
						>
							No vendors added
						</td>
					</tr>
				{/if}
			</tbody>
			{#if !fillHeight && !isEditMode}
				<tfoot class="border-t border-[#F4F4F5] bg-white shadow-[0px_-2px_6px_0px_#0000000D]">
					{@render totalsRow()}
				</tfoot>
			{/if}
		</table>
		</div>
		{#if fillHeight}
			<!-- The rows part grows to push this to the bottom when rows are few.
			     Pinned mid-scroll it still reads as the table's end; the white outer
			     layer hides the rows behind its rounded corners. -->
			<div class="sticky bottom-0 z-10 bg-white">
				<div class="overflow-hidden rounded-b-xl border border-t-0 border-[#EDEDED] bg-white shadow-[0px_-2px_6px_0px_#0000000D]">
					<table class="min-w-full table-fixed">
						{@render readOnlyCols()}
						<tfoot>{@render totalsRow()}</tfoot>
					</table>
				</div>
			</div>
		{/if}
	</div>
{:else}
<div class="flex {isEditMode ? '' : 'h-full '}flex-col items-center">
	<div class="mb-4 flex w-full min-h-0 max-w-4xl {isEditMode ? 'flex-none' : 'flex-1'} flex-col overflow-hidden pt-5">
		<div class="flex min-h-0 {isEditMode ? 'flex-none' : 'flex-1'} flex-col overflow-hidden rounded-xl bg-white p-3">
			<div
				class="flex min-h-0 {isEditMode ? 'flex-none' : 'flex-1'} flex-col overflow-hidden rounded-lg border border-[#EDEDED] bg-white"
			>
				<!-- Header -->
				<div class="shrink-0 bg-[#F4F4F5]">
					<table class="w-full table-fixed text-left">
						{@render cols()}
						<thead>
							<tr class="h-[52px]">
								<th class="px-4 py-2.5 align-middle text-xs font-medium text-[#8C8D8F]">Vendor</th>
								{#each CRATE_FIELDS as field (field.key)}
									<th class="px-4 py-2.5 align-middle text-xs leading-4 font-medium text-[#8C8D8F]">
										{field.label}
									</th>
								{/each}
								{#if !readOnly}
									<th></th>
								{/if}
							</tr>
						</thead>
					</table>
				</div>

				<!-- Body -->
				{#if isLoading}
					<div class="flex {isEditMode ? 'py-8' : 'min-h-0 flex-1'} items-center justify-center">
						<LottieLoader
							lottieWidth={isEditMode ? '20px' : '24px'}
							lottieHeight={isEditMode ? '20px' : '24px'}
							text={isEditMode ? null : 'Just a moment...'}
						/>
					</div>
				{:else if !isMappingComplete}
					<div class="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-6 py-12 text-center">
						<span class="text-sm font-medium text-[#262626]">Crate items are not mapped</span>
						<span class="max-w-sm text-sm text-[#8C8D8F]">
							Contact Admin to Map Empty Crates to Items to continue.
						</span>
					</div>
				{:else}
				<div class="relative overflow-y-auto {isEditMode ? 'max-h-[420px]' : 'min-h-0 flex-1'}">
					<table class="w-full table-fixed text-left">
						{@render cols()}
						<tbody>
							{#each rows as row, rowIndex (row.rowId)}
									<tr
										class="h-[45px] border-b border-[#EDEDED] last:border-b-0"
										class:deleting-row={deletingRowId === row.rowId}
										animate:flip={{ duration: 400, easing: cubicOut }}
									>
										<td class="px-4">
											{#if readOnly || isEditMode}
												<span class="block truncate text-sm font-medium text-[#262626]">
													{row.vendorName || '-'}
												</span>
											{:else}
												<DropdownInput
													id={fieldId(row, 0)}
													variant="compact"
													isSearchable={true}
													isMandatory={false}
													title=""
													placeholder="Search Vendor"
													maxHeight="312px"
													dropdownWidth="360px"
													capVisibleItems={false}
													dropdownGap={10}
													inputHeightClass="h-8"
													inputExtraClass="cursor-default"
													hideChevron={true}
													nextFieldId={nextFieldId(rowIndex, 0)}
													bind:inputValue={row.search}
													value={row.vendorId}
													selectedValue={row.vendorName}
													bind:dropdownVisibility={row.open}
													dropdownTrigger={() => (row.open = !row.open)}
												>
													{#each availableVendorsFor(row) as vendor (vendor.value)}
														<VendorDropdownItem
															vendor={{
																value: vendor.value,
																label: vendor.label,
																subtext: vendor.subtext,
																areaLabel: vendor.vendorAreaLabel || vendor.areaLabel
															}}
															isSelected={vendor.value === row.vendorId}
															onclick={() => selectVendor(row, vendor)}
														/>
													{/each}
													{#if availableVendorsFor(row).length === 0}
														<div class="p-3 text-center text-sm text-[#8C8D8F]">
															{vendors.length === 0
																? 'No vendors added yet'
																: 'No matching Vendors'}
														</div>
													{/if}
												</DropdownInput>
											{/if}
										</td>

										{#each CRATE_FIELDS as field, col (field.key)}
											<td class="px-4">
												{#if readOnly}
													<span class="text-sm text-[#262626]">{row[field.key] || '-'}</span>
												{:else}
													<QuantityInput
														id={fieldId(row, col + 1)}
														nextFieldId={nextFieldId(rowIndex, col + 1)}
														upFieldId={upFieldId(rowIndex, col + 1)}
														onEnter={!isEditMode && col === CRATE_FIELDS.length - 1
															? () => enterFromLastColumn(rowIndex)
															: null}
														value={row[field.key]}
														widthClass="w-full"
														disabled={!row.vendorId}
														hasError={errorRowIds.has(row.rowId) && !row[field.key]}
														oninput={(e) => setCount(row, field.key, e)}
													/>
												{/if}
											</td>
										{/each}

										{#if !readOnly}
										<td class="px-2 text-center">
											{#if !isEditMode && rows.length > 1}
												<button
													type="button"
													class="inline-flex h-7 w-7 items-center justify-center rounded-md p-0.5 text-[#939596] transition-colors hover:bg-[#FEE2E0] hover:text-[#E72D2D]"
													aria-label="Remove vendor row"
													onclick={() => removeRow(row)}
												>
													<svg
														width="24"
														height="24"
														viewBox="0 0 28 28"
														fill="none"
														xmlns="http://www.w3.org/2000/svg"
													>
														<path
															d="M18 8.5L16.8944 6.28885C16.3463 5.19253 15.2257 4.5 14 4.5C12.7743 4.5 11.6537 5.19253 11.1056 6.28885L10 8.5M6 8.5H22M8 8.5H20V17.5C20 19.3638 20 20.2957 19.6955 21.0307C19.2895 22.0108 18.5108 22.7895 17.5307 23.1955C16.7956 23.5 15.8638 23.5 14 23.5C12.1362 23.5 11.2044 23.5 10.4693 23.1955C9.48915 22.7895 8.71046 22.0108 8.30448 21.0307C8 20.2957 8 19.3638 8 17.5V8.5Z"
															stroke="currentColor"
															stroke-width="1.75"
															stroke-linecap="round"
															stroke-linejoin="round"
														/>
													</svg>
												</button>
											{/if}
										</td>
										{/if}
									</tr>
								{/each}

								{#if !readOnly && !isEditMode}
									<tr>
										<td colspan={CRATE_FIELDS.length + 2} class="px-2 py-2">
											<button
												type="button"
												class="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-[#623CEA] transition-colors hover:bg-[#F3F0FF]"
												onclick={addRow}
											>
												<svg
													width="18"
													height="18"
													viewBox="0 0 20 20"
													fill="none"
													xmlns="http://www.w3.org/2000/svg"
												>
													<path
														d="M10 4.167v11.666M4.167 10h11.666"
														stroke="currentColor"
														stroke-width="1.5"
														stroke-linecap="round"
														stroke-linejoin="round"
													/>
												</svg>
												Add another Vendor
											</button>
										</td>
									</tr>
								{/if}
						</tbody>
					</table>
				</div>
				{/if}
			</div>

			<!-- Total (hidden while editing an existing collection) -->
			{#if !isLoading && isMappingComplete && !isEditMode}
				<div class="mt-3 shrink-0 overflow-hidden rounded-lg border border-[#D4D4D6] bg-white">
					<table class="w-full table-fixed text-left">
						{@render cols()}
						<tfoot>
							<tr class="h-9 text-sm">
								<td class="px-4 text-lg font-medium text-[#262626]">Total</td>
								{#each CRATE_FIELDS as field (field.key)}
									<td class="px-4 text-lg font-medium text-[#262626]">{totals[field.key]}</td>
								{/each}
								{#if !readOnly}
									<td></td>
								{/if}
							</tr>
						</tfoot>
					</table>
				</div>
			{/if}
		</div>
	</div>
</div>
{/if}

<style>
	.deleting-row {
		background-color: #fff1f0 !important;
		transition: background-color 0.4s ease;
		pointer-events: none;
	}
</style>
