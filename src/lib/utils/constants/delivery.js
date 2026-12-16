// A delivery row is 'scheduled' until it is run, then 'completed'. Orders
// surface this to the user as 'delivered'.

export const DELIVERY_STATUS = {
	SCHEDULED: 'scheduled',
	COMPLETED: 'completed',
	CANCELLED: 'cancelled'
};

export const DELIVERY_STATUS_LABELS = {
	[DELIVERY_STATUS.SCHEDULED]: 'Scheduled',
	[DELIVERY_STATUS.COMPLETED]: 'Completed',
	[DELIVERY_STATUS.CANCELLED]: 'Cancelled'
};

export const DELIVERY_STATUS_OPTIONS = Object.values(DELIVERY_STATUS).map((value) => ({
	value,
	label: DELIVERY_STATUS_LABELS[value]
}));

// What the order views call a completed delivery.
export const DELIVERY_DISPLAY_STATUS = {
	DELIVERED: 'delivered'
};

// How a delivery's orders were picked: by delivery area, or by vendor (the
// Vendor Group option). Stored on deliveries.deliver_to, with the picked
// vendors in deliveries.vendor_ids, so editing reopens the delivery the way it
// was made. Deliveries from before these columns have none and reopen as Area.
export const DELIVER_TO = {
	AREA: 'area',
	VENDOR_GROUP: 'vendorGroup'
};
