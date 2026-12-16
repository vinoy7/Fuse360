import { ORDER_STATUS, ORDER_TYPE } from '$lib/utils/constants/order.js';


const DELIVERY_PENDING_LABEL = 'Delivery Pending';
const MARKED_AS_DELIVERED_LABEL = 'Marked as Delivered';

/**
 * Whether a delivery order was marked delivered when it was created, rather
 * than delivered by a delivery run. Such an order's history skips Delivery
 * Pending and goes straight to Marked as Delivered.
 *
 * @param {object} order a raw `orders` row (order_type, orderhistory)
 */
export function wasMarkedDeliveredAtCreation(order) {
	if (order?.order_type !== ORDER_TYPE.DELIVERY) return false;
	const history = Array.isArray(order.orderhistory) ? order.orderhistory : [];
	return (
		history.some((entry) => entry?.status === MARKED_AS_DELIVERED_LABEL) &&
		!history.some((entry) => entry?.status === DELIVERY_PENDING_LABEL)
	);
}

/**
 * Whether a delivered order can still be edited or deleted: the setting is on,
 * it was marked delivered at creation, and no money has been taken against it.
 * A payment (or advance credit) applied to it would have to be unwound too, so
 * those stay locked.
 *
 * @param {object} order a raw `orders` row
 * @param {object} settings the business's settings
 */
export function canEditDeliveredOrder(order, settings) {
	return (
		!!settings?.allow_delivered_order_edits &&
		order?.status === ORDER_STATUS.PENDING_PAYMENT &&
		!(Number(order.amount_received) > 0) &&
		wasMarkedDeliveredAtCreation(order)
	);
}
