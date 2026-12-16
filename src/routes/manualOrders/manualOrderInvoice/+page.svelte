<script>
	import { getVendorLogo } from '$lib/utils/GlobalUtilityFunction';
	import { formatDateInTimezone, formatTimeInTimezone } from '$lib/utils/timezoneUtils';
	import { isWithinCancellationWindow } from '$lib/utils/orderCancellation';
	import { canEditDeliveredOrder, wasMarkedDeliveredAtCreation } from '$lib/utils/deliveredOrderEditing.js';
	import PrimaryButton from '$lib/components/buttons/primaryButton.svelte';
	import InvoiceHeader from './InvoiceHeader.svelte';
	import InfoSummaryCard from '$lib/components/cards/infoSummaryCard.svelte';
	import InventoryItemsReadOnly from '$lib/components/tables/InventoryItemsReadOnly.svelte';
	import PaymentSummaryCard from '$lib/components/cards/paymentSummaryCard.svelte';
	import { orderDiscountFinancials, discountLabel } from '$lib/utils/invoiceSummary.js';
	import CrateCollectionVendorList from '$lib/components/tables/crateCollectionVendorList.svelte';
	import PaymentPill from '$lib/components/pill/paymentPill.svelte';
	import OrderTypePill from '$lib/components/pill/orderTypePill.svelte';
	import PDFInvoicePreview from '$lib/components/receipts/PDFInvoicePreview.svelte';
	import AlertModal from '$lib/components/modal/alertModal.svelte';
	import ReasonPromptModal from '$lib/components/modal/reasonPromptModal.svelte';
	import DeleteBinIcon from '$lib/components/icons/common/deleteBinIcon.svelte';
	import CancelOrderIcon from '$lib/components/icons/common/cancelOrderIcon.svelte';
	import InfoIcon from '$lib/components/icons/common/infoIcon.svelte';
	import PinScreenComponent from '$lib/components/forms/pinScreenComponent.svelte';
	import LottieLoader from '$lib/components/loading/lottieLoader.svelte';
	import { showToast, currentBusinessId, businessSettings } from '$lib/stores/globalStore';
	import { userPermissions, loadUserRole } from '$lib/services/permissionsService';
	import { fetchAreaLabelMap } from '$lib/services/customOptionsService';
	import { deleteOrder, cancelOrder, fetchOrderDeliveryVehicleMap } from '$lib/services/orderService';
	import { deleteCreditNote, deleteCrateCollection } from '$lib/services/creditnoteService';
	import { getVendorAreaByVendorId } from '$lib/services/pdfService';
	import { fetchVendorAddress } from '$lib/services/vendorService';
	import { getCurrentUser } from '$lib/services/Adaptor/AuthService';
	import Invoice from '$lib/components/receipts/orderInvoice.svelte';
	import CrateCollectionInvoicePdf from '$lib/components/receipts/crateCollectionInvoicePdf.svelte';
	import CrateCollectionInvoice1 from '$lib/components/receipts/crateCollectionInvoice1.svelte';
	import { INVOICE_TEMPLATES } from '$lib/utils/constants/businessSettings.js';
	import OrderHistoryDrawer from '$lib/components/drawer/orderHistoryDrawer.svelte';
	import { fly } from 'svelte/transition';
	import TooltipComponent from '$lib/components/common/tooltipComponent.svelte';
	import HeaderButton from '$lib/components/buttons/headerButton.svelte';
	import CloseCross from '$lib/components/buttons/closeCross.svelte';
	import CashCounterTooltip from '$lib/components/cards/cashCounterTooltip.svelte';
	import { fetchPaymentsForOrder, fetchOrderAllocations } from '$lib/services/paymentService';
	import {
		CREDIT_NOTE_PAYMENT_STATUS,
		CREDIT_NOTE_PAYMENT_STATUS_COLORS,
		CREDIT_NOTE_REFUND_TYPE_LABELS
	} from '$lib/utils/constants';

	let {
		onBack,
		onDelete,
		onEdit,
		orderData = null,
		activeTab = 'Delivery Pending',
		isVendorInvoicesDrawer = false,
		hideSeparator = false
	} = $props();

	let isDeliveryPending = $derived(
		activeTab === 'Delivery Pending' ||
			(activeTab === 'All' && orderData?.status === 'delivery_pending')
	);

	let isScheduled = $derived(
		activeTab === 'Delivery Scheduled' ||
			(activeTab === 'All' && orderData?.status === 'delivery_scheduled')
	);

	let isPendingPayment = $derived(
		activeTab === 'Pending Payment' ||
			(activeTab === 'All' && orderData?.status === 'pending_payment')
	);

	let isPaid = $derived(
		activeTab === 'Paid' || (activeTab === 'All' && orderData?.status === 'paid')
	);
	let isCreditNote = $derived(
        activeTab === 'Credit Note' || orderData?.mode === 'creditnotereturn'
    );

	// Cash sales reach this page with activeTab 'All' (the Cash Sales tab has no
	// pills of its own), so the order's own type is what identifies them.
	let isCashSale = $derived(!isCreditNote && orderData?.orderType === 'Cash Sales');

    let creditNoteType = $derived(orderData?.creditNoteType || orderData?.type || orderData?._raw?.creditNoteType || '');
    let isCrateCollection = $derived(isCreditNote && (creditNoteType === 'crateCollection' || creditNoteType === 'Crate Collection'));
    let scrollsBelowHeader = $derived(isCrateCollection || !isVendorInvoicesDrawer);

	let showCancelModal = $state(false);
	let showPinScreen = $state(false);
	let isProcessing = $state(false);
	let businessId = $state(null);
	let vendorArea = $state(null);
	// The vendor's saved Address, for the invoice's "Billed To" line.
	let vendorAddress = $state('');
	let areaLabelMap = $state({});

	// Resolve an area value to a label: ids map via areaLabelMap, existing labels pass through.
	const areaToLabel = (v) => (v == null ? '' : (areaLabelMap[v] || v));
	let invoiceMode = $state(null);
	let isHistoryDrawerOpen = $state(false);
	let showHistoryTooltip = $state(false);
	// Portalled like the cancellation tooltip: the icon sits at the panel's
	// right edge, and the panel clips anything nested inside it.
	let historyTooltipPos = $state({ top: 0, left: 0 });

	function openHistoryTooltip(e) {
		const rect = e.currentTarget.getBoundingClientRect();
		historyTooltipPos = { top: rect.bottom + 8, left: rect.left + rect.width / 2 };
		showHistoryTooltip = true;
	}

	let cashSalesPayment = $state(null);
	let paymentAllocations = $state([]);
	let showCashCounterTooltip = $state(false);
	let isHoveringCashCounterIcon = $state(false);
	// svelte-ignore non_reactive_update
	let cashCounterIconEl;

	let showCancellationTooltip = $state(false);
	// The info icon turns brand purple on hover, like the View History icon.
	let isCancellationIconHovered = $state(false);
	// svelte-ignore non_reactive_update
	let cancellationIconEl;
	// svelte-ignore non_reactive_update
	let cancellationTooltipEl;
	let cancellationTooltipPos = $state({ top: 0, right: 0 });

	// Portals the tooltip to <body> so it always paints above sibling
	// sections (Payment Details, ...) regardless of stacking context —
	// an absolutely-positioned tooltip nested inside the card grid was
	// getting painted under the Payment Details card next to it.
	function portal(node) {
		document.body.appendChild(node);
		return {
			destroy() {
				node.parentNode?.removeChild(node);
			}
		};
	}

	function toggleCancellationTooltip() {
		if (!showCancellationTooltip && cancellationIconEl) {
			const rect = cancellationIconEl.getBoundingClientRect();
			cancellationTooltipPos = {
				top: rect.bottom + 8,
				right: window.innerWidth - rect.right
			};
		}
		showCancellationTooltip = !showCancellationTooltip;
	}

	let paymentMethodValue = $derived(
		(orderData?.paymentMethod || orderData?._raw?.payment_method || '').toLowerCase()
	);

	// A cash sale created with its payment skipped stores '-' as the method,
	// since the column is NOT NULL. Nothing was collected, so there is no
	// payment method to show at all.
	let hasPaymentMethod = $derived(
		paymentMethodValue !== '' && paymentMethodValue !== '-'
	);

	// What the payment summary card renders is a property of the order, not of
	// the list the user arrived from. The delivery pills happen to be named
	// after statuses so passing the tab worked there, but Cash Sales has no
	// such pill — deriving it from the order's own status covers both.
	let paymentSummarySource = $derived.by(() => {
		if (isCreditNote || isCrateCollection) return activeTab;

		const status = orderData?.status ?? orderData?._raw?.status;
		if (status === 'paid') return 'Paid';
		if (status === 'pending_payment' || status === 'partially_paid') return 'Pending Payment';
		return activeTab;
	});

	function handleWindowClick(event) {
		if (showCashCounterTooltip && cashCounterIconEl && !cashCounterIconEl.contains(event.target)) {
			showCashCounterTooltip = false;
		}
		if (
			showCancellationTooltip &&
			cancellationIconEl &&
			!cancellationIconEl.contains(event.target) &&
			!(cancellationTooltipEl && cancellationTooltipEl.contains(event.target))
		) {
			showCancellationTooltip = false;
		}
	}

	function openHistoryDrawer() {
		isHistoryDrawerOpen = true;
	}

	function closeHistoryDrawer() {
		isHistoryDrawerOpen = false;
	}

	$effect(() => {
		businessId = $currentBusinessId;
		if (!businessId) {
			console.error('No business ID found in store');
		} else {
			fetchAreaLabelMap(businessId).then((map) => { areaLabelMap = map; });
			loadUserRole(businessId);
		}
	});

	// A retracted note is kept for audit, not for further work: its money is
	// already reversed and its stock already unwound, so editing or deleting it
	// again would have nothing to act on.
	let isCancelledCreditNote = $derived(
		isCreditNote && (orderData?.status || '').toLowerCase() === 'cancelled'
	);

	// Editing / deleting a credit note is limited to Owner and Admin.
	let canManageCreditNote = $derived(
		$userPermissions?.canManageCreditNotes === true && !isCancelledCreditNote
	);

	let isCancelledOrder = $derived((orderData?.status || '').toLowerCase() === 'cancelled');

	// Re-read periodically so the same-day check below flips at midnight while
	// the page stays open. An interval rather than one timeout aimed at
	// midnight: timers pause while a laptop sleeps, and this catches up on wake.
	let now = $state(new Date());
	$effect(() => {
		if (!isCashSale || isCancelledOrder) return;
		const timer = setInterval(() => (now = new Date()), 30_000);
		return () => clearInterval(timer);
	});

	// A cash sale can be cancelled once, and only on the day it was created.
	let canCancelCashSale = $derived(
		isCashSale &&
			!isCancelledOrder &&
			isWithinCancellationWindow(orderData?.createdAt || orderData?._raw?.createdat, now)
	);

	// The Edit / Delete pair: delivery-pending orders, live credit notes, and
	// unpaid orders marked delivered at creation while "Allow editing of
	// delivered Orders" is on. A cash sale never had them, so cancelling one
	// changes nothing here.
	let isMarkedDeliveredAtCreation = $derived(
		!isCreditNote && wasMarkedDeliveredAtCreation(orderData?._raw)
	);
	let canEditDelivered = $derived(
		!isCreditNote && canEditDeliveredOrder(orderData?._raw, $businessSettings)
	);
	let showEditDeleteActions = $derived(
		isDeliveryPending || canEditDelivered || (isCreditNote && canManageCreditNote)
	);

	$effect(async () => {
		if (orderData?._raw?._id) {
			vendorArea = areaToLabel(orderData.vendorArea ?? orderData?._raw?.vendorarea);
		}
	});

	$effect(() => {
		const vendorId = orderData?.vendorId ?? orderData?._raw?.vendor_id;
		vendorAddress = '';
		if (!vendorId) return;
		let cancelled = false;
		fetchVendorAddress(vendorId).then((address) => {
			if (!cancelled) vendorAddress = address;
		});
		return () => {
			cancelled = true;
		};
	});

	$effect(() => {
		const orderId = orderData?._raw?._id;
		const bizId = $currentBusinessId;
		if (!orderId || !bizId || !['cash', 'cheque', 'bank transfer'].includes(paymentMethodValue)) {
			cashSalesPayment = null;
			return;
		}
		fetchPaymentsForOrder(bizId, orderId).then((payments) => {
			// Cash needs the row carrying the counted notes; cheque / bank transfer
			// just need the payment row with its bank and reference details.
			cashSalesPayment =
				paymentMethodValue === 'cash'
					? payments.find((p) => p.cashDenominations) || null
					: payments.find((p) => (p.paymentMode || '').toLowerCase() === paymentMethodValue) ||
						payments[0] ||
						null;
		});
	});

	// Tooltip rows for a cheque / bank transfer payment method card. A bank
	// transfer has no bank or date captured, so it only shows its reference.
	let paymentDetailItems = $derived.by(() => {
		if (!cashSalesPayment) return [];
		const reference = { label: 'Reference Number', value: cashSalesPayment.referenceNumber || '-' };
		if (paymentMethodValue !== 'cheque') return [reference];
		return [
			{ label: 'Bank Name', value: cashSalesPayment.chequeBank || '-' },
			{
				label: 'Cheque Date',
				value: cashSalesPayment.chequeDate
					? new Date(cashSalesPayment.chequeDate).toLocaleDateString('en-US', {
							year: 'numeric',
							month: 'long',
							day: 'numeric'
						})
					: '-'
			},
			reference
		];
	});

	// Delivery vehicle chip. Rows from the orders list already carry it; other
	// entry points (e.g. vendor invoices) don't, so look it up from deliveries.
	let fetchedDeliveryVehicle = $state(null);
	// Every delivery status except Delivery Pending (incl. partially paid) —
	// once scheduled, an order always has a delivery date and vehicle.
	let showDeliveryInfo = $derived(
		orderDetails.orderType === 'Delivery' &&
			!isCreditNote &&
			!isDeliveryPending &&
			(orderData?.status ?? orderData?._raw?.status) !== 'delivery_pending'
	);

	$effect(() => {
		const orderId = orderData?._raw?._id;
		const bizId = $currentBusinessId;
		fetchedDeliveryVehicle = null;
		if (!orderId || !bizId || !showDeliveryInfo || orderData?.deliveryVehicle) return;

		let cancelled = false;
		fetchOrderDeliveryVehicleMap(bizId).then((map) => {
			if (!cancelled) fetchedDeliveryVehicle = map[orderId]?.vehicle ?? null;
		});
		return () => {
			cancelled = true;
		};
	});

	// Null for an order marked as delivered at creation: it never went out on a
	// delivery, so there's no vehicle and the chip is left out.
	let deliveryVehicle = $derived(orderData?.deliveryVehicle || fetchedDeliveryVehicle || null);

	// Payment log for the summary card. Runs for every order, not just cash ones,
	// so partial payments and returned cheques both show up.
	$effect(() => {
		const orderId = orderData?._raw?._id;
		const bizId = $currentBusinessId;
		if (!orderId || !bizId) {
			paymentAllocations = [];
			return;
		}

		let cancelled = false;
		fetchOrderAllocations(bizId, orderId).then(({ allocations }) => {
			// Ignore a response that resolves after the drawer moved to another order.
			if (!cancelled) paymentAllocations = allocations;
		});
		return () => {
			cancelled = true;
		};
	});

	// Offset the order was recorded with, so dates render in the creator's timezone
	// rather than whichever timezone the viewer happens to be in.
	let recordedOffset = $derived(
		orderData?.timezoneOffset ?? orderData?._raw?.timezone_offset ?? null
	);

	function formatDateStr(dateStr) {
		if (!dateStr) return '';
		const date = new Date(dateStr);
		if (isNaN(date.getTime())) return dateStr;
		return formatDateInTimezone(dateStr, recordedOffset, {
			year: 'numeric',
			month: 'long',
			day: 'numeric'
		});
	}

	// "Dec 18, 2025" — the crate collection invoice's date format.
	function formatShortDateStr(dateStr) {
		if (!dateStr) return '';
		const date = new Date(dateStr);
		if (isNaN(date.getTime())) return dateStr;
		return formatDateInTimezone(dateStr, recordedOffset, {
			year: 'numeric',
			month: 'short',
			day: 'numeric'
		});
	}

	function formatTimeStr(dateStr) {
		if (!dateStr) return '';
		const date = new Date(dateStr);
		if (isNaN(date.getTime())) return dateStr;
		return formatTimeInTimezone(dateStr, recordedOffset, 'time');
	}

	function getCategoryDisplayLabel(category) {
		if (!category) return 'Retailer';
		const labels = {
			retailer: 'Retailer',
			wholesaler: 'Wholesaler',
			hospitality: 'Hospitality',
			other: 'Other'
		};
		return labels[category?.toLowerCase()] || category;
	}

	function getPaymentStatusFromOrder(status) {
		if (status === 'partially_paid') return 'partially paid';
		if (status === 'paid') return 'paid';
		return 'unpaid';
	}

	function transformItems(rawItems) {
		if (!rawItems || rawItems.length === 0) return [];

		return rawItems.map((item) => {
			let packageStr = '-';
			if (item.quantityperpackage && item.quantityunit && item.totalpiececsperpackage) {
				packageStr = `${item.quantityperpackage}${item.quantityunit} x ${item.totalpiececsperpackage}`;
			} else if (item.package) {
				packageStr = item.package;
			}

			let amount = item.amount || item.total || 0;

			if (amount === 0 || amount === '0') {
				const quantity = parseFloat(item.quantity || item.qty || 0);
				const unitPrice = parseFloat(item.unitPrice || 0);
				amount = quantity * unitPrice;
			}

		return {
                name: item.itemName || item.name || '-',
                pkg: packageStr,
                qty: item.quantity || item.qty || 0,
                amount: parseFloat(amount) || 0,
                unitPrice: item.unitPrice ?? null,
                customPrice: !!item.customPrice,
                grossAmount: item.grossAmount ?? null,
                applyVat: item.applyVat ?? false,
                itemType: item.itemType || 'item',
                packagingMode: item.packagingMode ?? null,
                emptyCratesDeposit: item.emptyCratesDeposit ?? item.emptyCratesLoaned ?? '0',
                emptyCratesReturn: item.emptyCratesReturn ?? item.emptyCratesReturned ?? '0',
                fullCratesStandardReturn: item.fullCratesStandardReturn ?? item.fullCratesReturned ?? '0',
                fullCratesArrangedReturn: item.fullCratesArrangedReturn ?? '0'
            };
        });
        }

	function getTotalAmount(items) {
		if (!items || items.length === 0) return 0;
		return items.reduce((sum, item) => {
			const itemAmount = parseFloat(item.amount) || 0;
			return sum + itemAmount;
		}, 0);
	}

	let transformedItems = $derived(transformItems(orderData?.items));
	let totalItemsAmount = $derived(getTotalAmount(transformedItems));

	let isVendorInvoiceData = $derived(!!orderData?.vendorName && !orderData?.vendor);

	let orderDetails = $derived({
		id: orderData?.invoiceNumber || orderData?.id || '123456',

		vendor: orderData?.vendorName || orderData?.vendor || 'Atlas Digital Systems',
		vendorType: isVendorInvoiceData
			? getCategoryDisplayLabel(orderData?.vendorCategory)
			: orderData?.vendorType || 'Retailer',
		vendorLogo: 'A',
		area: vendorArea || '-',
		vendorAddress,
		salesPoint: orderData?.salesPointName ?? null,

		paymentMethod: orderData?.paymentMethod || orderData?._raw?.payment_method || '-',

		date: formatDateStr(orderData?.invoiceDate || orderData?.date || orderData?.createdAt || '-'),

		createdDate: formatDateStr(
			orderData?.createdAt || orderData?._raw?.createdat || orderData?.date || '-'
		),

		time: isVendorInvoicesDrawer
			? orderData?.paidTime || ''
			: formatTimeStr(orderData?.createdAt || orderData?._raw?.createdat || orderData?.subText || orderData?.paidTime || '-'),

		dueDate: formatDateStr(
			orderData?.dueDate || orderData?._raw?.due_date || orderData?._raw?.dueDate
		),

		deliveryDate: formatDateStr(
			isVendorInvoiceData
				? orderData?.dueDate
				: orderData?.deliveryDate || orderData?.dueDate || orderData?._raw?.delivery_date
		),

		createdBy: orderData?.createdByName || orderData?.createdBy || '',

		orderType: isCrateCollection ? 'Collection' : (isCreditNote ? 'Credit Note' : (orderData?.orderType || 'Delivery')),

		// Crate collection invoice: header info and the per-vendor table.
		collectionName: orderData?.collectionName || '',
		collectionArea: orderData?.collectionAreaLabel || '',
		collectionDate: formatShortDateStr(orderData?.collectionDate),
		collectionInvoiceDate: formatShortDateStr(orderData?.invoiceDate || orderData?.date || orderData?.createdAt),
		vendorRows: orderData?.vendorRows || [],
        creditNoteType: creditNoteType,

		// A cash sale is settled at the counter or not at all, so it reads
		// Completed / Unpaid rather than the delivery wording — matching the
		// Status column on the Cash Sales table.
		status: isCancelledOrder
			? 'Cancelled'
			: isScheduled
				? 'Delivery Scheduled'
				: isPaid
					? (isCashSale ? 'Completed' : 'Paid')
					: isPendingPayment
						? (isCashSale ? 'Unpaid' : 'Pending Payment')
						: 'Delivery Pending',

		items: transformedItems,

		financials: orderData?.financials || {
			taxable: orderData?.taxableAmount || 0,
			nonTaxable: orderData?.nonTaxableAmount || 0,
			vat: orderData?.vatAmount || 0,
			subtotal: orderData?.invoiceAmount || 0,
			total: orderData?.totalAmount || 0,
			...orderDiscountFinancials(orderData?._raw)
		},

		amountReceived: orderData?.amountReceived || 0,
		paymentStatus: isVendorInvoiceData
			? getPaymentStatusFromOrder(orderData?.status)
			: orderData?.paymentStatus || 'unpaid',
		_raw: orderData?._raw || (isVendorInvoiceData ? { _id: orderData?.id } : undefined),

		reasonForReturn: orderData?.returnReason || orderData?.reasonForReturn || orderData?.reason || '-',
        destinationWarehouseLabel: orderData?.destinationWarehouseLabel || orderData?.destinationWarehouse || '-',
        creditNotePaymentStatus:
			orderData?.status === 'cancelled'
				? CREDIT_NOTE_PAYMENT_STATUS.CANCELLED
				: orderData?.status === 'completed'
					? CREDIT_NOTE_PAYMENT_STATUS.COMPLETED
					: CREDIT_NOTE_PAYMENT_STATUS.PENDING,
        refundType: orderData?.refundType || null,
        cancellationReason: orderData?.cancellationReason || orderData?._raw?.cancellation_reason || null,
        cancelledBy: orderData?.cancelledBy || orderData?._raw?.cancelled_by_name || null
	});

	// The header summary cards, declared rather than laid out by hand so the
	// grid can size its columns to whatever this actually contains. Each entry
	// is a plain { label, value } card unless it names a `kind`, which the
	// markup below renders with its own interactive control.
	//
	// Cards that don't apply are simply absent — an order type with no due
	// date, or a cash sale whose payment hasn't been recorded — instead of
	// rendering a placeholder dash.
	let creditNoteStatusCard = $derived({
		label: 'Status',
		value: orderDetails.creditNotePaymentStatus,
		...(orderDetails.creditNotePaymentStatus === CREDIT_NOTE_PAYMENT_STATUS.CANCELLED
			? { kind: 'orderStatusCancelled' }
			: {}),
		valueColor: CREDIT_NOTE_PAYMENT_STATUS_COLORS[orderDetails.creditNotePaymentStatus]
	});

	let summaryCards = $derived.by(() => {
		if (isCrateCollection) {
			return [
				{
					label: 'Collection Date',
					value: orderData?.collectionDate ? formatDateStr(orderData.collectionDate) : '-'
				},
				{ label: 'Collection Vehicle', value: orderData?.collectionVehicle || '-' },
				{ label: 'Collection Area', value: orderData?.collectionAreaLabel || '-' },
				{ label: 'Collection Destination', value: orderData?.collectionWarehouseLabel || '-' },
				creditNoteStatusCard,
				{ label: 'Created By', value: orderDetails.createdBy }
			];
		}

		if (isCreditNote) {
			return [
				{ label: 'Reason for Return', value: orderDetails.reasonForReturn },
				{
					label: 'Return Date',
					value: orderDetails.date === '-' ? 'March 16, 2026' : orderDetails.date
				},
				...(orderDetails.reasonForReturn === 'Additional Item'
					? [{ label: 'Return Destination', value: orderDetails.destinationWarehouseLabel }]
					: []),
				{ label: 'Created By', value: orderDetails.createdBy },
				// Older notes carry no refund type, so the card is absent rather
				// than showing a dash for them.
				...(orderDetails.refundType
					? [
							{
								label: 'Refund Type',
								value:
									CREDIT_NOTE_REFUND_TYPE_LABELS[orderDetails.refundType] ??
									orderDetails.refundType
							}
						]
					: []),
				creditNoteStatusCard
			];
		}

		const isDelivery = orderDetails.orderType === 'Delivery';
		const capitalizedMethod = orderDetails.paymentMethod
			? orderDetails.paymentMethod.charAt(0).toUpperCase() + orderDetails.paymentMethod.slice(1)
			: '-';

		return [
			{ label: 'Invoice Date', value: orderDetails.date },

			// Deliveries are invoiced on terms, so they show a due date. Cash sales
			// show how the money came in — once it actually has.
			...(isDelivery
				? [{ label: 'Invoice Due Date', value: orderDetails.dueDate || '-' }]
				: hasPaymentMethod
					? [
							{
								label: 'Payment Method',
								value: capitalizedMethod,
								// Cash with a counted breakdown gets a tooltip of the notes taken;
								// cheque / bank transfer get one with their bank and reference details.
								kind: (
									paymentMethodValue === 'cash'
										? cashSalesPayment?.cashDenominations
										: cashSalesPayment
								)
									? 'paymentMethodWithCashCounter'
									: undefined
							}
						]
					: []),

			// Collected at creation time for both Delivery and Cash Sale orders.
			{ label: 'Sales Point', value: orderDetails.salesPoint || '-' },

			{ label: 'Created By', value: orderDetails.createdBy },
			{
				label: 'Order Status',
				value: orderDetails.status,
				// A cancelled order shows its cancellation reason instead of the
				// history drawer — that drawer covers a Delivery order's normal
				// status lifecycle (Scheduled -> Pending -> Paid, ...), which a
				// cancelled order never continues through, and a Cash Sale
				// settles in one step so there's no history worth a button for
				// outside of cancellation either.
				...(orderDetails.status === 'Cancelled'
					? { kind: 'orderStatusCancelled' }
					: isDelivery
						? { kind: 'orderStatusWithHistory' }
						: {}),
				// A settled cash sale reads green and a cancelled one red; every
				// other status keeps the standard card ink.
				valueColor:
					orderDetails.status === 'Completed'
						? '#0E8F53'
						: orderDetails.status === 'Cancelled'
							? '#E72D2D'
							: '#262626'
			}
		];
	});

	const handleDelete = () => {
		showCancelModal = true;
	};

	const handleEdit = () => {
		if (onEdit) {
			onEdit(orderData);
		}
	};

	const confirmCancelOrder = () => {
		showCancelModal = false;
		showPinScreen = true;
	};

	// The reason is captured before the PIN step and held until the deletion
	// actually runs, so it can be stored on the retracted record.
	let deletionReason = $state('');

	const confirmDeleteCreditNote = (reason) => {
		deletionReason = reason;
		showCancelModal = false;
		showPinScreen = true;
	};

	// Cancelling a cash sale runs through the same reason -> PIN -> perform
	// sequence as a credit note deletion; `isCancellingOrder` is what tells
	// performDeletion which of the two it is completing.
	let isCancellingOrder = $state(false);
	let showOrderCancelModal = $state(false);

	const handleCancelOrder = () => {
		isCancellingOrder = true;
		showOrderCancelModal = true;
	};

	const confirmCancelCashSale = (reason) => {
		deletionReason = reason;
		showOrderCancelModal = false;
		showPinScreen = true;
	};

	function getRecordId() {
		return isCreditNote
			? (orderData?._dbId || orderData?._raw?._id)
			: orderDetails?._raw?._id;
	}

	async function performDeletion() {
		try {
			let success = false;

			// A cancellation keeps the order and unwinds it, so it takes its own
			// path rather than the delete endpoints below.
			// Recorded on a cancelled order or retracted credit note, and shown
			// under the cancellation reason.
			// A delivered order's deletion is recorded on its vendor's ledger too.
			const currentUser = await getCurrentUser().catch(() => null);
			const cancelledBy = {
				userId: currentUser?.uid || null,
				userName: currentUser?.full_name || currentUser?.displayName || null
			};

			if (isCancellingOrder) {
				success = await cancelOrder(orderDetails._raw._id, businessId, deletionReason, cancelledBy);

				if (success) {
					showToast('Order cancelled', 'success');
					isProcessing = false;
					isCancellingOrder = false;
					// The second argument tells the list this was a cancellation,
					// so it doesn't also toast "Order deleted".
					if (onDelete) onDelete(orderDetails.id, true, deletionReason, cancelledBy.userName);
					else if (onBack) onBack();
				} else {
					showToast('Failed to cancel order', 'error');
					isProcessing = false;
				}
				return;
			}

			if (isCreditNote) {
				// Delete from credit_notes table — reverses vendor amountpending + item stock
				const creditNoteDbId = orderData?._dbId || orderData?._raw?._id;
				success = isCrateCollection
					? await deleteCrateCollection(creditNoteDbId, businessId, deletionReason, cancelledBy)
					: await deleteCreditNote(creditNoteDbId, businessId, deletionReason, cancelledBy);
			} else {
				// Delete from orders table
				success = await deleteOrder(orderDetails._raw._id, businessId, cancelledBy);
			}

			if (success) {
				showToast(isCreditNote ? 'Credit note deleted' : 'Order deleted', 'success');
				isProcessing = false;

				if (onDelete) {
					// A credit note is retracted, not removed — the list marks the
					// row cancelled in place. A deleted order really is gone.
					onDelete(orderDetails.id, isCreditNote, deletionReason, cancelledBy.userName);
				}
				if (onBack && !onDelete) {
					onBack();
				}
			} else {
				showToast(isCreditNote ? 'Failed to delete credit note' : 'Failed to delete order', 'error');
				isProcessing = false;
			}
		} catch (error) {
			console.error('Error deleting:', error);
			showToast(error.message || 'Failed to delete', 'error');
			isProcessing = false;
		}
	}

	function handlePinBack() {
		showPinScreen = false;
		showCancelModal = true;
	}

	function handleForgotPin() {
		console.log('PIN reset completed');
	}

	let pdfReceipts;
</script>

<svelte:window onclick={handleWindowClick} />

{#if showPinScreen}
	<div class="fixed inset-0 z-60 bg-[#F9FAFB]">
		<PinScreenComponent
			transactionType="deleteorder"
			{businessId}
			canSubmit={() => (!getRecordId() ? (isCreditNote ? 'Credit note ID not found.' : 'Order ID not found.') : '')}
			onBack={handlePinBack}
			onForgotPin={handleForgotPin}
			onSuccess={async (verifyPinResponse) => {
				showPinScreen = false;
				isProcessing = true;
				await performDeletion();
			}}
		/>
	</div>
{/if}

{#if isProcessing}
	<div
		class="fixed inset-0 z-60 flex h-full w-full flex-col items-center justify-center gap-2 bg-white"
	>
		<LottieLoader
			text={isCancellingOrder ? 'Cancelling Order' : isCreditNote ? 'Deleting Credit Note' : 'Deleting Order'}
		/>
	</div>
{/if}

{#if showOrderCancelModal}
	<!-- Same reason-capture modal as a credit note deletion, reworded for a
	     cancellation and shown with a single button. -->
	<ReasonPromptModal
		showModal={showOrderCancelModal}
		title="Cancellation Reason"
		description="This helps anyone viewing the order later understand why it was cancelled."
		placeholder="Enter Reason for Order Cancellation"
		confirmText="Cancel Order"
		emptyError="Enter a reason for cancelling this order"
		handleClose={() => {
			showOrderCancelModal = false;
			isCancellingOrder = false;
		}}
		handleConfirm={confirmCancelCashSale}
	>
		{#snippet icon()}
			<CancelOrderIcon size={28} />
		{/snippet}
	</ReasonPromptModal>
{/if}

{#if showCancelModal}
	{#if isCreditNote}
		<!-- A credit note is retracted rather than removed, and the reason is
		     stored on the record, so deleting one asks for it up front. -->
		<ReasonPromptModal
			showModal={showCancelModal}
			title="Delete Credit Note"
			description="Once you delete this Credit Note, this action cannot be undone. Are you sure you want to proceed?"
			placeholder="Enter Reason for deleting this Credit Note"
			confirmText="Yes, Delete"
			cancelText="No, Cancel"
			emptyError="Enter a reason for deleting this credit note"
			handleClose={() => (showCancelModal = false)}
			handleConfirm={confirmDeleteCreditNote}
		>
			{#snippet icon()}
				<DeleteBinIcon size={28} />
			{/snippet}
		</ReasonPromptModal>
	{:else}
		<AlertModal
			modalType="deleteorder"
			title="Delete Order"

			message={"Once you delete this Order, this action cannot be undone. Are you sure you want to proceed?"}
			confirmButtonTitle="Yes, Proceed"
			secondaryButtonTitle="No, Close"
			handleCancel={() => (showCancelModal = false)}
			handleConfirm={confirmCancelOrder}
		/>
	{/if}
{/if}

<PDFInvoicePreview bind:this={pdfReceipts} {orderDetails} />

{#snippet statusContent()}
    {#if isPendingPayment && !isCreditNote}
        <PaymentPill status={orderDetails.paymentStatus} />
    {/if}
{/snippet}

{#snippet actionsContent()}
    {#if canCancelCashSale}
        <PrimaryButton
            handleButtonClick={handleCancelOrder}
            buttonTitle="Cancel Order"
            buttonType="secondary"
            buttonPaddingY="10px"
            buttonPaddingX="16px"
        />
    {/if}
    {#if showEditDeleteActions}
        <PrimaryButton
            handleButtonClick={handleDelete}
            buttonTitle={isCreditNote ? "Delete Credit Note" : "Delete Order"}
            buttonType="secondary"
            buttonPaddingY="10px"
            buttonPaddingX="16px"
        />
        <PrimaryButton
            handleButtonClick={handleEdit}
            buttonTitle={isCreditNote ? "Edit Credit Note" : "Edit Order"}
            buttonPaddingY="10px"
            buttonPaddingX="16px"
        />
    {/if}
{/snippet}

<div class="flex h-full w-full flex-col">
	{#if isVendorInvoicesDrawer}
        <div
            class="sticky -top-4 z-20 -mx-4 -mt-4 mb-4 flex items-center justify-between border-b border-[#F2F4F7] bg-white px-4 py-3"
        >
            <h2 class="text-xl font-medium text-[#262626]">Invoice Details</h2>
            <CloseCross closeForm={onBack} />
        </div>
    {/if}
	<div
		class="flex w-full flex-1 flex-col gap-4 rounded-lg bg-white {isVendorInvoicesDrawer
			? 'p-4'
			: ''} {scrollsBelowHeader ? 'min-h-0' : ''}"
	>
<InvoiceHeader
            id={orderDetails.id}
            date={isCrateCollection ? null : orderDetails.createdDate}
            time={isCrateCollection ? null : orderDetails.time}
            {onBack}
            {hideSeparator}
            forceSeparator={showEditDeleteActions || canCancelCashSale}
            {isVendorInvoicesDrawer}
            status={activeTab === 'Pending Payment' ? statusContent : undefined}
            actions={showEditDeleteActions || canCancelCashSale ? actionsContent : undefined}
            creditNoteType={isCreditNote && !isCrateCollection ? (orderData?.creditNoteType || orderData?.type) : null}
        >
            {#snippet tools()}
                <HeaderButton
                    tooltipText="Download Invoice"
                    loading={invoiceMode === 'download'}
                    disabled={!!invoiceMode && invoiceMode !== 'download'}
                    type="downloadInvoice"
                    onclick={() => (invoiceMode = 'download')}
                />

                <HeaderButton
                    tooltipText="Preview Invoice"
                    loading={invoiceMode === 'preview'}
                    disabled={!!invoiceMode && invoiceMode !== 'preview'}
                    type="previewInvoice"
                    onclick={() => (invoiceMode = 'preview')}
                />

                <HeaderButton
                    tooltipText="Print Invoice"
                    type="printInvoice"
                    loading={invoiceMode === 'print'}
                    disabled={!!invoiceMode && invoiceMode !== 'print'}
                    onclick={() => (invoiceMode = 'print')}
                    translateX="-20%"
                />
            {/snippet}
        </InvoiceHeader>

		<!-- The header (number, tools, actions) stays put and the rest scrolls
		     under it. Inside the vendor invoices drawer the drawer itself
		     scrolls, so there the body keeps its normal flow. -mt-4 pt-4 trades
		     the card's 16px gap for padding, so content scrolls right up to the
		     header's divider instead of vanishing 16px below it. -->
		<div class={scrollsBelowHeader ? 'hide-scrollbar -mt-4 flex min-h-0 flex-1 flex-col gap-4 overflow-x-hidden overflow-y-auto pt-4' : 'contents'}>
		{#if isCrateCollection}
			<h2 class="text-xl text-[#262626]">{orderData?.collectionName}</h2>
		{:else}
		<div class="flex items-center justify-between">
			<div class="flex items-center gap-3">
				<img
					src={getVendorLogo(orderDetails.vendor)}
					alt={orderDetails.vendor}
					class="h-12 w-12 rounded-full object-cover"
				/>

				<div class="flex flex-col">
					<span class="overflow-hidden text-lg text-ellipsis whitespace-nowrap text-[#262626]">
						{orderDetails.vendor}
					</span>
					{#if orderDetails.vendor !== 'Cash Sale Vendor'}
						<span class="text-base text-[#8C8D8F]">
							{orderDetails.area}
						</span>
					{/if}
				</div>
			</div>

			 <!-- Cash sales are never delivered, so they carry no delivery date —
			      an unpaid one is 'pending_payment' too, which used to slip through. -->
			 <!-- An order marked delivered when it was created never went out on a
			      delivery run, so it has no run date or vehicle to show. -->
			 {#if showDeliveryInfo && isMarkedDeliveredAtCreation}
                <div class="flex items-center rounded-lg border border-[#E3E3E5] bg-[#FAFAFA] px-3 py-1.5">
                    <span class="text-base font-medium text-[#262626]">Marked as Delivered</span>
                </div>
			 {:else if showDeliveryInfo}
                <div class="flex items-center gap-3">
                    <div class="flex items-center gap-0.5 rounded-lg border border-[#E3E3E5] bg-[#FAFAFA] px-3 py-1.5">
                        <span class="text-base text-[#8C8D8F]"> Delivery Date: </span>
                        <span class="overflow-hidden text-base font-medium text-ellipsis text-[#262626]">
                            {orderDetails.deliveryDate}
                        </span>
                    </div>
                    {#if deliveryVehicle}
                        <div class="flex items-center gap-0.5 rounded-lg border border-[#E3E3E5] bg-[#FAFAFA] px-3 py-1.5">
                            <span class="text-base text-[#8C8D8F]"> Delivery Vehicle: </span>
                            <span class="overflow-hidden text-base font-medium text-ellipsis text-[#262626]">
                                {deliveryVehicle}
                            </span>
                        </div>
                    {/if}
                </div>
            {/if}
		</div>
		{/if}

		<!-- Columns follow the number of cards actually shown, so a card that
		     doesn't apply leaves no gap and the rest stretch to fill the row. A
		     collection's six cards wrap five to a row instead. -->
		<div
			class="grid w-full gap-4"
			style="grid-template-columns: repeat({isCrateCollection ? 5 : summaryCards.length}, minmax(0, 1fr));"
		>
			{#each summaryCards as card (card.label)}
				{#if card.kind === 'paymentMethodWithCashCounter'}
					<div class="relative h-full">
						<InfoSummaryCard label={card.label} value={card.value}>
							{#snippet icon()}
								<!-- svelte-ignore a11y_click_events_have_key_events -->
								<!-- svelte-ignore a11y_no_static_element_interactions -->
								<div
									bind:this={cashCounterIconEl}
									class="group flex cursor-pointer items-center justify-center gap-2 rounded-md p-0.5"
									onclick={() => (showCashCounterTooltip = !showCashCounterTooltip)}
									onmouseenter={() => (isHoveringCashCounterIcon = true)}
									onmouseleave={() => (isHoveringCashCounterIcon = false)}
								>
									<div
										class="relative rounded-md p-0.5 transition-colors {isHoveringCashCounterIcon ||
										showCashCounterTooltip
											? 'bg-[#F3F0FF]'
											: ''}"
									>
										{#if showCashCounterTooltip}
											<div class="absolute top-8 left-0 z-50">
												{#if paymentMethodValue === 'cash'}
													<CashCounterTooltip
														cashDenominations={cashSalesPayment.cashDenominations}
														billAmount={orderDetails.financials.total}
													/>
												{:else}
													<TooltipComponent
														variant="white"
														stacked
														width="260px"
														paddingX="12px"
														paddingY="12px"
														items={paymentDetailItems}
													/>
												{/if}
											</div>
										{/if}
										
										<svg
											xmlns="http://www.w3.org/2000/svg"
											width="20"
											height="20"
											viewBox="-1.25 -1.25 20 20"
											fill="none"
										>
											<path
												d="M8.75 11.95L8.75 8.75M8.75 5.55L8.742 5.55M0.749999 8.75C0.75 4.33172 4.33172 0.75 8.75 0.75C13.1683 0.750001 16.75 4.33172 16.75 8.75C16.75 13.1683 13.1683 16.75 8.75 16.75C4.33172 16.75 0.749999 13.1683 0.749999 8.75Z"
												stroke={isHoveringCashCounterIcon || showCashCounterTooltip
													? '#623CEA'
													: '#939596'}
												stroke-width="1.5"
												stroke-linecap="round"
												stroke-linejoin="round"
											/>
										</svg>
									</div>
								</div>
							{/snippet}
						</InfoSummaryCard>
					</div>
				{:else if card.kind === 'orderStatusWithHistory'}
					<div class="relative h-full">
						<InfoSummaryCard
							label={card.label}
							value={card.value}
							valueColor={card.valueColor ?? '#262626'}
						>
							{#snippet icon()}
								<!-- svelte-ignore a11y_click_events_have_key_events -->
								<!-- svelte-ignore a11y_no_static_element_interactions -->
								<div
									class="group flex cursor-pointer items-center justify-center gap-2 rounded-md p-0.5"
									onclick={openHistoryDrawer}
									onmouseenter={openHistoryTooltip}
									onmouseleave={() => (showHistoryTooltip = false)}
								>
									<div class="relative rounded-md p-0.5 transition-colors group-hover:bg-[#F3F0FF]">
										{#if showHistoryTooltip}
											<div
												use:portal
												class="pointer-events-none fixed z-9999 -translate-x-1/2"
												style="top: {historyTooltipPos.top}px; left: {historyTooltipPos.left}px;"
											>
												<TooltipComponent textContent="View History" />
											</div>
										{/if}

										<!-- 20x20 frame drawing a 16px circle: the artwork's r=7
										     circle fills 40% of a 17.5-unit viewBox, with the
										     stroke scaled down so it still renders at 1.5px. -->
										<svg
											xmlns="http://www.w3.org/2000/svg"
											width="20"
											height="20"
											viewBox="1.25 1.25 17.5 17.5"
											fill="none"
										>
											<path
												d="M9.99993 6.93982V10.6245C9.99993 10.7553 10.0667 10.877 10.1771 10.9472L12.295 12.295M17 10C17 13.866 13.866 17 10 17C6.13401 17 3 13.866 3 10C3 6.13401 6.13401 3 10 3C13.866 3 17 6.13401 17 10Z"
												stroke={showHistoryTooltip ? '#623CEA' : '#939596'}
												stroke-width="1.3125"
												stroke-linecap="round"
												stroke-linejoin="round"
											/>
										</svg>
									</div>
								</div>
							{/snippet}
						</InfoSummaryCard>
					</div>
				{:else if card.kind === 'orderStatusCancelled'}
					<div class="relative h-full">
						<InfoSummaryCard
							label={card.label}
							value={card.value}
							valueColor={card.valueColor ?? '#262626'}
						>
							{#snippet icon()}
								<!-- svelte-ignore a11y_click_events_have_key_events -->
								<!-- svelte-ignore a11y_no_static_element_interactions -->
								<div
									bind:this={cancellationIconEl}
									class="group flex cursor-pointer items-center justify-center gap-2 rounded-md p-0.5"
									onclick={toggleCancellationTooltip}
									onmouseenter={() => (isCancellationIconHovered = true)}
									onmouseleave={() => (isCancellationIconHovered = false)}
								>
									<div
										class="relative rounded-md p-0.5 transition-colors {showCancellationTooltip
											? 'bg-[#F3F0FF]'
											: 'group-hover:bg-[#F3F0FF]'}"
									>
										{#if showCancellationTooltip}
											<div
												use:portal
												bind:this={cancellationTooltipEl}
												class="fixed z-50 flex w-60 flex-col gap-1 rounded-lg bg-white p-3 shadow-[0px_0px_10px_0px_#00000014,0px_2px_4px_0px_#0000000A]"
												style="top: {cancellationTooltipPos.top}px; right: {cancellationTooltipPos.right}px;"
											>
												<span class="text-sm font-normal text-[#8C8D8F]">Cancellation Reason</span>
												<span class="text-sm font-medium text-[#262626]">{orderDetails.cancellationReason || '-'}</span>
												<span class="mt-2 text-sm font-normal text-[#8C8D8F]">Cancelled By</span>
												<span class="text-sm font-medium text-[#262626]">{orderDetails.cancelledBy || '-'}</span>
											</div>
										{/if}
										<InfoIcon
											size={20}
											color={showCancellationTooltip || isCancellationIconHovered ? '#623CEA' : '#939596'}
										/>
									</div>
								</div>
							{/snippet}
						</InfoSummaryCard>
					</div>
				{:else}
					<InfoSummaryCard
						label={card.label}
						value={card.value}
						valueColor={card.valueColor ?? '#262626'}
					/>
				{/if}
			{/each}
		</div>

	{#if !isCrateCollection}
		<div class="flex flex-1 items-stretch gap-4">
			<div class="flex w-[66%] flex-col gap-1">
				<h3 class="px-2.5 text-base font-medium text-[#262626]">Invoice Items</h3>
				 <InventoryItemsReadOnly
                    items={orderDetails.items}
                    enableStickyFooter={true}
                    {totalItemsAmount}
                    {isVendorInvoicesDrawer}
					isCreditNote={isCreditNote}
					isReviewMode={true}
					showPriceColumn={true}
                />
			</div>

			<div class="flex w-[34%] flex-col gap-1">
				<h3 class="px-2.5 text-base font-medium text-[#262626]">Payment Details</h3>

                    <PaymentSummaryCard
                        taxableAmount={orderDetails.financials.taxable}
                        nonTaxableAmount={orderDetails.financials.nonTaxable}
                        vat={orderDetails.financials.vat}
                        total={orderDetails.financials.total}
                        subtotalAmount={orderDetails.financials.subtotalAmount}
                        discountAmount={orderDetails.financials.discountAmount}
                        discountLabel={discountLabel(orderDetails.financials)}
                        amountReceived={orderDetails.amountReceived}
                        source={paymentSummarySource}
                        allocations={paymentAllocations}
                    />
                </div>
            </div>
        {:else}
            <!-- mt-2 + the gap-4 above = 24px before the heading -->
            <!-- flex-1 stretches the table to the bottom of the card when rows are few. -->
            <section class="mt-2 flex flex-1 flex-col gap-1">
                <h3 class="px-2.5 text-base font-medium text-[#262626]">Vendors & Crates</h3>
                <!-- Rows are read on mount, so remount when an edit refreshes the record. -->
                {#key orderData}
                    <CrateCollectionVendorList
                        readOnly={true}
                        showAmounts={true}
                        fillHeight={true}
                        initialRows={orderData?.vendorRows || []}
                    />
                {/key}
            </section>
        {/if}
		</div>

    </div>
</div>

{#if invoiceMode}
	{#if isCrateCollection}
		<!-- Template 2 keeps the original crate collection layout. -->
		{#if $businessSettings.invoice_template === INVOICE_TEMPLATES.STANDARD_TEMPLATE_2}
			<CrateCollectionInvoicePdf {orderDetails} mode={invoiceMode} onDownloadComplete={() => (invoiceMode = null)} />
		{:else}
			<CrateCollectionInvoice1 {orderDetails} mode={invoiceMode} onDownloadComplete={() => (invoiceMode = null)} />
		{/if}
	{:else}
		<Invoice {orderDetails} mode={invoiceMode} onDownloadComplete={() => (invoiceMode = null)} />
	{/if}
{/if}

{#if isHistoryDrawerOpen}
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="modal-overlay fixed inset-0 z-40"
		onclick={closeHistoryDrawer}
		transition:fly={{ duration: 300, opacity: 0 }}
	></div>

	<div
		class="fixed top-4 right-4 bottom-4 z-50 w-full max-w-[31.6%] overflow-y-auto rounded-2xl"
		transition:fly={{ duration: 300, x: '100%' }}
	>
		<OrderHistoryDrawer {orderData} onClose={closeHistoryDrawer} />
	</div>
{/if}