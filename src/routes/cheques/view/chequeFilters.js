import { BANKS_NAME_CONSTANTS } from '$lib/utils/constants/CommonConstants';

export function buildChequeFilterSections(cheques) {
	const vendors = [...new Set(cheques.map((c) => c.vendor))].sort();

	return [
		{
			key: 'vendor',
			label: 'Vendor',
			type: 'checkbox-list',
			options: vendors.map((name) => ({ label: name, value: name })),
			collapsedCount: 5
		},
		{
			key: 'bank',
			label: 'Bank',
			type: 'checkbox-list',
			options: BANKS_NAME_CONSTANTS.map((b) => ({ label: b.name, value: b.id })),
			collapsedCount: 6
		},
		{
			key: 'chequeDate',
			label: 'Cheque Date',
			type: 'date-range'
		}
	];
}

export function applyChequeFilters(cheques, filters) {
	return cheques.filter((cheque) => {
		if (filters.vendor?.length && !filters.vendor.includes(cheque.vendor)) return false;
		if (filters.bank?.length && !filters.bank.includes(cheque.bankId)) return false;

		const { startDate, endDate } = filters.chequeDate ?? {};
		if (startDate || endDate) {
			const date = new Date(cheque.chequeDate + 'T12:00:00');
			if (startDate) {
				const startOfDay = new Date(startDate);
				startOfDay.setHours(0, 0, 0, 0);
				if (date < startOfDay) return false;
			}
			if (endDate) {
				const endOfDay = new Date(endDate);
				endOfDay.setHours(23, 59, 59, 999);
				if (date > endOfDay) return false;
			}
		}
		return true;
	});
}
