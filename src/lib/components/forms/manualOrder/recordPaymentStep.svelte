<script>
	import BusinessDetailsCard from '$lib/components/cards/businessDetailsCard.svelte';
	import CashDenominationInput from '$lib/components/cards/cashDenominationInput.svelte';
	import RadioGroup from '$lib/components/buttons/radioGroup.svelte';
	import DropdownInput from '$lib/components/inputs/DropDown/dropdownInput.svelte';
	import BankDropdownItem from '$lib/components/inputs/DropDown/bankDropdownItem.svelte';
	import InputField from '$lib/components/inputs/inputField.svelte';
	import CalendarIcon from '$lib/components/icons/orders/calendarIcon.svelte';
	import Calendar from '$lib/components/calendar/calendar.svelte';
	import {
		getCurrencyConfig,
		buildDenominationRecord,
		calculateBreakdownTotal,
		toMajorUnits
	} from '$lib/utils/constants/CurrencyConstants';
	import { BANKS_NAME_CONSTANTS } from '$lib/utils/constants/CommonConstants';
	import { toBusinessDateOnly } from '$lib/utils/timezoneUtils';
	import { currentBusinessData } from '$lib/stores/globalStore';
	import { tick } from 'svelte';
	import { handleEnterKey, focusFieldById, autofocusFirstField, createAutoOpenOnFocus } from '$lib/utils/keyboardNav';

	let {
		isValid = $bindable(),
		vendorName = '-',
		// The vendor's location, shown under the name — same as the Review step.
		area = '-',
		totalAmount = 0,
		// Bound out so the parent can show the Cash Counter Calculator in the
		// sidebar once counting starts, without duplicating the denomination state.
		paymentMethod = $bindable('cash'),
		cashReceived = $bindable(0),
		// The wizard renders this in a 432px column; settling a skipped sale from
		// Payments gets a wider page, so the caller sets the width.
		contentWidth = '432px',
		// Id of the host's submit button, so Enter on the last field lands there.
		// Each host names its own — the wizard's "Create Order" or the Payments
		// page's "Record Payment".
		submitFieldId = 'wizardStep1NextButton'
	} = $props();

	const CONFIG = {
		REF: { MAX: 25 }
	};

	const MESSAGES = {
		PAYMENT_REQUIRED: 'Select a Payment Method',
		BANK_REQUIRED: 'Select Bank Name',
		CHEQUE_DATE_REQUIRED: 'Select Cheque Date'
	};

	let cashDenominationCounts = $state({});

	let referenceNumber = $state('');
	let bankId = $state('');
	let bankNameLabel = $state('');
	let chequeDate = $state(null);
	let isBankDropdownOpen = $state(false);
	let banks = BANKS_NAME_CONSTANTS;

	let showCalendar = $state(false);
	let activeCalendarButton = $state(null);
	// svelte-ignore non_reactive_update
	let calendarPopup;
	// svelte-ignore non_reactive_update
	let calendarPos = { top: 0, left: 0 };

	let errors = $state({ paymentMethod: '', bankName: '', chequeDate: '' });

	let cashCurrencyConfig = $derived(getCurrencyConfig($currentBusinessData?.default_currency));

	$effect(() => {
		let isFormValid = paymentMethod !== '';
		if (paymentMethod === 'cheque') {
			isFormValid = isFormValid && !!bankId && !!chequeDate;
		}
		isValid = isFormValid;
	});

	$effect(() => {
		cashReceived =
			paymentMethod === 'cash'
				? toMajorUnits(calculateBreakdownTotal(cashDenominationCounts, cashCurrencyConfig), cashCurrencyConfig)
				: 0;
	});

	// Where focus lands after picking a method: the first field that method
	// needs. Cash goes into the denomination grid (row 0 of CashDenominationInput).
	const FIELD_AFTER_METHOD = {
		cash: () => 'cashDenomination0',
		cheque: () => 'bankNameDropdown',
		'bank transfer': () => 'recordPaymentReferenceNumberInput'
	};

	// Fired from the radio group's onchange, which runs before Svelte has
	// re-rendered for the new method — so the field being focused (the cheque
	// dropdown, the transfer's reference input) does not exist in the DOM yet.
	// Await the flush first, otherwise the focus silently no-ops.
	async function handlePaymentMethodChange() {
		if (!paymentMethod) return;
		errors.paymentMethod = '';
		await tick();
		focusFieldById(FIELD_AFTER_METHOD[paymentMethod]?.() ?? submitFieldId);
	}

	$effect(() => {
		autofocusFirstField('paymentMethodCashRadio', true);
	});

	function handleRefInput() {
		if (referenceNumber.length > CONFIG.REF.MAX) {
			referenceNumber = referenceNumber.slice(0, CONFIG.REF.MAX);
		}
	}

	function toggleCalendar(event) {
		if (!showCalendar) {
			const btn = event.currentTarget;
			const rect = btn.getBoundingClientRect();
			calendarPos = { top: rect.top + rect.height / 2, left: rect.right + 8 };
			showCalendar = true;
			activeCalendarButton = btn;
		} else {
			showCalendar = false;
			activeCalendarButton = null;
		}
	}

	const chequeDateTrigger = createAutoOpenOnFocus(toggleCalendar, () => showCalendar);

	function handleDateSelection(date) {
		chequeDate = date;
		errors.chequeDate = '';
		showCalendar = false;
		focusFieldById('recordPaymentReferenceNumberInput');
	}

	function handleOutsideClick(event) {
		if (
			showCalendar &&
			calendarPopup &&
			!calendarPopup.contains(event.target) &&
			!activeCalendarButton?.contains(event.target)
		) {
			showCalendar = false;
		}
	}

	export function validate() {
		let isSuccess = true;

		if (!paymentMethod) {
			errors.paymentMethod = MESSAGES.PAYMENT_REQUIRED;
			isSuccess = false;
		} else {
			errors.paymentMethod = '';

			if (paymentMethod === 'cheque') {
				if (!bankId) {
					errors.bankName = MESSAGES.BANK_REQUIRED;
					isSuccess = false;
				} else {
					errors.bankName = '';
				}

				if (!chequeDate) {
					errors.chequeDate = MESSAGES.CHEQUE_DATE_REQUIRED;
					isSuccess = false;
				} else {
					errors.chequeDate = '';
				}
			}
		}

		return isSuccess;
	}

	export function getFormData() {
		const data = {
			paymentMethod,
			cashDenominations:
				paymentMethod === 'cash'
					? buildDenominationRecord(cashDenominationCounts, cashCurrencyConfig)
					: null
		};

		if (paymentMethod === 'cheque') {
			data.referenceNumber = referenceNumber.trim();
			data.bankId = bankId;
			data.bankNameLabel = bankNameLabel;
			data.chequeDate = toBusinessDateOnly(chequeDate);
		} else if (paymentMethod === 'bank transfer') {
			data.referenceNumber = referenceNumber.trim() || null;
			data.bankId = null;
			data.bankNameLabel = null;
			data.chequeDate = null;
		} else {
			data.referenceNumber = null;
			data.bankId = null;
			data.bankNameLabel = null;
			data.chequeDate = null;
		}

		return data;
	}
</script>

<svelte:window onclick={handleOutsideClick} />

<div class="relative flex h-full flex-col">
	<div
		class="pt-6 px-1 flex flex-1 flex-col gap-3 overflow-y-auto min-h-0 w-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
	>
		<div class="text-center mb-4">
			<h2 class="text-lg font-medium text-[#262626]">Record Payment</h2>
		</div>

		<div class="mx-auto flex w-full flex-col gap-2" style="max-width:{contentWidth};">
			<BusinessDetailsCard {vendorName} {area} amount={totalAmount} />

			<div
				class="flex w-full flex-col bg-white"
				style="border-radius:12px;border-width:1px;border-style:solid;border-color:#F4F4F5;gap:16px;padding:16px;"
			>
				<div class="flex flex-col gap-1">
					<RadioGroup
						id="paymentMethodCashRadio"
						name="recordPaymentMethod"
						heading="Payment Method"
						required
						options={[
							{ value: 'cash', label: 'Cash' },
							{ value: 'cheque', label: 'Cheque' },
							{ value: 'bank transfer', label: 'Bank Transfer' }
						]}
						bind:value={paymentMethod}
						columns={3}
						onchange={handlePaymentMethodChange}
					/>

					{#if errors.paymentMethod}
						<span class="mt-0.5 text-[#E72D2D] text-sm">{errors.paymentMethod}</span>
					{/if}
				</div>

				{#if paymentMethod === 'cash'}
					<div>
						<!-- svelte-ignore a11y_label_has_associated_control -->
						<label class="text-sm font-medium text-[#8C8D8F]">Cash Denomination</label>
						<div class="mt-1">
							<CashDenominationInput
								idPrefix="cashDenomination"
								nextFieldId={submitFieldId}
								currencyConfig={cashCurrencyConfig}
								bind:counts={cashDenominationCounts}
							/>
						</div>
					</div>
				{:else if paymentMethod === 'cheque'}
					<div class="flex flex-col gap-3">
						<div>
							<DropdownInput
								id="bankNameDropdown"
								nextFieldId="chequeDateButtonStep"
								title="Bank Name"
								isMandatory={true}
								placeholder="Select Bank"
								isSearchable={false}
								bind:value={bankId}
								selectedValue={bankNameLabel}
								bind:dropdownVisibility={isBankDropdownOpen}
								dropdownTrigger={() => (isBankDropdownOpen = !isBankDropdownOpen)}
								top="68px"
								maxHeight="232px"
								customError={errors.bankName}
							>
								{#each banks as bank}
									<BankDropdownItem
										{bank}
										onclick={() => {
											bankId = bank.id;
											bankNameLabel = bank.name;
											isBankDropdownOpen = false;
											errors.bankName = '';
										}}
									/>
								{/each}
							</DropdownInput>
							<div class="mt-[-18px] h-5 flex items-start">
								{#if errors.bankName}
									<span class="text-[#E72D2D] text-sm">{errors.bankName}</span>
								{/if}
							</div>
						</div>

						<div class="relative flex flex-col">
							<!-- svelte-ignore a11y_label_has_associated_control -->
							<label
								class="h-5 mb-1 text-sm font-medium {showCalendar || chequeDate
									? 'text-[#8C8D8F]'
									: 'text-[#262626]'} transition-colors"
							>
								Cheque Date <span class="text-[#E72D2D]">*</span>
							</label>

							<button
								type="button"
								id="chequeDateButtonStep"
								onclick={toggleCalendar}
								onkeydown={(e) => {
									if (e.key === 'Enter' || e.key === ' ') {
										e.preventDefault();
										toggleCalendar(e);
									}
								}}
								{...chequeDateTrigger}
								class="flex h-10 w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2 text-left focus:outline-none transition-colors {errors.chequeDate
									? 'border-[#E72D2D] focus:border-[#E72D2D] focus:shadow-[0px_0px_0px_2px_rgba(231,45,45,0.2)] focus:ring-[#E72D2D]'
									: 'border-[#D4D4D6] hover:border-[#A4A4A6] focus:border-[#623CEA] focus:shadow-[0px_0px_0px_2px_#623CEA33]'}"
							>
								<span class={chequeDate ? 'text-[#262626]' : 'text-[#8C8D8F]'}>
									{chequeDate
										? new Date(chequeDate).toLocaleDateString('en-US', {
												year: 'numeric',
												month: 'long',
												day: 'numeric'
											})
										: 'Select Date'}
								</span>
								<CalendarIcon size={20} />
							</button>
							<div class="mt-0.5 h-5 flex items-start">
								{#if errors.chequeDate}
									<span class="text-[#E72D2D] text-sm">{errors.chequeDate}</span>
								{/if}
							</div>
						</div>

						<div>
							<InputField
								id="recordPaymentReferenceNumberInput"
								label="Reference Number"
								placeholder="Enter cheque reference number"
								isMandatory={false}
								bind:value={referenceNumber}
								oninput={handleRefInput}
								onkeydown={(e) => handleEnterKey(e, submitFieldId)}
							/>
						</div>
					</div>
				{:else if paymentMethod === 'bank transfer'}
					<!-- A transfer carries no bank or dated instrument here — only the
					     reference the payer quotes. -->
					<InputField
						id="recordPaymentReferenceNumberInput"
						label="Reference Number"
						placeholder="Enter reference number"
						isMandatory={false}
						bind:value={referenceNumber}
						oninput={handleRefInput}
						onkeydown={(e) => handleEnterKey(e, submitFieldId)}
					/>
				{/if}
			</div>
		</div>

		<div class="h-24 w-full shrink-0"></div>
	</div>

	{#if showCalendar}
		<div bind:this={calendarPopup} class="fixed z-50" style="top: {calendarPos.top}px; left: {calendarPos.left}px; transform: translateY(-50%);">
			<Calendar
				month={chequeDate ? chequeDate.getMonth() : new Date().getMonth()}
				year={chequeDate ? chequeDate.getFullYear() : new Date().getFullYear()}
				selectedDate={chequeDate}
				onSelect={handleDateSelection}
				isDateSelectable={() => true}
			/>
		</div>
	{/if}
</div>
