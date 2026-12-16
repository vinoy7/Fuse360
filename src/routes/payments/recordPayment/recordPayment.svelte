<script>
    import NavbarComponent from '$lib/components/common/navbarComponent.svelte';
    import NavigationBar from '$lib/components/bars/navigationBar.svelte';
    import RecordPaymentForm from '$lib/components/forms/payments/recordPaymentForm.svelte';
    import CashCounterCalculator from '$lib/components/cards/cashCounterCalculator.svelte';
    import PrimaryButton from '$lib/components/buttons/primaryButton.svelte';
    import { showToast, currentBusinessData, businessSettings } from '$lib/stores/globalStore';
    import LottieLoader from '$lib/components/loading/lottieLoader.svelte';
    import PaymentSuccessScreen from '$lib/components/forms/payments/paymentSuccessScreen.svelte';
    import { recordPayment } from '$lib/services/paymentService';
	import { getCurrentUser } from '$lib/services/Adaptor/AuthService';
	import { getUserRoleLabel } from '$lib/services/permissionsService';
	import { trackEvent } from '$lib/analytics';

    let { closeForm, onPaymentCreated } = $props();

    let isProcessing = $state(false);
    let showSuccessScreen = $state(false);
    let form = $state(null);
    let isFormValid = $state(false);
    let formData = $state({});
    let recordedPayment = $state(null);
    let businessId = $state(null);
    let scrollContainer = $state(null);
    let contentContainer = $state(null);
    let isOverflowing = $state(false);
    let paymentMethod = $state('');
    let amount = $state('');
    let cashReceived = $state(0);
    let selectedInvoicesTotal = $state(0);

    // Paying by invoice hides the amount field, so the bill is what's owed on
    // the invoices picked instead.
    let billAmount = $derived(
        $businessSettings.pay_by_invoice
            ? selectedInvoicesTotal
            : parseFloat(amount.toString().replace(/,/g, '')) || 0
    );

    $effect(() => {
        businessId = $currentBusinessData?.id;
    });

    $effect(() => {
        if (!scrollContainer || !contentContainer) return;
        const checkOverflow = () => {
            isOverflowing = scrollContainer.scrollHeight > scrollContainer.clientHeight + 1;
        };

        const observer = new ResizeObserver(checkOverflow);
        observer.observe(scrollContainer);
        observer.observe(contentContainer);
        checkOverflow();

        return () => observer.disconnect();
    });

    async function handleRecordClick() {
        if (isProcessing) return;

        if (form?.validate()) {
            formData = form.getFormData();
            
            isProcessing = true;
            await savePayment();
        }
    }

    async function savePayment() {
        try {
            const user = await getCurrentUser();

            if (!user?.uid) throw new Error('Not authenticated');

            const userRole = await getUserRoleLabel(businessId);

            const payment = await recordPayment({
                businessId,
                vendorId: formData.vendor,
                vendorName: formData.vendorName,
                vendorCategory: formData.vendorCategory,
                // Paying by invoice: the server computes the real amount from what's
                // still owed on these invoices — this is only a placeholder for the
                // (now unused) manual-amount path's validation on the way there.
                amount: formData.invoiceIds?.length ? billAmount : formData.amount,
                invoiceIds: formData.invoiceIds?.length ? formData.invoiceIds : undefined,
                paymentMethod: formData.paymentMethod,
                referenceNumber: formData.referenceNumber,
                bankId: formData.bankId,
                bankNameLabel: formData.bankNameLabel,
                chequeDate: formData.chequeDate,
                paymentDate: formData.paymentDate,
                salesPointId: formData.salesPointId,
                remarks: formData.remarks,
                cashDenominations: formData.cashDenominations,
                paymentType: 'Delivery',
                recordedByUserId: user.uid,
                recordedByName: user.full_name || user.displayName || 'Admin',
                recordedByRole: userRole
            });

            // Payment is applied across the vendor's open orders server-side,
            // inside the same transaction as recordPayment (/api/payment/record).

            recordedPayment = {
                paymentNumber: payment.payment_number,
                invoiceNumbers: payment.invoice_numbers || [],
                vendor: payment.vendor_name,
                amount: payment.amount,
                paymentMethod: payment.payment_method,
                openingBalance: payment.opening_balance,
                closingBalance: payment.closing_balance,
                referenceNumber: payment.reference_number || formData.referenceNumber,
                paymentCollector: payment.recorded_by_name,
                bankId: payment.bank_id || formData.bankId,
                bankNameLabel: formData.bankNameLabel,
                chequeDate: payment.cheque_date || formData.chequeDate
            };

            isProcessing = false;
            showSuccessScreen = true;
            const newPaymentId = payment?._id || payment?.id;

            trackEvent('payment_recorded', {
                paymentId: newPaymentId,
                businessId,
                vendorId: formData.vendor,
                amount: formData.amount,
                paymentMethod: formData.paymentMethod
            });

            onPaymentCreated?.(newPaymentId);

        } catch (error) {
            console.error('Error recording payment:', error);
            showToast('Failed to record payment', 'error');
            isProcessing = false;
        }
    }
</script>

{#if isProcessing}
    <div class="flex h-screen w-full flex-col items-center justify-center gap-2 bg-[#F9FAFB]">
        <LottieLoader text="Recording this payment" />
    </div>
{:else if showSuccessScreen}
    <PaymentSuccessScreen
        successData={{
            paymentNumber: recordedPayment?.paymentNumber,
            invoiceNumbers: recordedPayment?.invoiceNumbers,
            accountName: recordedPayment?.vendor || 'Vendor',
            amount: recordedPayment?.amount || 0,
            paymentMethod: recordedPayment?.paymentMethod || 'Cash',
            openingBalance: recordedPayment?.openingBalance,
            closingBalance: recordedPayment?.closingBalance,
            referenceNumber: recordedPayment?.referenceNumber,
            paymentCollector: recordedPayment?.paymentCollector,
            bankId: recordedPayment?.bankId,
            bankNameLabel: recordedPayment?.bankNameLabel,
            chequeDate: recordedPayment?.chequeDate
        }}
        handleClose={closeForm}
        handleRecordAnother={() => {
            showSuccessScreen = false;
            formData = {}; 
        }}
    />
{:else}
    <div class="flex h-screen flex-col bg-[#F9FAFB]">
        <NavbarComponent {closeForm} />
        <NavigationBar title="Record Payment" {closeForm} />

        <div class="relative min-h-0 flex-1">
            {#if paymentMethod === 'cash' && cashReceived > 0}
                <div class="absolute top-6 left-6 z-10">
                    <CashCounterCalculator {cashReceived} {billAmount} />
                </div>
            {/if}

            <div class="h-full overflow-y-auto pb-24" bind:this={scrollContainer}>
                <div class="mx-auto w-full max-w-[656px] pt-6" bind:this={contentContainer} >
                    <RecordPaymentForm
                        bind:this={form}
                        bind:isValid={isFormValid}
                        bind:paymentMethod
                        bind:amount
                        bind:cashReceived
                        bind:selectedInvoicesTotal
                    />
                </div>
            </div>
        </div>

        <div class={`fixed bottom-0 left-0 right-0 px-4 py-6 transition-all duration-300 ease-in-out ${isOverflowing ? 'bg-[#F9FAFB] shadow-[0_-4px_6px_0_rgba(0,0,0,0.03)]' : 'bg-transparent'}`}>
            <div class="mx-auto w-full max-w-[432px]">
                <PrimaryButton
                    id="recordPaymentSubmitButton"
                    handleButtonClick={handleRecordClick}
                    buttonTitle="Record Payment"
                    buttonDisabled={!isFormValid}
                    buttonActionDisabled={isProcessing}
                    buttonWidth="100%"
                    buttonPaddingY="10px"
                />
            </div>
        </div>
    </div>
{/if}