<script>
	import { onMount } from 'svelte';

	let {
		month: initialMonth = new Date().getMonth(),
		year: initialYear = new Date().getFullYear(),
		selectedDate = null,
		minDate = null,
		maxDate = null,
		isDateSelectable = (date) => true,
		isDateHighlighted = (date) => false,
		highlightRangeDays = 0,
		onSelect = (date) => {},
		onInvalidSelect = (date) => {},
		onMonthChange = ({ month, year }) => {}
	} = $props();

	let month = $state(initialMonth);
	let year = $state(initialYear);
	let hoveredDate = $state(null);
	let focusedTime = $state(null);
	let gridEl = $state(null);

	const months = [
		'January',
		'February',
		'March',
		'April',
		'May',
		'June',
		'July',
		'August',
		'September',
		'October',
		'November',
		'December'
	];

	// --- DERIVED STATE ---
	let isPrevDisabled = $derived.by(() => {
		if (!minDate) return false;
		const minYear = minDate.getFullYear();
		const minMonth = minDate.getMonth();
		return year === minYear && month === minMonth;
	});

	let isNextDisabled = $derived.by(() => {
		if (!maxDate) return false;
		const maxYear = maxDate.getFullYear();
		const maxMonth = maxDate.getMonth();
		return year === maxYear && month === maxMonth;
	});

	const isToday = (y, m, d) => {
		const today = new Date();
		return today.getFullYear() === y && today.getMonth() === m && today.getDate() === d;
	};

	let calendarDates = $derived.by(() => {
		let dayone = new Date(year, month, 1).getDay();
		dayone = dayone === 0 ? 6 : dayone - 1;
		let lastdate = new Date(year, month + 1, 0).getDate();
		let dayend = new Date(year, month, lastdate).getDay();
		dayend = dayend === 0 ? 6 : dayend - 1;
		let monthlastdate = new Date(year, month, 0).getDate();
		let newCalendarDates = [];

		for (let i = dayone; i > 0; i--) {
			/* prev month */
			const d = monthlastdate - i + 1;
			newCalendarDates.push({
				day: d,
				date: new Date(year, month - 1, d, 12, 0, 0, 0),
				isInactive: true
			});
		}
		for (let i = 1; i <= lastdate; i++) {
			/* current month */
			const fullDate = new Date(year, month, i, 12, 0, 0, 0);
			let isSelected = false;
			if (selectedDate) {
				isSelected =
					selectedDate.getDate() === i &&
					selectedDate.getMonth() === month &&
					selectedDate.getFullYear() === year;
			}
			newCalendarDates.push({
				day: i,
				date: fullDate,
				isActive: isSelected,
				isInactive: false,
				isToday: isToday(year, month, i),
				isSelectable: isDateSelectable(fullDate),
				isHighlighted: isDateHighlighted(fullDate)
			});
		}
		for (let i = 1; i <= 6 - dayend; i++) {
			/* next month */
			newCalendarDates.push({ day: i,  date: new Date(year, month + 1, i, 12, 0, 0, 0), isInactive: true });
		}
		return newCalendarDates;
	});

	const goToPrevMonth = () => {
		if (isPrevDisabled) return;
		month = month === 0 ? 11 : month - 1;
		if (month === 11) year -= 1;
		onMonthChange({ month, year });
	};

	const goToNextMonth = () => {
		if (isNextDisabled) return;
		month = month === 11 ? 0 : month + 1;
		if (month === 0) year += 1;
		onMonthChange({ month, year });
	};

	const selectDate = (dateObj) => {
		if (dateObj.isInactive) return;

		if (dateObj.isSelectable) {
			onSelect(dateObj.date);
		} else {
			onInvalidSelect(dateObj.date);
		}
	};

	function isInHoverRange(dateObj) {
		if (!highlightRangeDays || !hoveredDate || dateObj.isInactive) return false;
		const start = new Date(hoveredDate);
		start.setHours(0, 0, 0, 0);
		const end = new Date(start);
		end.setDate(end.getDate() + highlightRangeDays - 1);
		const d = new Date(dateObj.date);
		d.setHours(0, 0, 0, 0);
		return d >= start && d <= end;
	}

	function handleDateMouseEnter(dateObj) {
		if (highlightRangeDays > 0 && dateObj.isSelectable && !dateObj.isInactive) {
			hoveredDate = dateObj.date;
		}
	}

	function handleDateMouseLeave() {
		if (highlightRangeDays > 0) {
			hoveredDate = null;
		}
	}

	function defaultFocusDate() {
		const activeCells = calendarDates.filter((d) => !d.isInactive && d.isSelectable);
		return (
			activeCells.find((d) => d.isActive) ||
			activeCells.find((d) => d.isToday) ||
			activeCells[0] ||
			null
		);
	}

	$effect(() => {

		const stillValid =
			focusedTime !== null &&
			calendarDates.some((d) => !d.isInactive && d.isSelectable && d.date.getTime() === focusedTime);
		if (!stillValid) {
			const fallback = defaultFocusDate();
			focusedTime = fallback ? fallback.date.getTime() : null;
		}
	});

	const MAX_SEARCH_DAYS = 366;
	function findNextSelectableDate(fromDate, step) {
		const candidate = new Date(fromDate);
		for (let i = 0; i < MAX_SEARCH_DAYS; i++) {
			const monthBefore = candidate.getMonth();
			candidate.setDate(candidate.getDate() + step);
			if (candidate.getMonth() !== monthBefore) {
				const monthsAway = (candidate.getFullYear() - year) * 12 + (candidate.getMonth() - month);
				if (step < 0 && (isPrevDisabled || monthsAway < -1)) return null;
				if (step > 0 && (isNextDisabled || monthsAway > 1)) return null;
			}
			if (isDateSelectable(candidate)) return candidate;
		}
		return null;
	}

	function moveFocus(deltaDays) {
		if (focusedTime === null) {
			const fallback = defaultFocusDate();
			focusedTime = fallback ? fallback.date.getTime() : null;
			return;
		}
		const step = deltaDays > 0 ? 1 : -1;
		const stepsToTake = Math.abs(deltaDays);
		let current = new Date(focusedTime);

		for (let i = 0; i < stepsToTake; i++) {
			const next = findNextSelectableDate(current, step);
			if (!next) return; // keep the cursor where it was rather than land on a disabled day
			current = next;
		}

		if (current.getMonth() !== month || current.getFullYear() !== year) {
			month = current.getMonth();
			year = current.getFullYear();
			onMonthChange({ month, year });
		}
		focusedTime = new Date(current.getFullYear(), current.getMonth(), current.getDate(), 12, 0, 0, 0).getTime();
	}

	function handleGridKeydown(e) {
		switch (e.key) {
			case 'ArrowLeft':
				e.preventDefault();
				moveFocus(-1);
				break;
			case 'ArrowRight':
				e.preventDefault();
				moveFocus(1);
				break;
			case 'ArrowUp':
				e.preventDefault();
				moveFocus(-7);
				break;
			case 'ArrowDown':
				e.preventDefault();
				moveFocus(7);
				break;
			case 'Enter':
			case ' ': {
				e.preventDefault();
				const focused = calendarDates.find((d) => !d.isInactive && d.date.getTime() === focusedTime);
				if (focused) selectDate(focused);
				break;
			}
		}
	}

	$effect(() => {
		if (focusedTime !== null && gridEl) {
			gridEl.focus();
		}
	});
</script>

<div class="calendar-container cursor-default">
	<div class="calendar-header">
		<p class="calendar-current-date">{months[month]} {year}</p>
		<div class="calendar-navigation">
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<span class="nav-arrow prev-arrow" onclick={goToPrevMonth} class:disabled={isPrevDisabled}>
				<svg
					width="24"
					height="24"
					viewBox="0 0 28 28"
					fill="none"
					xmlns="http://www.w3.org/2000/svg"
					><path
						d="M11 20C13.1808 18.423 15.1364 16.5771 16.8172 14.5101C17.0609 14.2103 17.0609 13.7897 16.8172 13.4899C15.1364 11.4229 13.1808 9.57701 11 8"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
					/></svg
				>
			</span>

			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<span class="nav-arrow" onclick={goToNextMonth} class:disabled={isNextDisabled}>
				<svg
					width="24"
					height="24"
					viewBox="0 0 28 28"
					fill="none"
					xmlns="http://www.w3.org/2000/svg"
					><path
						d="M11 20C13.1808 18.423 15.1364 16.5771 16.8172 14.5101C17.0609 14.2103 17.0609 13.7897 16.8172 13.4899C15.1364 11.4229 13.1808 9.57701 11 8"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
					/></svg
				>
			</span>
		</div>
	</div>

	<div class="calendar-weekdays">
		<div>Mo</div>
		<div>Tu</div>
		<div>We</div>
		<div>Th</div>
		<div>Fr</div>
		<div>Sa</div>
		<div>Su</div>
	</div>

	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		class="calendar-dates"
		bind:this={gridEl}
		tabindex="0"
		role="grid"
		onkeydown={handleGridKeydown}
	>
		{#each calendarDates as dateObj (dateObj.date.getTime())}
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<!-- svelte-ignore a11y_no_static_element_interactions -->
			<div
				class="date-cell"
				class:active={dateObj.isActive}
				class:inactive={dateObj.isInactive}
				class:today={dateObj.isToday}
				class:selectable={dateObj.isSelectable}
				class:highlighted={dateObj.isHighlighted && !dateObj.isInactive}
				class:hover-range={isInHoverRange(dateObj)}
				class:disabled={!dateObj.isSelectable && !dateObj.isInactive}
				class:focused={!dateObj.isInactive && dateObj.date.getTime() === focusedTime}
				onclick={() => selectDate(dateObj)}
				onmouseenter={() => handleDateMouseEnter(dateObj)}
				onmouseleave={handleDateMouseLeave}
			>
				{dateObj.day}
			</div>
		{/each}
	</div>
</div>

<style>
	.calendar-container {
		display: flex;
		width: 272px;
		height: 308px;
		padding: 12px;
		flex-direction: column;
		align-items: flex-start;
		gap: 20px;
		flex-shrink: 0;
		border-radius: 8px;
		background: var(--Grey-White, #ffffff);
		box-shadow: 0px 4px 32px -2px rgba(0, 0, 0, 0.06), 0px 0px 4px 0px rgba(0, 0, 0, 0.04);
		box-sizing: border-box;
	}

	.calendar-header {
		display: flex;
		justify-content: space-between;
		align-items: center;
		width: 100%;
	}

	.calendar-current-date {
		font-weight: 500;
		font-size: 16px;
		margin: 0;
	}

	.calendar-navigation {
		display: flex;
		gap: 8px;
	}
	.nav-arrow {
		display: flex;
		align-items: center;
		justify-content: center;
		height: 28px;
		width: 28px;
		cursor: pointer;
		border-radius: 6px;
		user-select: none;
		color: #939596;
		transition: all 0.2s ease-in-out;
	}

	.nav-arrow:hover {
		background-color: #f3f0ff;
		color: #623cea;
	}

	.nav-arrow.disabled {
		color: #d4d4d6;
		cursor: not-allowed;
		pointer-events: none;
	}

	.prev-arrow {
		transform: rotate(180deg);
	}

	.calendar-weekdays {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		width: 100%;
		text-align: center;
		margin-bottom: -8px;
	}

	.calendar-weekdays div {
		font-size: 14px;
		color: #262626;
		padding: 0;
	}

	.calendar-dates {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		grid-template-rows: repeat(6, 1fr);
		gap: 4px;
		width: 100%;
		flex: 1;
	}

	.date-cell {
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 12px;
		border-radius: 50%;
		position: relative;
		color: #262626;
		height: 32px;
		width: 32px;
		margin: auto;
	}

	.date-cell.today {
		display: flex;
		width: 32px;
		height: 32px;
		flex-direction: column;
		justify-content: center;
		align-items: center;
		gap: 10px;
		border-radius: 20px;
		border: 1px solid var(--Grey-200, #d4d4d6);
		color: #262626;
		font-weight: 500;
	}

	/* Make inactive dates (from prev/next month) lighter gray */
	.date-cell.inactive {
		color: #ddd;
	}

	.date-cell.active {
		background-color: #623cea;
		color: #ffffff !important;
		border: none; /* Remove the today border if selected */
	}

	.date-cell.focused:not(.active) {
		background-color: #f3f0ff;
		color: #623cea;
	}

	.date-cell.today.focused:not(.active) {
		border-color: #d4d4d6;
	}

	.calendar-dates:focus {
		outline: none;
	}

	.date-cell.highlighted:not(.inactive) {
		color: #262626;
		font-weight: 500;
	}

	/* Override for today when highlighted */
	.date-cell.today.highlighted.selectable:not(.active) {
		color: #262626 !important;
		border: 1px solid var(--Grey-200, #d4d4d6); /* Ensure border persists */
		font-weight: 500;
	}

	/* Hover effect for selectable dates */
	.date-cell.selectable:not(.active):not(.inactive):hover {
		background-color: #f3f0ff;
		color: #623cea !important;
		cursor: pointer;
		border-color: #f3f0ff; /* Blend border on hover */
	}

	/* Today keeps its grey border on hover instead of blending into the highlight */
	.date-cell.today.selectable:not(.active):hover {
		background-color: #f3f0ff;
		border-color: #d4d4d6;
	}

	/* Preview highlight for the resulting date range (e.g. week) when hovering an anchor date */
	.date-cell.hover-range:not(.active) {
		background-color: #f3f0ff;
		border-color: #f3f0ff;
	}

	/* Disabled, non-selectable dates */
	.date-cell.disabled {
		color: #d4d4d6;
		cursor: not-allowed;
	}

	.date-cell:not(.selectable):hover {
		background-color: transparent;
		color: #d4d4d6;
	}
</style>
