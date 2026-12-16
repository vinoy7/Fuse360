<script>
	import { onMount } from 'svelte';
	import { showToast, currentBusinessData, businessSettings } from '$lib/stores/globalStore';
	import { renderPages, outputPages } from '$lib/utils/pagedPdf.js';
	import StandardInvoiceHeader from './components/standardInvoiceHeader.svelte';
	import { discountLabel } from '$lib/utils/invoiceSummary.js';
	import { ORDER_TYPE } from '$lib/utils/constants';
	import { joinAddressParts } from '$lib/utils/address';

	const { orderDetails, onDownloadComplete = null, mode = 'download', business = null } = $props();

	// Page geometry in the design's own units: an A4 frame of 595 x 842, so the
	// font sizes from the design apply as-is. RENDER_SCALE keeps the page images
	// sharp enough to print (~290 dpi).
	const PAGE_W = 595;
	const PAGE_H = 842;
	const PAGE_PAD = 16;
	const RENDER_SCALE = 4;
	const CONTENT_H = PAGE_H - PAGE_PAD * 2;
	const TOP_H = 240; // page 1: business header + Billed To (one wrapped line in each included)
	const HEAD_H = 26; // table header row
	const ROW_H = 25; // item / section row
	const TOTAL_H = 28; // Qty + Subtotal row
	const SUMMARY_ROW_H = 20;
	const SUMMARY_PAD_H = 10; // vertical padding of each summary block
	const PAYABLE_H = 36;
	const SIGN_H = 64; // signature line plus the minimum gap above it
	const BANK_H = 136; // bank transfer block plus its 24px gap to the signature (bank name wrapped onto two lines included)
	const BANK_BESIDE_H = 120; // the same block beside the breakdown, plus its 8px gap below Subtotal

	let receiptRef = $state(null);

	// Credit note (Return Items): same layout, with the return's own labels —
	// matching what the original invoice shows for a return.
	let isReturn = $derived(orderDetails.orderType === ORDER_TYPE.CREDIT_NOTE);
	let creditNoteType = $derived(
		orderDetails.creditNoteType || orderDetails.type || orderDetails._raw?.creditNoteType || 'Return'
	);
	let reasonForReturn = $derived(orderDetails.reasonForReturn || '-');

	let hasDueDate = $derived(
		!isReturn && !!orderDetails.dueDate && !['-', '—'].includes(orderDetails.dueDate)
	);

	// Dates arrive already formatted, long ("October 14, 2026") or short depending
	// on the caller; the invoice always shows the short month ("Oct 14, 2026").
	const shortMonth = (date) =>
		date
			? String(date).replace(
					/\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/g,
					(month) => month.slice(0, 3)
				)
			: date;
	let headerRows = $derived([
		{ label: 'Invoice Date', value: shortMonth(orderDetails.date) },
		...(hasDueDate ? [{ label: 'Invoice Due Date', value: shortMonth(orderDetails.dueDate) }] : []),
		...(isReturn
			? [
					{ label: 'Credit Note Type', value: creditNoteType },
					{ label: 'Reason for Return', value: reasonForReturn }
				]
			: [])
	]);

	// The vendor's saved Address from the vendor form.
	let billedToAddress = $derived(joinAddressParts([orderDetails.vendorAddress]));

	// Bank transfer instructions (Settings > General > Invoice), on Delivery and
	// Cash Sales orders only. Missing details print as a hyphen.
	let showBankDetails = $derived(
		[ORDER_TYPE.DELIVERY, ORDER_TYPE.CASH_SALES].includes(orderDetails.orderType) &&
			!!$businessSettings.show_bank_details_on_invoice
	);
	let bankRows = $derived.by(() => {
		const biz = business ?? $currentBusinessData ?? {};
		const orDash = (v) => (v == null || String(v).trim() === '' ? '-' : String(v).trim());
		return [
			{ label: 'Beneficiary', value: orDash(biz.name) },
			{ label: 'Bank', value: orDash(biz.bank_name) },
			{ label: 'SCR A/c Number', value: orDash(biz.bank_account_number) },
			{ label: 'Reference', value: orDash(orderDetails.id) }
		];
	});

	const num = (v) => Number(v) || 0;
	const fmt = (v) =>
		num(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
	const fmtSR = (v) => `SR ${fmt(Math.abs(num(v)))}`;
	const fmtSigned = (v) => `${num(v) < 0 ? '-' : '+'} ${fmtSR(v)}`;

	// Package text is stored without a space between amount and unit ("1pcs x 10",
	// "50cl x 6"); the invoice spaces it out so it reads "1 pcs x 10".
	const spacePackageUnit = (pkg) => (pkg ? String(pkg).replace(/(\d)([a-zA-Z])/g, '$1 $2') : pkg);

	// Price and Amount are before discount — the discount is shown once, in the
	// breakdown, rather than spread across the lines.
	function toRow(item) {
		const qty = num(item.qty ?? item.quantity);
		const unitPrice =
			item.unitPrice != null ? num(item.unitPrice) : qty > 0 ? num(item.amount) / qty : 0;
		const isReturn = item.itemType === 'packaging';
		return {
			qty,
			name: isReturn
				? `${item.name} – ${item.packagingMode === 'return' ? 'Return' : 'Deposit'}`
				: item.name,
			pkg: spacePackageUnit(item.pkg) || '-',
			tax: item.applyVat === true || item.applyVat === 'true' ? 'VAT' : '–',
			price: unitPrice,
			amount: item.grossAmount != null ? num(item.grossAmount) : qty * unitPrice || num(item.amount)
		};
	}

	let regularItems = $derived((orderDetails.items || []).filter((i) => i.itemType !== 'packaging'));
	let packagingItems = $derived(
		(orderDetails.items || []).filter((i) => i.itemType === 'packaging')
	);

	// Items then Returnables. The title rows only appear when the invoice has
	// both; a single kind is listed without one.
	let showSections = $derived(regularItems.length > 0 && packagingItems.length > 0);
	let tableRows = $derived([
		...(showSections ? [{ section: 'Items' }] : []),
		...regularItems.map(toRow),
		...(showSections ? [{ section: 'Returnables' }] : []),
		...packagingItems.map(toRow)
	]);

	let totalQty = $derived(regularItems.reduce((s, i) => s + num(i.qty ?? i.quantity), 0));

	let f = $derived(orderDetails.financials ?? {});
	let hasDiscount = $derived(num(f.discountAmount) > 0);
	let subtotal = $derived(
		hasDiscount || f.subtotalAmount ? num(f.subtotalAmount) : num(f.taxable) + num(f.nonTaxable)
	);

	let summaryH = $derived(
		(hasDiscount ? SUMMARY_ROW_H + SUMMARY_PAD_H : 0) +
			SUMMARY_ROW_H * 3 +
			SUMMARY_PAD_H +
			PAYABLE_H
	);

	/**
	 * @typedef {{ rows: any[], used: number, hasTotal?: boolean, hasSummary?: boolean, bankBeside?: boolean }} Page
	 */
	let pages = $derived.by(() => {
		/** @type {Page[]} */
		const result = [{ rows: [], used: TOP_H + HEAD_H }];
		const newPage = () => {
			const page = { rows: [], used: HEAD_H };
			result.push(page);
			return page;
		};

		tableRows.forEach((row, i) => {
			let page = result[result.length - 1];
			// A section heading needs room for at least one row under it.
			const need = row.section && i < tableRows.length - 1 ? ROW_H * 2 : ROW_H;
			if (page.used + need > CONTENT_H) page = newPage();
			page.rows.push(row);
			page.used += ROW_H;
		});

		// The Subtotal row stays under the last item: if it doesn't fit, carry
		// the last row over with it.
		let last = result[result.length - 1];
		if (last.used + TOTAL_H > CONTENT_H && last.rows.length > 0) {
			const carried = last.rows.pop();
			last.used -= ROW_H;
			last = newPage();
			last.rows.push(carried);
			last.used += ROW_H;
		}
		last.hasTotal = true;
		last.used += TOTAL_H;

		// Breakdown + bank details + signature travel together. The bank details
		// go below the breakdown; if that doesn't fit, they move up beside it
		// before the whole block is pushed to a new page.
		const stackedFits =
			last.used + summaryH + (showBankDetails ? BANK_H : 0) + SIGN_H <= CONTENT_H;
		const besideFits =
			showBankDetails && last.used + Math.max(summaryH, BANK_BESIDE_H) + SIGN_H <= CONTENT_H;
		if (!stackedFits && !besideFits) {
			last = { rows: [], used: 0 };
			result.push(last);
		}
		last.hasSummary = true;
		last.bankBeside = !stackedFits && besideFits;
		return result;
	});

	onMount(async () => {
		await run();
	});

	async function run() {
		try {
			if (!receiptRef) throw new Error('Receipt element not found');
			const docTitle = 'Invoice';
			if (mode === 'download') showToast(`Downloading ${docTitle}...`, 'info', true);

			const images = await renderPages(receiptRef, {
				width: PAGE_W,
				height: PAGE_H,
				scale: RENDER_SCALE
			});
			await outputPages(images, mode, `${docTitle}-${orderDetails.id}`);
			if (mode === 'download') showToast(`${docTitle} Downloaded`, 'success', true);

			onDownloadComplete?.();
			return true;
		} catch (error) {
			console.error('PDF generation error:', error);
			onDownloadComplete?.();
			return false;
		}
	}
</script>

{#snippet itemTable(page)}
	<!-- Corners: top-left, top-right and bottom-left are rounded; bottom-right
	     stays square where the breakdown box hangs off it. -->
	{@const squareBottomRight = page.hasTotal && page.hasSummary}
	<table
		class="w-full table-fixed border-separate border-spacing-0 bg-white text-[10px] leading-3.5 text-[#262626]"
	>
		<!-- Returns widen Qty so "Qty. Rtd." fits on one line; Name gives up the space. -->
		<colgroup>
			<col style="width: {isReturn ? 12 : 8.5}%" />
			<col style="width: {isReturn ? 34 : 37.5}%" />
			<col style="width: 14.5%" />
			<col style="width: 7.5%" />
			<col style="width: 14.5%" />
			<col style="width: 17.5%" />
		</colgroup>
		<thead>
			<!-- The grey fill goes on each cell, not the row: a row background
			     ignores the cells' rounded corners and, in the page capture, paints
			     over their borders, so the top corners lost their outline. -->
			<tr class="text-[#8C8D8F] [&>th]:bg-[#F5F5F5]" style="height: {HEAD_H}px">
				<th class="rounded-tl-sm border-y border-l border-[#EDEDED] px-2 text-right font-normal"
					>{isReturn ? 'Qty. Rtd.' : 'Qty.'}</th
				>
				<th class="border-y border-l border-[#EDEDED] px-2 text-left font-normal"
					>{packagingItems.length === 0 ? 'Item Name' : 'Name'}</th
				>
				<th class="border-y border-l border-[#EDEDED] px-2 text-left font-normal">Package</th>
				<th class="border-y border-l border-[#EDEDED] px-2 text-left font-normal">Tax</th>
				<th class="border-y border-l border-[#EDEDED] px-2 text-right font-normal">Price (SR)</th>
				<th class="rounded-tr-sm border border-[#EDEDED] px-2 text-right font-normal"
					>Amount (SR)</th
				>
			</tr>
		</thead>
		<tbody>
			{#each page.rows as row, i}
				{@const isBottom = !page.hasTotal && i === page.rows.length - 1}
				{#if row.section}
					<!-- The Qty cell stays empty so the title starts where Name does
					     (pl-[9px] = the Name cell's 1px left border + its px-2). -->
					<tr style="height: {ROW_H}px">
						<td
							class="border-b border-l border-[#EDEDED] bg-[#FAFAFA] {isBottom
								? 'rounded-bl-sm'
								: ''}"
						></td>
						<td
							colspan="5"
							class="border-r border-b border-[#EDEDED] bg-[#FAFAFA] pr-2 pl-[9px] font-medium text-[#8C8D8F] {isBottom
								? 'rounded-br-sm'
								: ''}"
						>
							{row.section}
						</td>
					</tr>
				{:else}
					<tr style="height: {ROW_H}px">
						<td
							class="border-b border-l border-[#EDEDED] px-2 text-right {isBottom
								? 'rounded-bl-sm'
								: ''}">{row.qty}</td
						>
						<td class="truncate border-b border-l border-[#EDEDED] px-2">{row.name}</td>
						<td class="truncate border-b border-l border-[#EDEDED] px-2">{row.pkg}</td>
						<td class="border-b border-l border-[#EDEDED] px-2">{row.tax}</td>
						<td class="border-b border-l border-[#EDEDED] px-2 text-right">{fmt(row.price)}</td>
						<td
							class="border-x border-b border-[#EDEDED] px-2 text-right {isBottom
								? 'rounded-br-sm'
								: ''}">{fmt(row.amount)}</td
						>
					</tr>
				{/if}
			{/each}
			{#if page.hasTotal}
				<tr class="text-[12px] leading-4 font-medium" style="height: {TOTAL_H}px">
					<td class="rounded-bl-sm border-b border-l border-[#EDEDED] px-2 text-right"
						>{totalQty}</td
					>
					<td class="border-b border-l border-[#EDEDED]"></td>
					<td colspan="3" class="border-b border-l border-[#EDEDED] px-2">Subtotal</td>
					<td
						class="border-x border-b border-[#EDEDED] px-2 text-right {squareBottomRight
							? ''
							: 'rounded-br-sm'}">{fmt(subtotal)}</td
					>
				</tr>
			{/if}
		</tbody>
	</table>
{/snippet}

{#snippet bankDetails()}
	<div class="flex flex-col gap-1 text-[12px] leading-4 text-[#262626]">
		<p class="font-semibold">Bank Transfer Instructions</p>
		{#each bankRows as row}
			<!-- A wrapped value stays indented under itself, not under the label. -->
			<p class="flex gap-1">
				<span class="shrink-0 font-normal">{row.label}:</span>
				<span class="min-w-0 font-medium wrap-break-word">{row.value}</span>
			</p>
		{/each}
	</div>
{/snippet}

{#snippet summaryBox(attached)}
	<!-- Spans the Package → Amount columns, so it lines up under Subtotal. -->
	<div class="ml-auto w-[54%] shrink-0 text-[12px] leading-4 text-[#262626]">
		<div
			class="border border-[#EDEDED] bg-white {attached ? 'rounded-b-sm border-t-0' : 'rounded-sm'}"
		>
			{#if hasDiscount}
				<div
					class="flex items-center justify-between border-b border-[#EDEDED] px-2"
					style="height: {SUMMARY_ROW_H + SUMMARY_PAD_H}px"
				>
					<span class="text-[#8C8D8F]">{discountLabel(f)}</span>
					<span class="font-medium">- {fmtSR(f.discountAmount)}</span>
				</div>
			{/if}
			<div class="border-b border-[#EDEDED] px-2" style="padding-block: {SUMMARY_PAD_H / 2}px">
				<div class="flex items-center justify-between" style="height: {SUMMARY_ROW_H}px">
					<span class="text-[#8C8D8F]">Taxable Amount</span>
					<span class="font-medium">{fmtSR(f.taxable)}</span>
				</div>
				<div class="flex items-center justify-between" style="height: {SUMMARY_ROW_H}px">
					<span class="text-[#8C8D8F]">VAT Amount (15%)</span>
					<span class="font-medium">{fmtSigned(f.vat)}</span>
				</div>
				<div class="flex items-center justify-between" style="height: {SUMMARY_ROW_H}px">
					<span class="text-[#8C8D8F]">Non-Taxable Amount</span>
					<span class="font-medium">{fmtSigned(f.nonTaxable)}</span>
				</div>
			</div>
			<div
				class="flex items-center justify-between px-2 text-[14px] leading-5 font-medium"
				style="height: {PAYABLE_H}px"
			>
				<span>{isReturn ? 'Total Reimbursed' : 'Total Payable'}</span>
				<span>{fmtSR(f.total)}</span>
			</div>
		</div>
	</div>
{/snippet}

<div bind:this={receiptRef} style="position: absolute; left: -9999px; top: 0;">
	{#each pages as page, pageIndex}
		<div
			data-invoice-page
			class="flex flex-col bg-white"
			style="width: {PAGE_W}px; height: {PAGE_H}px; padding: {PAGE_PAD}px; overflow: hidden; box-sizing: border-box; letter-spacing: 0.01em;"
		>
			{#if pageIndex === 0}
				<div class="flex flex-col pb-3 text-[#262626]">
					<StandardInvoiceHeader id={orderDetails.id} rows={headerRows} {business} />

					<div class="mt-2 flex flex-col items-start gap-2">
						<span
							class="box-border flex h-6 items-center rounded-sm border border-[#EDEDED] px-1.5 py-1 text-[12px] leading-4"
						>
							Billed To
						</span>
						<div class="flex flex-col gap-0.5 text-[12px] leading-4">
							<p class="font-semibold">{orderDetails.vendor ?? '-'}</p>
							{#if billedToAddress}<p class="line-clamp-2 font-normal">{billedToAddress}</p>{/if}
						</div>
					</div>
				</div>
			{/if}

			{#if page.rows.length > 0 || page.hasTotal}
				{@render itemTable(page)}
			{/if}

			{#if page.hasSummary}
				<!-- When there isn't room below, the bank details sit to the left of the
				     breakdown, just below the Subtotal line. -->
				<div class="flex items-start gap-4">
					{#if showBankDetails && page.bankBeside}
						<div class="min-w-0 flex-1 pt-2">{@render bankDetails()}</div>
					{/if}
					{@render summaryBox(page.hasTotal)}
				</div>

				<!-- Footer: bank details (when below the breakdown) sit 24px above the
				     signature line and stay pinned to the bottom of the page with it. -->
				<div class="mt-auto flex flex-col gap-6 pt-6 pb-1 text-[12px] leading-4 text-[#262626]">
					{#if showBankDetails && !page.bankBeside}
						<div class="max-w-[46%]">{@render bankDetails()}</div>
					{/if}

					<div class="flex justify-between gap-12 font-normal">
						<div class="flex flex-1 items-end gap-1.5">
							<span class="whitespace-nowrap">{isReturn ? 'Returned By:' : 'Delivered By:'}</span>
							<span class="mb-0.5 flex-1 border-b border-[#D4D4D4]"></span>
						</div>
						<div class="flex flex-1 items-end gap-1.5">
							<span class="whitespace-nowrap">Received By:</span>
							<span class="mb-0.5 flex-1 border-b border-[#D4D4D4]"></span>
						</div>
					</div>
				</div>
			{/if}
		</div>
	{/each}
</div>
