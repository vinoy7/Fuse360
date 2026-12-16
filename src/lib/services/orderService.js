import { supabase } from '$lib/supabaseClient';
import { orderDiscountFinancials } from '$lib/utils/invoiceSummary.js';
import { api } from '$lib/services/apiClient';
import { toActiveBoostMap, resolveCreditLimit } from '$lib/services/creditLimitBoostService';
import { ID_FORMATS, nextSequence } from '$lib/utils/constants/idFormats';
import { formatTimeInTimezone, formatDateInTimezone } from '$lib/utils/timezoneUtils';
import {
	fetchAreaLabelMap,
	resolveAreaLabel,
	fetchSalesPointLabelMap,
	resolveSalesPointLabel,
	fetchVehicleLabelMap,
	resolveVehicleLabel
} from '$lib/services/customOptionsService';
import {
	fetchVendorLabelMap,
	resolveVendorName,
	resolveVendorCategory,
	fetchVendorOptions
} from '$lib/services/vendorService';

// Cash Sales walk-in orders are created with vendorId "unknown", rewritten to
// this fixed UUID before the row is persisted (see UNKNOWN_VENDOR_UUID in
// src/routes/api/order/create-with-payment/+server.js). Resolving the display
// name from the id — rather than trusting the persisted vendor_name column —
// keeps orders created before the "Cash Sale Vendor" rename showing it too.
const UNKNOWN_VENDOR_UUID = '00000000-0000-0000-0000-000000000000';

/**
 * The sequence number the next invoice will most likely get. Display-only: the
 * form renders it with the selected sales point's location code, and the
 * authoritative number is generated server-side on create.
 */
export async function previewInvoiceSequence(businessId) {
	const format = ID_FORMATS.invoice;
	try {
		// Paged: PostgREST returns at most 1000 rows per request, so past that
		// an unpaged select silently dropped rows and could preview a number
		// that's already taken.
		const PAGE_SIZE = 1000;
		const fetchAll = async ({ table, column }) => {
			const rows = [];
			for (let from = 0; ; from += PAGE_SIZE) {
				const { data, error } = await supabase
					.from(table)
					.select(column)
					.eq('businessid', businessId)
					.order('_id', { ascending: true })
					.range(from, from + PAGE_SIZE - 1);
				if (error) throw error;
				rows.push(...(data || []).map((row) => row[column]));
				if (!data || data.length < PAGE_SIZE) return rows;
			}
		};

		const values = (await Promise.all(format.sources.map(fetchAll))).flat();

		return nextSequence(format, values);
	} catch (error) {
		console.error('Error previewing invoice number:', error);
		throw error;
	}
}

function getStatusDisplayLabel(status) {
	const labels = {
		order_created: 'Order Created',
		delivery_pending: 'Delivery Pending',
		delivery_scheduled: 'Delivery Scheduled',
		marked_as_delivered: 'Marked as Delivered',
		pending_payment: 'Pending Payment',
		partially_paid: 'Partially Paid',
		paid: 'Paid',
		completed: 'Completed',
		order_edited: 'Order Edited',
		not_delivered: 'Marked as Not Delivered',
		payment_returned: 'Payment Returned',
		payment_reversed: 'Payment Reversed',
		paid_from_advance: 'Paid',
		partially_paid_from_advance: 'Partially Paid'
	};
	return labels[status] || status;
}

function getStatusType(status) {
	const types = {
		order_created: 'created',
		delivery_pending: 'pending',
		delivery_scheduled: 'scheduled',
		marked_as_delivered: 'delivered',
		pending_payment: 'payment',
		partially_paid: 'payment',
		paid: 'paid',
		completed: 'delivered',
		order_edited: 'created',
		not_delivered: 'pending',
		payment_returned: 'payment',
		payment_reversed: 'payment',
		paid_from_advance: 'paid',
		partially_paid_from_advance: 'payment'
	};
	return types[status] || 'created';
}

export function createHistoryEntry(statusKey, userName, userId) {
	return {
		id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
		status: getStatusDisplayLabel(statusKey),
		type: getStatusType(statusKey),
		date: new Date().toISOString(),
		user: userName && userName.trim() ? userName : 'System',
		userId: userId || null
	};
}

const PARTIALLY_PAID_LABEL = getStatusDisplayLabel('partially_paid');
const PAID_LABEL = getStatusDisplayLabel('paid');

/**
 * Payment history for one order after a status change, applying the rule that
 * repeated part-payments are noise: "Partially Paid" is recorded once, no matter
 * how many instalments follow, while "Paid" is recorded every time the order is
 * actually settled. Reverting away from paid (a returned cheque) drops the stale
 * "Paid" entry so the timeline doesn't claim the order was ever completed.
 *
 * Returns the full replacement history — callers overwrite `orderhistory`
 * rather than appending to it.
 */
export function buildPaymentHistory(existingHistory, statusKey, userName, userId) {
	const history = normalizeHistory(existingHistory);
	const isPaid = statusKey === 'paid' || statusKey === 'paid_from_advance';
	const isPartial = statusKey === 'partially_paid' || statusKey === 'partially_paid_from_advance';

	if (isPartial) {
		// Already flagged as partially paid — a further instalment adds nothing.
		if (history.some((e) => e?.status === PARTIALLY_PAID_LABEL)) {
			return dropPaidEntries(history);
		}
		return [...dropPaidEntries(history), createHistoryEntry(statusKey, userName, userId)];
	}

	if (isPaid) {
		return [...history, createHistoryEntry(statusKey, userName, userId)];
	}

	// Any other terminal state (pending_payment after a full reversal) leaves no
	// payment claim standing.
	return dropPaidEntries(history);
}

function dropPaidEntries(history) {
	return history.filter((e) => e?.status !== PAID_LABEL);
}

/**
 * `orderhistory` is jsonb, but depending on the driver and how the row was
 * written it arrives either already parsed or as a JSON string. Callers replace
 * the whole column, so mistaking a string for "no history" would erase the
 * order's timeline — throw instead of silently returning an empty list.
 */
function normalizeHistory(raw) {
	if (raw == null) return [];
	if (Array.isArray(raw)) return [...raw];

	if (typeof raw === 'string') {
		const trimmed = raw.trim();
		if (trimmed === '') return [];
		const parsed = JSON.parse(trimmed);
		if (!Array.isArray(parsed)) {
			throw new Error('orderhistory parsed to a non-array; refusing to overwrite it');
		}
		return parsed;
	}

	throw new Error(`Unexpected orderhistory type: ${typeof raw}`);
}

export async function createOrderWithPayment(orderData) {
	try {
		const result = await api.order.createWithPayment(orderData);

		return result.order || null;
	} catch (error) {
		console.error('Error in createOrderWithPayment:', error);
		throw error;
	}
}

export async function createOrder(orderData) {
	try {
		const result = await api.order.create(orderData);

		return result.order || null;
	} catch (error) {
		console.error('Error creating order:', error);
		throw error;
	}
}

/**
 * Build an { [orderId]: { vehicleId, vehicle } } map from the business's
 * deliveries. Orders don't store their vehicle — it lives on the delivery that
 * scheduled them (deliveries.order_ids is JSONB, so match in JS rather than
 * with an array operator). The latest delivery wins if an order was ever in
 * more than one.
 */
export async function fetchOrderDeliveryVehicleMap(businessId) {
	if (!businessId) return {};
	try {
		const [{ data, error }, vehicleLabelMap] = await Promise.all([
			supabase
				.from('deliveries')
				.select('order_ids, delivery_vehicle, created_at')
				.eq('businessid', businessId)
				.order('created_at', { ascending: true }),
			fetchVehicleLabelMap(businessId)
		]);
		if (error) throw error;

		const map = {};
		for (const delivery of data || []) {
			if (!delivery.delivery_vehicle) continue;
			const entry = {
				vehicleId: delivery.delivery_vehicle,
				vehicle: resolveVehicleLabel(delivery.delivery_vehicle, vehicleLabelMap)
			};
			for (const orderId of delivery.order_ids || []) map[orderId] = entry;
		}
		return map;
	} catch (error) {
		console.error('Error fetching order delivery vehicles:', error);
		return {};
	}
}

/**
 * Orders for a business, optionally narrowed by status and/or order type.
 *
 * `status` may be a single key, an array of them, or null for "every status" —
 * which is what a tab showing a whole order type wants, since enumerating the
 * statuses such rows happen to hold would filter nothing while risking a new
 * one being silently dropped from the list later.
 */
export async function fetchOrdersByStatus(businessId, status = null, orderType = null) {
	try {
		// An array passes straight through, so a caller wanting several statuses
		// makes one round trip instead of one query each.
		const statusesToFetch = !status
			? null
			: Array.isArray(status)
				? status
				: status === 'pending_payment'
					? ['pending_payment', 'partially_paid']
					: [status];

		let query = supabase
			.from('orders')
			.select(
				`_id, invoice_number, invoice_date, due_date, vendor_name, vendor_category, vendor_id, vendorarea,
				sales_point_id, warehouse_id,
				items, total_amount, invoice_amount, taxable_amount, non_taxable_amount, vat_amount, amount_received,
				subtotal_amount, discount_type, discount_value, discount_amount, stock_tracked,
				status, order_type, payment_method, reference_number, createdbyname, createdby_role,
				opening_balance, closing_balance, createdat, timezone_offset, timezone, orderhistory, cancellation_reason, cancelled_by_name`
			)
			.eq('businessid', businessId);

		if (statusesToFetch) query = query.in('status', statusesToFetch);

		// Narrow server-side when the caller only wants one kind. The tables
		// filter on orderType anyway, so without this every Cash Sales load also
		// transferred every Delivery order — items JSON and all — just to
		// discard it in the browser.
		if (orderType) query = query.eq('order_type', orderType);

		const { data, error } = await query.order('createdat', { ascending: false });

		if (error) throw error;

		// Cash sales are never delivered, so skip the deliveries lookup for them.
		const [areaLabelMap, vendorLabelMap, salesPointLabelMap, deliveryVehicleMap] = await Promise.all([
			fetchAreaLabelMap(businessId),
			fetchVendorLabelMap(businessId),
			fetchSalesPointLabelMap(businessId),
			orderType === 'Cash Sales' ? {} : fetchOrderDeliveryVehicleMap(businessId)
		]);

		return (
			data?.map((order) => {
				let paymentStatus = 'unpaid';
				if (order.status === 'paid') paymentStatus = 'paid';
				else if (order.status === 'partially_paid') paymentStatus = 'partially paid';

				const rawInv = String(order.invoice_number || '');
				const displayInvoice = rawInv.toUpperCase().startsWith('INV-') ? rawInv : `INV-${rawInv}`;

				let parsedHistory = order.orderhistory || [];
				if (typeof parsedHistory === 'string') {
					try {
						parsedHistory = JSON.parse(parsedHistory);
					} catch {
						parsedHistory = [];
					}
				}

				return {
					id: displayInvoice,
					date: formatDateInTimezone(order.invoice_date, order.timezone_offset),
					subText: formatTimeInTimezone(order.createdat, order.timezone_offset, 'time'),
					vendor:
						order.vendor_id === UNKNOWN_VENDOR_UUID
							? 'Cash Sale Vendor'
							: resolveVendorName(order.vendor_id, vendorLabelMap, order.vendor_name),
					vendorType: resolveVendorCategory(order.vendor_id, vendorLabelMap, order.vendor_category),
					amount: order.total_amount,
					createdBy: order.createdbyname,
					role: order.createdby_role,
					orderType: order.order_type,
					// The order's own status key. Callers fetching several
					// statuses at once need it per row rather than stamping on
					// the one they queried for.
					status: order.status,
					paymentStatus,
					createdAt: order.createdat,
					invoiceNumber: displayInvoice,
					invoiceDate: order.invoice_date,
					dueDate: order.due_date,
					vendorId: order.vendor_id,
					vendorAreaId: order.vendorarea,
					vendorArea: resolveAreaLabel(order.vendorarea, areaLabelMap),
					salesPointId: order.sales_point_id,
					salesPointName: resolveSalesPointLabel(order.sales_point_id, salesPointLabelMap),
					deliveryVehicleId: deliveryVehicleMap[order._id]?.vehicleId ?? null,
					deliveryVehicle: deliveryVehicleMap[order._id]?.vehicle ?? null,
					items: order.items || [],
					financials: {
						taxable: order.taxable_amount || 0,
						nonTaxable: order.non_taxable_amount || 0,
						vat: order.vat_amount || 0,
						subtotal: order.invoice_amount || 0,
						total: order.total_amount || 0,
						...orderDiscountFinancials(order)
					},
					amountReceived: parseFloat(order.amount_received) || 0,
					// Outstanding balance on a part-paid order, shown under the
					// total in the order tables. Null for every other status.
					pendingAmount:
						order.status === 'partially_paid'
							? Math.max(
									(parseFloat(order.total_amount) || 0) - (parseFloat(order.amount_received) || 0),
									0
								)
							: null,
					paymentMethod: order.payment_method,
					referenceNumber: order.reference_number,
					taxableAmount: order.taxable_amount || 0,
					nonTaxableAmount: order.non_taxable_amount || 0,
					vatAmount: order.vat_amount || 0,
					openingBalance: order.opening_balance || 0,
					closingBalance: order.closing_balance || 0,
					orderHistory: parsedHistory,
					cancellationReason: order.cancellation_reason || null,
					cancelledBy: order.cancelled_by_name || null,
					_raw: order
				};
			}) || []
		);
	} catch (error) {
		console.error('Error fetching orders by status:', error);
		throw error;
	}
}

// Flat, searchable list of a business's invoice numbers (for report filters
// like a "from/to" invoice range picker) — not scoped by order status.
export async function fetchInvoiceNumbersForBusiness(businessId) {
	try {
		const { data, error } = await supabase
			.from('orders')
			.select('invoice_number')
			.eq('businessid', businessId)
			.not('invoice_number', 'is', null)
			.order('invoice_number', { ascending: true });

		if (error) throw error;

		// A business can (rarely) have more than one order sharing the same
		// invoice_number — dedupe on the normalized display value so a keyed
		// {#each} over this list never sees a repeated key.
		const seen = new Set();
		const options = [];
		for (const order of data || []) {
			if (!order.invoice_number) continue;
			const rawInv = String(order.invoice_number);
			const displayInvoice = rawInv.toUpperCase().startsWith('INV-') ? rawInv : `INV-${rawInv}`;
			if (seen.has(displayInvoice)) continue;
			seen.add(displayInvoice);
			options.push({ value: displayInvoice, label: displayInvoice });
		}
		return options;
	} catch (error) {
		console.error('Error fetching invoice numbers:', error);
		throw error;
	}
}

export async function deleteOrder(orderId, businessId, deletedBy = {}) {
	try {
		await api.order.delete({
			orderId,
			businessId,
			deletedByUserId: deletedBy.userId || null,
			deletedByName: deletedBy.userName || null
		});
		return true;
	} catch (error) {
		console.error('Error deleting order:', error);
		throw error;
	}
}

/**
 * Cancel a cash sale, keeping the row for audit.
 *
 * Returns the sale's stock to its warehouse and undoes its money: an unpaid
 * sale's placeholder payment is removed, a paid one gets a negative counter-row
 * beside the original. See /api/order/cancel.
 */
export async function cancelOrder(orderId, businessId, reason, user = {}) {
	try {
		await api.order.cancel({
			orderId,
			businessId,
			reason,
			cancelledByUserId: user.userId || null,
			cancelledByName: user.userName || null
		});
		return true;
	} catch (error) {
		console.error('Error cancelling order:', error);
		throw error;
	}
}

/**
 * Active vendors for the order, credit note and crate collection pickers,
 * sorted by name, with open-invoice counts, overdue amounts and today's credit
 * limit (boosted while a boost runs) — assembled server-side in one request.
 */
export async function getVendorsForBusiness(businessId) {
	try {
		const [{ vendors, invoiceCounts, overdueAmounts, boosts }, areaLabelMap] = await Promise.all([
			fetchVendorOptions(businessId),
			fetchAreaLabelMap(businessId)
		]);
		// Today's boosts, so the summary card and the order screen's credit check
		// both work from the limit in effect today.
		const creditLimitBoosts = toActiveBoostMap(boosts);

		return (
			vendors.map((vendor) => {
				const counts = invoiceCounts[vendor._id] || { pendingPayment: 0, partiallyPaid: 0 };
				return {
					value: vendor._id,
					label: vendor.vendorname,
					subtext: vendor.category,
					subCategory: vendor.subcategory || '-',
					vendorArea: vendor.vendorarea,
					vendorAreaLabel: resolveAreaLabel(vendor.vendorarea, areaLabelMap),
					areaLabel: resolveAreaLabel(vendor.vendorarea, areaLabelMap),
					amountPending: vendor.amountpending || 0,
					amountOverdue: overdueAmounts[vendor._id] || 0,
					// creditLimit, originalCreditLimit, isCreditLimitBoosted, creditLimitBoostPercentage
					...resolveCreditLimit(vendor.credit_limit, creditLimitBoosts[vendor._id]),
					creditPeriod: Number.isFinite(parseInt(vendor.credit_period)) ? parseInt(vendor.credit_period) : 14,
					pendingPaymentCount: counts.pendingPayment,
					partiallyPaidCount: counts.partiallyPaid,
					_raw: vendor
				};
			})
		);
	} catch (error) {
		console.error('Error fetching vendors:', error);
		return [];
	}
}

export async function updateOrder(orderData) {
	try {
		const { orderId } = orderData;
		if (!orderId) throw new Error('Order ID is required for updates');

		// Server-side, single transaction: updates the order, folds the edit
		// history entry in, and reconciles item stock (keyed on item _id) atomically.
		const result = await api.order.update(orderData);

		return result.order || null;
	} catch (error) {
		console.error('Error updating order:', error);
		throw error;
	}
}
