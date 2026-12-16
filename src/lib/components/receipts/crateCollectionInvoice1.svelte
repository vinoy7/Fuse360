<script>
	import { onMount } from 'svelte';
	import { showToast } from '$lib/stores/globalStore';
	import { renderPages, outputPages } from '$lib/utils/pagedPdf.js';
	import { CRATE_REPORT_COLUMNS, signedCrateAmount } from '$lib/services/pdfService';
	import StandardInvoiceHeader from './components/standardInvoiceHeader.svelte';

	// Crate collection invoice in Standard Template 1, sized for regular A4
	// printers — one row per vendor. Template 2 is crateCollectionInvoicePdf.svelte.
	const { orderDetails, onDownloadComplete = null, mode = 'download', business = null } = $props();

	// Same page geometry as standardInvoice1.svelte.
	const PAGE_W = 595;
	const PAGE_H = 842;
	const PAGE_PAD = 16;
	const RENDER_SCALE = 4;
	const CONTENT_H = PAGE_H - PAGE_PAD * 2;
	const TOP_H = 140; // page 1: header + divider + the 11px gap above the table
	const HEAD_H = 36; // table header row
	const ROW_H = 38; // vendor row: qty + 2px + amount, 4px padding top and bottom
	const TOTAL_H = 42;
	const FOOTER_H = 40; // "electronically generated" line plus the gap above it

	// Design column widths; Total takes what's left of the page width.
	const VENDOR_COL_W = 120;
	const CRATE_COL_W = 84;

	// Short headings so each fits in two lines at the narrower widths.
	const COLUMN_LABELS = {
		emptyCratesDeposit: 'Empty Crates – Deposit',
		emptyCratesReturn: 'Empty Crates – Return',
		fullCratesStandardReturn: 'Full Crates Std – Return',
		fullCratesArrangedReturn: 'Full Crates Ard – Return'
	};

	let receiptRef = $state(null);

	const fmtSR = (value) => {
		const num = Number(value) || 0;
		const abs = Math.abs(num).toLocaleString('en-US', {
			minimumFractionDigits: 2,
			maximumFractionDigits: 2
		});
		return num < 0 ? `- SR ${abs}` : `SR ${abs}`;
	};

	let vendorRows = $derived(orderDetails?.vendorRows || []);

	let rows = $derived(
		vendorRows.map((vendor) => {
			const cells = {};
			let vendorTotal = 0;
			for (const col of CRATE_REPORT_COLUMNS) {
				const amount = signedCrateAmount(col.key, vendor.amounts?.[col.key] ?? 0);
				vendorTotal += amount;
				cells[col.key] = { qty: Number(vendor[col.key]) || 0, amount: fmtSR(amount) };
			}
			return { label: vendor.vendorName || '-', cells, total: fmtSR(vendorTotal) };
		})
	);

	let totalRow = $derived.by(() => {
		const cells = {};
		let grandTotal = 0;
		for (const col of CRATE_REPORT_COLUMNS) {
			let qtySum = 0;
			let amountSum = 0;
			for (const vendor of vendorRows) {
				qtySum += Number(vendor[col.key]) || 0;
				amountSum += signedCrateAmount(col.key, vendor.amounts?.[col.key] ?? 0);
			}
			cells[col.key] = { qty: qtySum, amount: fmtSR(amountSum) };
			grandTotal += amountSum;
		}
		return { cells, total: fmtSR(grandTotal) };
	});

	let headerRows = $derived([
		{ label: 'Vendor Area', value: orderDetails?.collectionArea || '-' },
		{ label: 'Credit Note Type', value: 'Crate Collection' },
		{ label: 'Invoice Date', value: orderDetails?.collectionInvoiceDate || '-' },
		{
			label: 'Collection Date',
			value: orderDetails?.collectionDate || orderDetails?.collectionInvoiceDate || '-'
		}
	]);

	let generatedDateText = $derived.by(() => {
		const now = new Date();
		const datePart = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
		const timePart = now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
		return `This report was electronically generated on ${datePart} at ${timePart}`;
	});

	/**
	 * @typedef {{ rows: any[], used: number, hasTotal?: boolean }} Page
	 */
	let pages = $derived.by(() => {
		/** @type {Page[]} */
		const result = [{ rows: [], used: TOP_H + HEAD_H }];
		const newPage = () => {
			const page = { rows: [], used: HEAD_H };
			result.push(page);
			return page;
		};

		for (const row of rows) {
			let page = result[result.length - 1];
			if (page.used + ROW_H > CONTENT_H) page = newPage();
			page.rows.push(row);
			page.used += ROW_H;
		}

		// The Total row stays under the last vendor, with the footer line
		// below it: if they don't fit, carry the last vendor over with them.
		let last = result[result.length - 1];
		if (last.used + TOTAL_H + FOOTER_H > CONTENT_H && last.rows.length > 0) {
			const carried = last.rows.pop();
			last.used -= ROW_H;
			last = newPage();
			last.rows.push(carried);
			last.used += ROW_H;
		}
		last.hasTotal = true;
		return result;
	});

	onMount(async () => {
		try {
			if (!receiptRef) throw new Error('Receipt element not found');
			if (mode === 'download') showToast('Downloading Invoice...', 'info', true);

			const images = await renderPages(receiptRef, {
				width: PAGE_W,
				height: PAGE_H,
				scale: RENDER_SCALE
			});
			const fileTitle = `Invoice-${orderDetails?.id || 'Crate-Collection'}`.replace(/[\/\\?%*:|"<>]/g, '-');
			await outputPages(images, mode, fileTitle);
			if (mode === 'download') showToast('Invoice Downloaded', 'success', true);
		} catch (error) {
			console.error('PDF generation error:', error);
		} finally {
			onDownloadComplete?.();
		}
	});
</script>

{#snippet qtyAmount(cell)}
	<div class="flex flex-col gap-0.5">
		<span>{cell.qty}</span>
		<span class="whitespace-nowrap">{cell.amount}</span>
	</div>
{/snippet}

{#snippet crateTable(page)}
	<table
		class="w-full table-fixed border-collapse bg-white text-left text-[9px] leading-3 font-normal text-[#262626]"
	>
		<colgroup>
			<col style="width: {VENDOR_COL_W}px" />
			{#each CRATE_REPORT_COLUMNS as _}
				<col style="width: {CRATE_COL_W}px" />
			{/each}
			<col />
		</colgroup>
		<thead>
			<tr class="text-[12px] leading-3.5 font-semibold" style="height: {HEAD_H}px">
				<th class="border border-[#EDEDED] px-2 py-1 align-middle font-semibold">Vendors</th>
				{#each CRATE_REPORT_COLUMNS as col}
					<th class="border border-[#EDEDED] px-2 py-1 align-middle text-[10px] font-semibold">
						{COLUMN_LABELS[col.key] ?? col.label}
					</th>
				{/each}
				<th class="border border-[#EDEDED] px-2 py-1 align-middle font-semibold">Total</th>
			</tr>
		</thead>
		<tbody>
			{#each page.rows as row}
				<tr style="height: {ROW_H}px">
					<td class="border border-[#EDEDED] px-2 py-1 align-middle">
						<span class="line-clamp-2 wrap-break-word">{row.label}</span>
					</td>
					{#each CRATE_REPORT_COLUMNS as col}
						<td class="border border-[#EDEDED] px-2 py-1 align-middle">
							{@render qtyAmount(row.cells[col.key])}
						</td>
					{/each}
					<td class="border border-[#EDEDED] px-2 py-1 align-middle whitespace-nowrap">{row.total}</td>
				</tr>
			{/each}
			{#if page.hasTotal}
				<tr class="bg-[#F4F4F5] text-[9px] leading-3 font-semibold" style="height: {TOTAL_H}px">
					<td class="border border-[#EDEDED] px-2 py-1 align-middle text-[10px] leading-3.5">Total</td>
					{#each CRATE_REPORT_COLUMNS as col}
						<td class="border border-[#EDEDED] px-2 py-1 align-middle">
							{@render qtyAmount(totalRow.cells[col.key])}
						</td>
					{/each}
					<td class="border border-[#EDEDED] px-2 py-1 align-middle whitespace-nowrap">
						{totalRow.total}
					</td>
				</tr>
			{/if}
		</tbody>
	</table>
{/snippet}

<div bind:this={receiptRef} style="position: absolute; left: -9999px; top: 0;">
	{#each pages as page, pageIndex}
		<div
			data-invoice-page
			class="flex flex-col bg-white"
			style="width: {PAGE_W}px; height: {PAGE_H}px; padding: {PAGE_PAD}px; overflow: hidden; box-sizing: border-box; letter-spacing: 0.01em;"
		>
			{#if pageIndex === 0}
				<div class="pb-[11px]">
					<StandardInvoiceHeader id={orderDetails?.id} rows={headerRows} {business} />
				</div>
			{/if}

			{@render crateTable(page)}

			{#if page.hasTotal}
				<p class="mt-auto pt-6 pb-1 text-[12px] leading-4 text-[#262626]">{generatedDateText}</p>
			{/if}
		</div>
	{/each}
</div>
