function formatDisplayDate(date) {
	return date
		? new Date(date).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
		: '';
}

function formatShortDate(date) {
	return date ? new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
}

function isSameDay(a, b) {
	return !!a && !!b && new Date(a).toDateString() === new Date(b).toDateString();
}

// Option values are usually primitives (id strings), but can be objects
// (e.g. { id, name } for vendor filters) — compare by `.id` when so, same
// convention as MCQInput's own selection matching.
function identity(value) {
	return value && typeof value === 'object' ? value.id : value;
}

function labelForValue(options, value) {
	const id = identity(value);
	const option = options.find((o) => identity(o.value) === id);
	return option?.label ?? (value && typeof value === 'object' ? value.name : value);
}

export function hasActiveFilters(values = {}) {
	return Object.values(values).some((v) => {
		if (Array.isArray(v)) return v.length > 0;
		if (v && typeof v === 'object') return !!(v.startDate || v.endDate);
		return !!v;
	});
}

export function buildFilterPills(sections = [], values = {}) {
	const pills = [];

	for (const section of sections) {
		const value = values?.[section.key];

		if (section.type === 'checkbox-list') {
			if (!value?.length) continue;

			if (value.length === 1) {
				pills.push({ key: section.key, label: labelForValue(section.options, value[0]) });
			} else {
				const labels = value.map((v) => labelForValue(section.options, v));
				pills.push({
					key: section.key,
					label: `${section.label} (${value.length})`,
					tooltipItems: labels
				});
			}
		} else if (section.type === 'date-range') {
			if (!value?.startDate && !value?.endDate) continue;

			const label =
				value.startDate && value.endDate && !isSameDay(value.startDate, value.endDate)
					? `${formatShortDate(value.startDate)} - ${formatShortDate(value.endDate)}`
					: formatDisplayDate(value.startDate || value.endDate);

			pills.push({ key: section.key, label });
		}
	}

	return pills;
}
