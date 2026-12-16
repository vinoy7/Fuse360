<script>
	import Calendar from '../calendar/calendar.svelte';
	import CalendarIcon from '../icons/dashboard/calendarIcon.svelte';

	let {
		title = 'Date Range',
		startDate = null,
		endDate = null,
		onChange
	} = $props();

	let showStartCalendar = $state(false);
	let showEndCalendar = $state(false);
	let startDateButton = $state();
	let endDateButton = $state();
	let calendarPopup = $state();
	let calendarPos = $state({ top: 0, left: 0 });

	
	const CALENDAR_HEIGHT = 308;
	const GAP = 5;

	function computeCalendarPos(buttonEl) {
		const rect = buttonEl.getBoundingClientRect();
		const spaceBelow = window.innerHeight - rect.bottom;
		const opensUpward = spaceBelow < CALENDAR_HEIGHT + GAP;
		return {
			top: opensUpward ? rect.top - CALENDAR_HEIGHT - GAP : rect.bottom + GAP,
			left: rect.left
		};
	}

	const normalizeDate = (d) => {
		const normalized = new Date(d);
		normalized.setHours(0, 0, 0, 0);
		return normalized;
	};

	function formatDisplayDate(date) {
		return date
			? new Date(date).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
			: '';
	}

	let startDateText = $derived(startDate ? formatDisplayDate(startDate) : 'Start Date');
	let endDateText = $derived(endDate ? formatDisplayDate(endDate) : 'End Date');

	function isEndDateSelectable(date) {
		if (!startDate) return false;
		return normalizeDate(date) >= normalizeDate(startDate);
	}

	function toggleStartCalendar() {
		if (!showStartCalendar && startDateButton) {
			calendarPos = computeCalendarPos(startDateButton);
			showEndCalendar = false;
			showStartCalendar = true;
		} else {
			showStartCalendar = false;
			startDateButton?.blur();
		}
	}

	function toggleEndCalendar() {
		if (!startDate) return;
		if (!showEndCalendar && endDateButton) {
			calendarPos = computeCalendarPos(endDateButton);
			showStartCalendar = false;
			showEndCalendar = true;
		} else {
			showEndCalendar = false;
			endDateButton?.blur();
		}
	}

	function handleStartSelect(date) {
		const nextStart = date;
		// End date defaults to the same day a start is first picked, and gets
		// clamped up to the new start whenever start moves past the current end.
		let nextEnd = endDate;
		if (!nextEnd || normalizeDate(nextEnd) < normalizeDate(nextStart)) {
			nextEnd = nextStart;
		}
		showStartCalendar = false;
		startDateButton?.blur();
		onChange?.({ startDate: nextStart, endDate: nextEnd });
	}

	function handleEndSelect(date) {
		showEndCalendar = false;
		endDateButton?.blur();
		onChange?.({ startDate, endDate: date });
	}

	function handleOutsideClick(event) {
		if (
			(showStartCalendar || showEndCalendar) &&
			calendarPopup &&
			!calendarPopup.contains(event.target) &&
			!startDateButton?.contains(event.target) &&
			!endDateButton?.contains(event.target)
		) {
			showStartCalendar = false;
			showEndCalendar = false;
			startDateButton?.blur();
			endDateButton?.blur();
		}
	}
</script>

<svelte:window onclickcapture={handleOutsideClick} />

<div class="flex w-full flex-col gap-3 rounded-xl border border-(--Grey-50) bg-white p-4">
	<h1 class="text-base font-medium text-(--Font-Primary)">{title}</h1>
	<div class="flex w-full items-center gap-2">
		<button
			type="button"
			bind:this={startDateButton}
			onclick={toggleStartCalendar}
			class="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-[#D4D4D6] bg-white px-3 py-2 text-left transition-colors hover:border-[#A4A4A6] focus:border-[#623CEA] focus:shadow-[0px_0px_0px_2px_#623CEA33] focus:outline-none"
		>
			<span class="text-sm {startDate ? 'text-(--Font-Primary)' : 'text-(--Font-Secondary)'}">
				{startDateText}
			</span>
			<CalendarIcon size={18} />
		</button>

		<button
			type="button"
			disabled={!startDate}
			bind:this={endDateButton}
			onclick={toggleEndCalendar}
			class="flex h-10 w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors
				{startDate
				? 'border-[#D4D4D6] bg-white hover:border-[#A4A4A6] focus:border-[#623CEA] focus:shadow-[0px_0px_0px_2px_#623CEA33] focus:outline-none'
				: 'cursor-not-allowed border-[#D4D4D6] bg-[#FAFAFA]'}"
		>
			<span class="text-sm {startDate ? (endDate ? 'text-(--Font-Primary)' : 'text-(--Font-Secondary)') : 'text-[#C1C1C3]'}">
				{endDateText}
			</span>
			<CalendarIcon size={18} color={startDate ? undefined : '#D4D4D6'} />
		</button>
	</div>
</div>

{#if showStartCalendar || showEndCalendar}
	<div bind:this={calendarPopup} class="fixed z-50" style="top: {calendarPos.top}px; left: {calendarPos.left}px;">
		{#if showStartCalendar}
			<Calendar
				month={startDate ? new Date(startDate).getMonth() : new Date().getMonth()}
				year={startDate ? new Date(startDate).getFullYear() : new Date().getFullYear()}
				selectedDate={startDate}
				onSelect={handleStartSelect}
			/>
		{/if}
		{#if showEndCalendar}
			<Calendar
				month={endDate ? new Date(endDate).getMonth() : new Date().getMonth()}
				year={endDate ? new Date(endDate).getFullYear() : new Date().getFullYear()}
				selectedDate={endDate}
				isDateSelectable={isEndDateSelectable}
				onSelect={handleEndSelect}
			/>
		{/if}
	</div>
{/if}
