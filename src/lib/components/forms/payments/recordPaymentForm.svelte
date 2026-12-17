<script>
    import { onMount, untrack } from 'svelte';
    import DropdownInput from '$lib/components/inputs/DropDown/dropdownInput.svelte';
    import VendorDropdownItem from '$lib/components/inputs/DropDown/vendorDropdownItem.svelte';
    import InvoiceDropdownItem from '$lib/components/inputs/DropDown/invoiceDropdownItem.svelte';
    import DropdownListPlain from '$lib/components/inputs/DropDown/dropdownListPlain.svelte';
    import { DROPDOWN_OPTION_TYPES, fetchActiveCustomOptions } from '$lib/services/customOptionsService';
    import BankDropdownItem from '$lib/components/inputs/DropDown/bankDropdownItem.svelte';
    import VendorInvoiceSummaryCard from '$lib/components/cards/vendorInvoiceSummaryCard.svelte';
    import PaymentCard from '$lib/components/cards/paymentCard.svelte';
    import CashDenominationInput from '$lib/components/cards/cashDenominationInput.svelte';
    import {
        getCurrencyConfig,
        buildDenominationRecord,
        calculateBreakdownTotal,
        toMajorUnits
    } from '$lib/utils/constants/CurrencyConstants';
    import InputField from '$lib/components/inputs/inputField.svelte';
    import RadioGroup from '$lib/components/buttons/radioGroup.svelte';
    import TextArea from '$lib/components/inputs/textArea.svelte';
    import Calendar from '$lib/components/calendar/calendar.svelte';
    import LottieLoader from '$lib/components/loading/lottieLoader.svelte';
    import { currentBusinessData, businessSettings } from '$lib/stores/globalStore';
    import { getVendorsForPayments, getOutstandingInvoicesForPayment } from '$lib/services/paymentService';
	import { BANKS_NAME_CONSTANTS } from '$lib/utils/constants/CommonConstants';
	import CalendarIcon from '$lib/components/icons/payments/calendarIcon.svelte';
	import { handleEnterKey, focusFieldById, autofocusFirstField, createAutoOpenOnFocus } from '$lib/utils/keyboardNav';
	import { matchesSearch, matchesAnySearch } from '$lib/utils/searchUtils.js';
	import { getTodayInBusinessTimezone, toBusinessDateOnly } from '$lib/utils/timezoneUtils';
	import { formatAndSplitMonetaryValue } from '$lib/utils/GlobalUtilityFunction';
	import { userPermissions } from '$lib/services/permissionsService';

    let {
        isValid = $bindable(),
        initialAmount = '',
        amount = $bindable(initialAmount),
        paymentMethod = $bindable(''),
        cashReceived = $bindable(0),
        // What's owed on the selected invoices — the bill when paying by invoice.
        selectedInvoicesTotal = $bindable(0)
    } = $props();

    const CONFIG = {
        AMOUNT: { MAX_CHARS: 20, MIN_VALUE: 0.01 },
        REFERENCE: { MAX_CHARS: 25 },
        REMARKS: { MIN_CHARS: 3, MAX_CHARS: 100 }
    };

    const MESSAGES = {
        VENDOR_REQUIRED: 'Select Vendor',
        SALES_POINT_REQUIRED: 'Select a Sales Point',
        INVOICE_REQUIRED: 'Select at least one Invoice',
        AMOUNT_REQUIRED: 'Enter Amount',
        AMOUNT_INVALID: 'Enter a valid amount',
        AMOUNT_MIN_VALUE: 'Enter an amount of SR 0.01 or more',
        PAYMENT_REQUIRED: 'Select Payment Method',
        BANK_REQUIRED: 'Select the bank on your Cheque',
        CHEQUE_DATE_REQUIRED: 'Select the date written on the Cheque',
        CHEQUE_NUMBER_REQUIRED: 'Enter the Cheque Number',
        REMARKS_MIN_CHARS: `Remarks must be at least ${CONFIG.REMARKS.MIN_CHARS} characters long`,
        REMARKS_MAX_CHARS: `Remarks cannot exceed ${CONFIG.REMARKS.MAX_CHARS} characters`
    };

    // Kept apart from the order flow's key, so each flow remembers its own last pick.
    const SALES_POINT_STORAGE_KEY = 'lastPaymentSalesPointId';

    let selectedVendor = $state('');
    let salesPointId = $state('');
    let salesPointOptions = $state([]);
    let isSalesPointDropdownOpen = $state(false);
    let selectedSalesPointLabel = $derived(
        salesPointOptions.find((o) => o.value === salesPointId)?.label || ''
    );
    let referenceNumber = $state('');
    let remarks = $state('');
    let bankId = $state('');
    let bankNameLabel = $state('');
    let chequeDate = $state(null);
    // Defaults to today and can only move backwards — a payment cannot have been
    // collected on a day that hasn't happened yet in the business's own timezone.
    let paymentDate = $state(getTodayInBusinessTimezone());
    let cashDenominationCounts = $state({});
    let cashDenominationSection = $state(null);
    let isBankDropdownOpen = $state(false);
    
    let banks = BANKS_NAME_CONSTANTS

    let activeDateTarget = $state(null);
    let showCalendar = $state(false);
    let activeCalendarButton = $state(null);
    // svelte-ignore non_reactive_update
    let calendarPopup;
    // svelte-ignore non_reactive_update
    let calendarPos = { top: 0, left: 0 };

    let isVendorDropdownOpen = $state(false);
    let isLoading = $state(true);
    let vendorOptions = $state([]);
    let vendorSearchTerm = $state('');

    let errors = $state({ 
        amount: '',
        vendor: '',
        salesPoint: '',
        invoices: '',
        referenceNumber: '',
        paymentMethod: '',
        bankName: '',
        chequeDate: '',
        remarks: ''
    });
    
    let remarksError = $derived.by(() => {
        if (paymentMethod !== 'Credit Adjustment') return '';
        const trimmed = remarks.trim();
        if (trimmed.length === 0) return '';
        if (trimmed.length < CONFIG.REMARKS.MIN_CHARS) return MESSAGES.REMARKS_MIN_CHARS;
        if (trimmed.length > CONFIG.REMARKS.MAX_CHARS) return MESSAGES.REMARKS_MAX_CHARS;
        return '';
    });

    // Over-limit shows as the user types, since the field does not truncate for
    // them. Too-short waits for submit, so the form doesn't nag through the
    // first two characters.
    $effect(() => {
        if (remarksError === MESSAGES.REMARKS_MAX_CHARS) {
            errors.remarks = remarksError;
        } else if (errors.remarks === MESSAGES.REMARKS_MAX_CHARS) {
            errors.remarks = '';
        }
    });

    // Settings > General > Record payments against invoices. The amount then comes
    // from the invoices being paid, so the amount field is hidden.
    let payByInvoice = $derived($businessSettings.pay_by_invoice);

    let invoiceOptions = $state([]);
    let selectedInvoiceIds = $state([]);
    let isInvoiceDropdownOpen = $state(false);
    let isInvoicesLoading = $state(false);
    let invoiceSearchTerm = $state('');
    // Bumped per fetch so a slow response for an earlier vendor / sales point
    // can't overwrite the list for the current one.
    let invoiceRequestId = 0;
    let invoicesVendorId = null;

    // Cash is counted at one sales point, so only cash (or no method picked yet)
    // asks for one and narrows the invoices to it. Every other method settles
    // any of the vendor's invoices.
    let needsSalesPoint = $derived(!paymentMethod || paymentMethod === 'cash');

    $effect(() => {
        const vendorId = selectedVendor;
        const pointId = needsSalesPoint ? salesPointId : null;
        const businessId = $currentBusinessData?.id;
        if (!payByInvoice) return;

        errors.invoices = '';
        const requestId = ++invoiceRequestId;

        // Another vendor's invoices are a different list altogether.
        if (vendorId !== invoicesVendorId) {
            invoicesVendorId = vendorId;
            selectedInvoiceIds = [];
            invoiceOptions = [];
        }

        if (!vendorId || (needsSalesPoint && !pointId)) {
            selectedInvoiceIds = [];
            invoiceOptions = [];
            isInvoicesLoading = false;
            return;
        }

        isInvoicesLoading = true;
        getOutstandingInvoicesForPayment(businessId, vendorId, pointId).then((invoices) => {
            if (requestId !== invoiceRequestId) return;
            invoiceOptions = invoices;
            // Switching between cash and another method widens or narrows the
            // list — keep whatever was picked that's still in it.
            selectedInvoiceIds = untrack(() => selectedInvoiceIds).filter((id) =>
                invoices.some((o) => o.value === id)
            );
            isInvoicesLoading = false;
        });
    });

    let selectedInvoiceLabel = $derived(
        selectedInvoiceIds
            .map((id) => invoiceOptions.find((o) => o.value === id)?.invoiceNumber)
            .filter(Boolean)
            .join(', ')
    );

    $effect(() => {
        const total = invoiceOptions
            .filter((o) => selectedInvoiceIds.includes(o.value))
            .reduce((sum, o) => sum + o.remainingAmount, 0);
        selectedInvoicesTotal = Math.round(total * 100) / 100;
    });

    let invoiceTotalDisplay = $derived(formatAndSplitMonetaryValue(selectedInvoicesTotal));

    let filteredInvoiceOptions = $derived.by(() => {
        if (!invoiceSearchTerm || invoiceSearchTerm === selectedInvoiceLabel) return invoiceOptions;
        return invoiceOptions.filter((o) =>
            matchesAnySearch(invoiceSearchTerm, o.invoiceNumber, o.invoiceDateLabel, o.remainingAmount)
        );
    });

    let invoiceSelectAllState = $derived(
        selectedInvoiceIds.length === 0
            ? 'none'
            : selectedInvoiceIds.length === invoiceOptions.length
                ? 'all'
                : 'partial'
    );

    // The input doubles as the search box; once the list closes it goes back to
    // naming what's selected.
    $effect(() => {
        if (!isInvoiceDropdownOpen) invoiceSearchTerm = selectedInvoiceLabel;
    });

    function toggleInvoiceSelection(id) {
        selectedInvoiceIds = selectedInvoiceIds.includes(id)
            ? selectedInvoiceIds.filter((v) => v !== id)
            : [...selectedInvoiceIds, id];
        errors.invoices = '';
    }

    function handleInvoiceSelectAll() {
        selectedInvoiceIds = invoiceSelectAllState === 'none' ? invoiceOptions.map((o) => o.value) : [];
        errors.invoices = '';
    }

    // Payment Date is shown only to Owners/Admins, and only when Settings > General >
    // Allow backdated payments is on. Otherwise the payment is recorded as of today.
    let canSetPaymentDate = $derived(
        $userPermissions.canSetPaymentDate && !!$businessSettings.allow_backdated_payments
    );
    let fieldAfterInvoices = $derived(canSetPaymentDate ? 'paymentDateButton' : 'paymentMethodCash');

    let fieldAfterSalesPoint = $derived(payByInvoice ? 'invoiceDropdown' : fieldAfterInvoices);
    let fieldAfterVendor = $derived(needsSalesPoint && !salesPointId ? 'salesPointDropdown' : fieldAfterSalesPoint);

    let cashCurrencyConfig = $derived(getCurrencyConfig($currentBusinessData?.default_currency));

    let cashDenominationRecord = $derived(
        paymentMethod === 'cash' ? buildDenominationRecord(cashDenominationCounts, cashCurrencyConfig) : null
    );

    $effect(() => {
        cashReceived =
            paymentMethod === 'cash'
                ? toMajorUnits(calculateBreakdownTotal(cashDenominationCounts, cashCurrencyConfig), cashCurrencyConfig)
                : 0;
    });

    let selectedVendorData = $derived(vendorOptions.find((opt) => opt.value === selectedVendor));

    let selectedVendorLabel = $derived(selectedVendorData?.label || '');


    let filteredVendorOptions = $derived.by(() => {
        if (!vendorSearchTerm) return vendorOptions;
        if (selectedVendorData && vendorSearchTerm.toLowerCase() === selectedVendorData.label.toLowerCase()) {
            return vendorOptions;
        }

        return vendorOptions.filter(opt => matchesSearch(opt.label, vendorSearchTerm));
    });

    let shouldShowPaymentSummary = $derived.by(() => {
        const rawAmount = amount.toString().replace(/,/g, '');
        return rawAmount.trim().length > 0 &&
            !isNaN(parseFloat(rawAmount)) &&
            parseFloat(rawAmount) >= CONFIG.AMOUNT.MIN_VALUE &&
            errors.amount === '';
    });

    onMount(async () => {
        try {
            const businessId = $currentBusinessData?.id;
            if (businessId) {
                const [fetchedVendors, fetchedSalesPoints] = await Promise.all([
                    getVendorsForPayments(businessId),
                    fetchActiveCustomOptions(DROPDOWN_OPTION_TYPES.SALES_POINT)
                ]);
                vendorOptions = fetchedVendors;
                salesPointOptions = fetchedSalesPoints.map((o) => ({ value: o.id, label: o.label }));

                // Preselect the sales point used last time, if it's still active.
                let lastSalesPointId = null;
                try {
                    lastSalesPointId = localStorage.getItem(SALES_POINT_STORAGE_KEY);
                } catch {}
                if (lastSalesPointId && salesPointOptions.some((o) => o.value === lastSalesPointId)) {
                    salesPointId = lastSalesPointId;
                }
            }
            if (initialAmount) {
                handleAmountInput({ target: { value: initialAmount } });
            }
        } catch (error) {
            console.error('Error loading vendors:', error);
        } finally {
            isLoading = false;
        }
    });

    $effect(() => {
        const rawAmount = amount.toString().replace(/,/g, '');
        const val = parseFloat(rawAmount);
        const isAmountValid = payByInvoice
            ? selectedInvoiceIds.length > 0
            : rawAmount.trim().length > 0 && !isNaN(val) && val >= CONFIG.AMOUNT.MIN_VALUE;
        let isFormValid =
            isAmountValid && selectedVendor !== '' && (!needsSalesPoint || salesPointId !== '') && paymentMethod !== '';

        if (paymentMethod === 'cheque') {
            if (!bankId || !chequeDate || !referenceNumber.trim()) {
                isFormValid = false;
            }
        }

        if (remarksError) {
            isFormValid = false;
        }

        if (payByInvoice && selectedInvoiceIds.length === 0) {
            isFormValid = false;
        }

        isValid = isFormValid;
    });

    $effect(() => {
        if (paymentMethod === 'cash' && cashDenominationSection) {
            const section = cashDenominationSection;
            requestAnimationFrame(() => {
                section.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            });
        }
    });

    $effect(() => {
        if (!isVendorDropdownOpen && selectedVendorData) {
            if (vendorSearchTerm !== selectedVendorData.label) {
                vendorSearchTerm = selectedVendorData.label;
            }
        }
    });

    $effect(() => {
        autofocusFirstField('vendorDropdown', !isLoading);
    });

    const isDateAllowed = (date) => {
        // Cheques are routinely post-dated, so their date stays unrestricted.
        if (activeDateTarget === 'cheque') return true;
        if (activeDateTarget === 'payment') {
            const today = getTodayInBusinessTimezone();
            const candidate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
            return candidate.getTime() <= today.getTime();
        }
        return true;
    };

    function handleAmountInput(e) {
        let value = e.target.value;
        let cleanVal = value.replace(/[^0-9.]/g, '');
        let parts = cleanVal.split('.');
        
        let integerPart = parts[0];
        let decimalPart = null;

        if (parts.length > 1) {
            decimalPart = parts.slice(1).join('').replace(/\./g, '');
            decimalPart = decimalPart.substring(0, 2);
        }
        integerPart = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

        let formattedValue = integerPart;
        if (decimalPart !== null) {
            formattedValue += '.' + decimalPart;
        }

        amount = formattedValue;
        if(e.target) e.target.value = formattedValue;
        const rawNum = parseFloat(cleanVal); 

        if (amount.length > 0) {
            if (!isNaN(rawNum)) {
                if (rawNum < CONFIG.AMOUNT.MIN_VALUE) {
                    errors.amount = MESSAGES.AMOUNT_MIN_VALUE;
                } else {
                    errors.amount = '';
                }
            }
        } else {
            errors.amount = '';
        }
    }

    function handleAmountBlur() {
        const trimmed = amount.trim().replace(/,/g, ''); 
        const val = parseFloat(trimmed);

        if (trimmed.length === 0) {
        } else if (isNaN(val) || val < CONFIG.AMOUNT.MIN_VALUE) {
            errors.amount =
                val < CONFIG.AMOUNT.MIN_VALUE && !isNaN(val)
                    ? MESSAGES.AMOUNT_MIN_VALUE
                    : MESSAGES.AMOUNT_INVALID;
        }
    }

    function handleRefInput() {
        if (referenceNumber.length > CONFIG.REFERENCE.MAX_CHARS) {
            referenceNumber = referenceNumber.slice(0, CONFIG.REFERENCE.MAX_CHARS);
        }
        errors.referenceNumber = '';
    }

    function handleRemarksInput() {
        // The max-length error is driven reactively; this only clears a shown
        // min-length error once the field becomes valid.
        if (errors.remarks && errors.remarks !== MESSAGES.REMARKS_MAX_CHARS) {
            errors.remarks = remarksError;
        }
    }

    function handlePaymentMethodChange() {
        if (paymentMethod) {
            errors.paymentMethod = '';
            // A "cheque number required" error doesn't apply to another method.
            errors.referenceNumber = '';
            if (paymentMethod === 'cash') {
                referenceNumber = '';
            } else {
                cashDenominationCounts = {};
                // Sales Point is hidden for this method, so its error can't be acted on.
                errors.salesPoint = '';
            }
            if (paymentMethod !== 'Credit Adjustment') {
                remarks = '';
                errors.remarks = '';
            }

            const nextFieldByMethod = {
                cheque: 'bankNameDropdown',
                'Bank Transfer': 'referenceNumberInput',
                cash: amountFieldId,
                'Credit Adjustment': amountFieldId
            };
            focusFieldById(nextFieldByMethod[paymentMethod]);
        }
    }

    // Where Enter goes after the amount: cash continues into the denomination
    // grid, Credit Adjustment into its remarks; every other method is done.
    const NEXT_FIELD_AFTER_AMOUNT = {
        cash: 'cashDenomination0',
        'Credit Adjustment': 'remarksInput'
    };

    let nextFieldAfterAmount = $derived(NEXT_FIELD_AFTER_AMOUNT[paymentMethod] ?? 'recordPaymentSubmitButton');

    // Fields that hand focus to the amount skip straight past it when it's hidden.
    let amountFieldId = $derived(payByInvoice ? nextFieldAfterAmount : 'amountInput');

    function toggleCalendar(event, targetType) {
        if (!showCalendar || activeDateTarget !== targetType) {
            const btn = event.currentTarget;
            const rect = btn.getBoundingClientRect();
            activeDateTarget = targetType;
            calendarPos = { top: rect.top + rect.height / 2, left: rect.right + 8 };
            showCalendar = true;
            activeCalendarButton = btn;
        } else {
            showCalendar = false;
            activeDateTarget = null;
            activeCalendarButton = null;
        }
    }

    const chequeDateTrigger = createAutoOpenOnFocus(
        (e) => toggleCalendar(e, 'cheque'),
        () => showCalendar && activeDateTarget === 'cheque'
    );

    const paymentDateTrigger = createAutoOpenOnFocus(
        (e) => toggleCalendar(e, 'payment'),
        () => showCalendar && activeDateTarget === 'payment'
    );

    // The one popup serves both fields, so which date it opens on, and which month
    // it lands in, follow whichever field is active.
    let calendarDate = $derived(activeDateTarget === 'payment' ? paymentDate : chequeDate);

    function handleDateSelection(date) {
        if (activeDateTarget === 'cheque') {
            chequeDate = date;
            errors.chequeDate = '';
            focusFieldById('referenceNumberInput');
        } else if (activeDateTarget === 'payment') {
            paymentDate = date;
            focusFieldById('paymentMethodCash');
        }
        showCalendar = false;
        activeDateTarget = null;
    }

    function handleOutsideClick(event) {
        if (
            showCalendar &&
            calendarPopup &&
            !calendarPopup.contains(event.target) &&
            !activeCalendarButton?.contains(event.target)
        ) {
            showCalendar = false;
            activeDateTarget = null;
        }
    }

    export function validate() {
        let isSuccess = true;
        const trimmedAmount = amount.trim().replace(/,/g, ''); 
        const numVal = parseFloat(trimmedAmount);

        if (!selectedVendor) {
            errors.vendor = MESSAGES.VENDOR_REQUIRED;
            isSuccess = false;
        } else {
            errors.vendor = '';
        }

        if (needsSalesPoint && !salesPointId) {
            errors.salesPoint = MESSAGES.SALES_POINT_REQUIRED;
            isSuccess = false;
        } else {
            errors.salesPoint = '';
        }

        if (payByInvoice && selectedInvoiceIds.length === 0) {
            errors.invoices = MESSAGES.INVOICE_REQUIRED;
            isSuccess = false;
        } else {
            errors.invoices = '';
        }

        if (payByInvoice) {
            // The amount field is hidden in this mode — the bill is whatever's
            // owed on the invoices picked, already enforced by the check above.
            errors.amount = '';
        } else if (trimmedAmount.length === 0) {
            errors.amount = MESSAGES.AMOUNT_REQUIRED;
            isSuccess = false;
        } else if (isNaN(numVal) || numVal < CONFIG.AMOUNT.MIN_VALUE) {
            errors.amount =
                numVal < CONFIG.AMOUNT.MIN_VALUE && !isNaN(numVal)
                    ? MESSAGES.AMOUNT_MIN_VALUE
                    : MESSAGES.AMOUNT_INVALID;
            isSuccess = false;
        } else {
            errors.amount = '';
        }

        errors.remarks = remarksError;
        if (remarksError) {
            isSuccess = false;
        }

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

                // PROTO: the cheque number is mandatory.
                if (!referenceNumber.trim()) {
                    errors.referenceNumber = MESSAGES.CHEQUE_NUMBER_REQUIRED;
                    isSuccess = false;
                } else {
                    errors.referenceNumber = '';
                }
            }
        }

        return isSuccess;
    }

    export function getFormData() {
        let data = {
            vendor: selectedVendor,
            vendorName: selectedVendorData?.label || '-',
            vendorCategory: selectedVendorData?.subtext || '-',
            // Kept in the form while hidden, so switching back to cash restores
            // it — but only saved on the payment when it was actually asked for.
            salesPointId: needsSalesPoint ? salesPointId : null,
            salesPointName: needsSalesPoint ? selectedSalesPointLabel : null,
            invoiceIds: payByInvoice ? selectedInvoiceIds : [],
            amount: amount.trim().replace(/,/g, ''), 
            paymentMethod: paymentMethod,
            paymentDate: toBusinessDateOnly(paymentDate),
            recordedAt: new Date().toISOString()
        };

        if (paymentMethod === 'cheque') {
            data.referenceNumber = referenceNumber.trim();
            data.bankId = bankId;
            data.bankNameLabel = bankNameLabel;
            data.chequeDate = toBusinessDateOnly(chequeDate);
        } else if (paymentMethod === 'Bank Transfer') {
            data.referenceNumber = referenceNumber.trim();
            data.bankId = null;
            data.bankNameLabel = null;
            data.chequeDate = null;
        } else {
            data.referenceNumber = null;
            data.bankId = null;
            data.bankNameLabel = null;
            data.chequeDate = null;
        }

        data.remarks = paymentMethod === 'Credit Adjustment' ? remarks.trim() || null : null;

        data.cashDenominations = cashDenominationRecord;

        return data;
    }
</script>

<svelte:window onclick={handleOutsideClick} />

<div class="relative flex h-full flex-col">
    <div class="px-1 flex flex-1 flex-col gap-3 overflow-y-auto min-h-0 w-full [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {#if isLoading}
            <div class=" flex flex-col items-center justify-center min-h-[50vh]">
                <LottieLoader text="Just a moment" />
            </div>
        {:else}
            <div class="flex flex-col gap-2">
                <div>
                    <DropdownInput
                        id="vendorDropdown"
                        nextFieldId={fieldAfterVendor}
                        title="Vendor"
                        isMandatory={true}
                        placeholder="Select or Search a Vendor"

                        isSearchable={true}
                        bind:inputValue={vendorSearchTerm}

                        bind:value={selectedVendor}
                        selectedValue={selectedVendorLabel}
                        bind:dropdownVisibility={isVendorDropdownOpen}
                        dropdownTrigger={() => (isVendorDropdownOpen = !isVendorDropdownOpen)}
                        top="68px"
                        maxHeight="232px"
                        customError={errors.vendor}
                    >
                        {#each filteredVendorOptions as option (option.value)}
                            <VendorDropdownItem
                                vendor={option}
                                isSelected={option.value === selectedVendor}
                                onclick={() => {
                                    selectedVendor = option.value;
                                    vendorSearchTerm = option.label;
                                    isVendorDropdownOpen = false;
                                    errors.vendor = '';
                                }}
                            />
                        {/each}
                        {#if filteredVendorOptions.length === 0}
                            <div class="p-3 text-center text-sm text-[#8C8D8F]">
                              No matching Vendors
                            </div>
                        {/if}
                    </DropdownInput>
                    <div class="mt-[-18px] h-5 flex items-start">
                        {#if errors.vendor}
                            <span class="text-[#E72D2D] text-sm">{errors.vendor}</span>
                        {/if}
                    </div>
                </div>

                {#if selectedVendor && selectedVendorData}
                    <div class="mt-[-18px] flex items-start">
                        <VendorInvoiceSummaryCard
                            isPaymentsModule
                            vendorName={selectedVendorData.label}
                            category={selectedVendorData.subtext}
                            amountPending={selectedVendorData.amountPending}
                            creditLimit={selectedVendorData.creditLimit || 0}
                            pendingPaymentCount={selectedVendorData.pendingPaymentCount || 0}
                            partiallyPaidCount={selectedVendorData.partiallyPaidCount || 0}
                        />
                    </div>
                {/if}
            </div>

            {#if needsSalesPoint}
            <div>
                <DropdownInput
                    id="salesPointDropdown"
                    nextFieldId={fieldAfterSalesPoint}
                    title="Sales Point"
                    isMandatory={true}
                    placeholder="Select Sales Point"
                    bind:value={salesPointId}
                    selectedValue={selectedSalesPointLabel}
                    bind:dropdownVisibility={isSalesPointDropdownOpen}
                    dropdownTrigger={() => (isSalesPointDropdownOpen = !isSalesPointDropdownOpen)}
                    top="68px"
                    maxHeight="232px"
                    customError={errors.salesPoint}
                >
                    {#if salesPointOptions.length === 0}
                        <div class="p-3 text-center text-sm text-[#8C8D8F]">
                            No Sales Points added yet
                        </div>
                    {:else}
                        {#each salesPointOptions as option (option.value)}
                            <DropdownListPlain
                                title={option.label}
                                isSelected={option.value === salesPointId}
                                handleClick={() => {
                                    salesPointId = option.value;
                                    isSalesPointDropdownOpen = false;
                                    errors.salesPoint = '';
                                    try {
                                        localStorage.setItem(SALES_POINT_STORAGE_KEY, option.value);
                                    } catch {}
                                    focusFieldById(fieldAfterSalesPoint);
                                }}
                            />
                        {/each}
                    {/if}
                </DropdownInput>
                <div class="mt-[-18px] h-5 flex items-start">
                    {#if errors.salesPoint}
                        <span class="text-[#E72D2D] text-sm">{errors.salesPoint}</span>
                    {/if}
                </div>
            </div>
            {/if}

            {#if payByInvoice}
                <div>
                    <DropdownInput
                        id="invoiceDropdown"
                        nextFieldId={fieldAfterInvoices}
                        title="Invoice"
                        isMandatory={true}
                        placeholder={isInvoicesLoading ? 'Loading Invoices...' : 'Search or Select Invoices'}
                        isSearchable={true}
                        bind:inputValue={invoiceSearchTerm}
                        selectedValue={selectedInvoiceLabel}
                        bind:dropdownVisibility={isInvoiceDropdownOpen}
                        dropdownTrigger={() => (isInvoiceDropdownOpen = !isInvoiceDropdownOpen)}
                        top="68px"
                        maxHeight="380px"
                        customError={errors.invoices}
                        hasSelectAll={filteredInvoiceOptions.length > 0}
                        selectAllState={invoiceSelectAllState}
                        onSelectAll={handleInvoiceSelectAll}
                    >
                        {#each filteredInvoiceOptions as invoice (invoice.value)}
                            <InvoiceDropdownItem
                                {invoice}
                                currency={cashCurrencyConfig.symbol}
                                isSelected={selectedInvoiceIds.includes(invoice.value)}
                                onclick={() => toggleInvoiceSelection(invoice.value)}
                            />
                        {/each}
                        {#if filteredInvoiceOptions.length === 0 && invoiceOptions.length > 0}
                            <div class="flex h-[140px] flex-col items-center justify-center gap-1 px-4 text-center">
                                <p class="text-sm font-medium text-[#262626]">No Results Found</p>
                                <p class="max-w-[200px] text-sm text-balance text-[#8C8D8F]">Try searching again with a different invoice number</p>
                            </div>
                        {:else if filteredInvoiceOptions.length === 0}
                            <div class="p-3 text-center text-sm text-[#8C8D8F]">
                                {#if !selectedVendor}
                                    Select a Vendor first
                                {:else if needsSalesPoint && !salesPointId}
                                    Select a Sales Point first
                                {:else if isInvoicesLoading}
                                    Loading...
                                {:else if invoiceOptions.length === 0}
                                    {needsSalesPoint ? 'No pending Invoices at this Sales Point' : 'No pending Invoices'}
                                {/if}
                            </div>
                        {/if}
                    </DropdownInput>
                    <div class="mt-[-18px] h-5 flex items-start">
                        {#if errors.invoices}
                            <span class="text-[#E72D2D] text-sm">{errors.invoices}</span>
                        {/if}
                    </div>
                </div>

                {#if selectedInvoiceIds.length > 0}
                    <div class="flex h-12 items-center justify-between gap-3 rounded-lg border border-[#F4F4F5] bg-white p-3">
                        <span class="text-base font-normal text-[#8C8D8F]">Invoice Total</span>
                        <span class="text-base font-medium text-[#262626]">
                            {cashCurrencyConfig.symbol} {invoiceTotalDisplay.whole}<span class="text-sm">.{invoiceTotalDisplay.decimal}</span>
                        </span>
                    </div>
                {/if}
            {/if}

            {#if canSetPaymentDate}
            <div class="relative flex flex-col">
                <!-- svelte-ignore a11y_label_has_associated_control -->
                <label class="h-5 mb-1 text-sm font-medium {showCalendar && activeDateTarget === 'payment' || paymentDate ? 'text-[#8C8D8F]' : 'text-[#262626]'} transition-colors">
                    Payment Date
                </label>

                <button
                    type="button"
                    id="paymentDateButton"
                    onclick={(e) => toggleCalendar(e, 'payment')}
                    onkeydown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            toggleCalendar(e, 'payment');
                        }
                    }}
                    {...paymentDateTrigger}
                    class="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-[#D4D4D6] bg-white px-3 py-2 text-left transition-colors hover:border-[#A4A4A6] focus:border-[#623CEA] focus:shadow-[0px_0px_0px_2px_#623CEA33] focus:outline-none"
                >
                    <span class={paymentDate ? 'text-[#262626]' : 'text-[#8C8D8F]'}>
                        {paymentDate ? paymentDate.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : 'Select Date'}
                    </span>
                    <CalendarIcon size={20} />
                </button>
                <div class="mt-0.5 h-5 flex items-start"></div>
            </div>
            {/if}

            <div class="flex flex-col">
                <RadioGroup
                    id="paymentMethodCash"
                    name="paymentMethod"
                    heading="Payment Method"
                    required
                    options={[
                        { value: 'cash', label: 'Cash' },
                        { value: 'cheque', label: 'Cheque' },
                        { value: 'Bank Transfer', label: 'Bank Transfer' },
                        { value: 'Credit Adjustment', label: 'Credit Adjustment' }
                    ]}
                    bind:value={paymentMethod}
                    columns={3}
                    onchange={handlePaymentMethodChange}
                />

                <div class="mt-1 h-5 flex items-start">
                    {#if errors.paymentMethod}
                        <span class="text-[#E72D2D] text-sm">{errors.paymentMethod}</span>
                    {/if}
                </div>
            </div>

            {#if paymentMethod === 'cheque'}
                <div class="flex flex-col gap-3 mt-[-9px]">
                    <div>
                        <DropdownInput
                            id="bankNameDropdown"
                            nextFieldId="chequeDateButton"
                            title="Bank Name"
                            isMandatory={true}
                            placeholder="Select Bank"
                            isSearchable={false}
                            bind:value={bankId}
                            selectedValue={bankNameLabel}
                            bind:dropdownVisibility={isBankDropdownOpen}
                            dropdownTrigger={() => isBankDropdownOpen = !isBankDropdownOpen}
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
                        <label class="h-5 mb-1 text-sm font-medium {showCalendar && activeDateTarget === 'cheque' || chequeDate ? 'text-[#8C8D8F]' : 'text-[#262626]'} transition-colors">
                            Cheque Date <span class="text-[#E72D2D]">*</span>
                        </label>

                        <button
                            type="button"
                            id="chequeDateButton"
                            onclick={(e) => toggleCalendar(e, 'cheque')}
                            onkeydown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    toggleCalendar(e, 'cheque');
                                }
                            }}
                            {...chequeDateTrigger}
                            class="flex h-10 w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2 text-left focus:outline-none transition-colors {errors.chequeDate ? 'border-[#E72D2D] focus:border-[#E72D2D] focus:shadow-[0px_0px_0px_2px_rgba(231,45,45,0.2)] focus:ring-[#E72D2D]' : 'border-[#D4D4D6] hover:border-[#A4A4A6] focus:border-[#623CEA] focus:shadow-[0px_0px_0px_2px_#623CEA33]'}"
                        >
                            <span class={chequeDate ? 'text-[#262626]' : 'text-[#8C8D8F]'}>
                                {chequeDate ? new Date(chequeDate).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : 'Select Date'}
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
                            id="referenceNumberInput"
                            label="Cheque Number"
                            placeholder="Enter cheque number"
                            bind:value={referenceNumber}
                            error={errors.referenceNumber}
                            oninput={handleRefInput}
                            onkeydown={(e) => handleEnterKey(e, amountFieldId)}
                        />
                    </div>
                </div>
            {:else if paymentMethod === 'Bank Transfer'}
                <div class="mt-[-9px]">
                    <InputField
                        id="referenceNumberInput"
                        label="Reference Number"
                        placeholder="Enter reference number"
                        isMandatory={false}
                        bind:value={referenceNumber}
                        error={errors.referenceNumber}
                        oninput={handleRefInput}
                        onkeydown={(e) => handleEnterKey(e, amountFieldId)}
                    />
                </div>
            {/if}

            <div class="flex flex-col gap-2">
                {#if !payByInvoice}
                    <InputField
                        id="amountInput"
                        label="Amount (in SR)"
                        placeholder="Enter Amount"
                        bind:value={amount}
                        error={errors.amount}
                        oninput={handleAmountInput}
                        onblur={handleAmountBlur}
                        onkeydown={(e) => handleEnterKey(e, nextFieldAfterAmount)}
                    />
                {/if}

                {#if !payByInvoice && shouldShowPaymentSummary}
                    <PaymentCard
                        amount={amount.replace(/,/g, '')}
                        amountPending={selectedVendorData?.amountPending || 0}
                        currency={cashCurrencyConfig.symbol}
                    />
                {/if}

                {#if paymentMethod === 'cash'}
                    <div bind:this={cashDenominationSection}>
                        <!-- svelte-ignore a11y_label_has_associated_control -->
                        <label class="text-[14px] font-medium text-[#8C8D8F]">Cash Denomination</label>
                        <div class="mt-1">
                            <CashDenominationInput
                                idPrefix="cashDenomination"
                                nextFieldId="recordPaymentSubmitButton"
                                currencyConfig={cashCurrencyConfig}
                                bind:counts={cashDenominationCounts}
                            />
                        </div>
                    </div>
                {/if}
            </div>
            {#if paymentMethod === 'Credit Adjustment'}
                <div class="">
                    <TextArea
                        id="remarksInput"
                        label="Remarks"
                        placeholder="Enter remarks"
                        isMandatory={false}
                        rows={3}
                        bind:value={remarks}
                        error={errors.remarks}
                        oninput={handleRemarksInput}
                    />
                </div>
            {/if}
        {/if}
    </div>

    {#if showCalendar}
        <div bind:this={calendarPopup} class="fixed z-50" style="top: {calendarPos.top}px; left: {calendarPos.left}px; transform: translateY(-50%);">
            <Calendar
                month={calendarDate ? calendarDate.getMonth() : new Date().getMonth()}
                year={calendarDate ? calendarDate.getFullYear() : new Date().getFullYear()}
                selectedDate={calendarDate}
                maxDate={activeDateTarget === 'payment' ? getTodayInBusinessTimezone() : null}
                onSelect={handleDateSelection}
                isDateSelectable={isDateAllowed}
            />
        </div>
    {/if}
</div>