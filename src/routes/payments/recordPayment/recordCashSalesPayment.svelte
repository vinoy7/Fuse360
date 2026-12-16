<script>
	// Full-screen capture for a cash sale that was created with its payment
	// skipped. Deliberately reuses RecordPaymentStep — the same component the
	// Cash Sales wizard renders at its Record Payment step — so a sale settled
	// here looks and behaves exactly like one paid during creation. The only
	// difference is the absent stepper, since there is no wizard to place.
	//
	// The amount is shown read-only and never sent: the server re-derives it
	// from the order's outstanding balance.
	import NavbarComponent from '$lib/components/common/navbarComponent.svelte';
	import NavigationBar from '$lib/components/bars/navigationBar.svelte';
	import RecordPaymentStep from '$lib/components/forms/manualOrder/recordPaymentStep.svelte';
	import CashCounterCalculator from '$lib/components/cards/cashCounterCalculator.svelte';
	import PrimaryButton from '$lib/components/buttons/primaryButton.svelte';
	import LottieLoader from '$lib/components/loading/lottieLoader.svelte';
	import { showToast } from '$lib/stores/globalStore';
	import { recordCashSalesPayment } from '$lib/services/paymentService';

	let { payment, closeForm, onRecorded } = $props();

	let form = $state(null);
	let isFormValid = $state(false);
	let isProcessing = $state(false);
	let paymentMethod = $state('cash');
	let cashReceived = $state(0);

	let amountDue = $derived(Number(payment?.amountDue) || 0);

	async function handleRecordClick() {
		if (isProcessing) return;
		if (!form?.validate()) return;

		const formData = form.getFormData();
		isProcessing = true;
		try {
			await recordCashSalesPayment({
				paymentId: payment.id,
				paymentMethod: formData.paymentMethod,
				referenceNumber: formData.referenceNumber,
				bankId: formData.bankId,
				chequeDate: formData.chequeDate,
				cashDenominations: formData.cashDenominations
			});
			showToast('Payment recorded successfully', 'success', true);
			onRecorded?.(payment.id);
			closeForm?.();
		} catch (error) {
			showToast(error?.message || 'Failed to record payment', 'error');
			isProcessing = false;
		}
	}
</script>

{#if isProcessing}
	<div class="flex h-screen w-full flex-col items-center justify-center gap-2 bg-[#F9FAFB]">
		<LottieLoader text="Recording this payment" />
	</div>
{:else}
	<div class="flex h-screen flex-col bg-[#F9FAFB]">
		<NavbarComponent {closeForm} />
		<NavigationBar title="Record Payment for Cash Sales" backButton={false} {closeForm} />

		<div class="relative min-h-0 flex-1">
			{#if paymentMethod === 'cash' && cashReceived > 0}
				<div class="absolute top-6 left-6 z-10">
					<CashCounterCalculator {cashReceived} billAmount={amountDue} />
				</div>
			{/if}

			<div class="h-full overflow-y-auto pb-24">
				<div class="mx-auto w-full max-w-[654px]">
					<RecordPaymentStep
						bind:this={form}
						bind:isValid={isFormValid}
						bind:paymentMethod
						bind:cashReceived
						vendorName={payment?.vendor || '-'}
						area={payment?.vendorArea || '-'}
						totalAmount={amountDue}
						contentWidth="654px"
						submitFieldId="recordCashSalesSubmitButton"
					/>
				</div>
			</div>
		</div>

		<div
			class="fixed right-0 bottom-0 left-0 bg-[#F9FAFB] px-4 py-6 shadow-[0_-4px_6px_0_rgba(0,0,0,0.03)]"
		>
			<div class="mx-auto w-full max-w-[432px]">
				<PrimaryButton
					id="recordCashSalesSubmitButton"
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
