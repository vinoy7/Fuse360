<script>
	import { goto } from '$app/navigation';
	import { resetPin } from '$lib/services/cloudFunctionServices';
	import { showToast } from '$lib/stores/globalStore';
	import PinInput from '../inputs/pinInput.svelte';
	import PrimaryButton from '../buttons/primaryButton.svelte';
	import { scale } from 'svelte/transition';

	let { resetToken, handleCancel, handlePinChangeConfirm } = $props();

	let pin = $state(['', '', '', '']);
	let confirmPin = $state(['', '', '', '']);
	let isPinValid = $state(false);
	let errormessage = $state('');
	let loading = $state(false);
	let showNewPinError = $state(false);
	let showConfirmPinError = $state(false);

	let isButtonDisabled = $derived(
		!(
			pin.every((digit) => digit !== '') &&
			confirmPin.every((digit) => digit !== '') &&
			pin.join('') === confirmPin.join('')
		)
	);

	async function validatePins() {
		const pinComplete = pin.every((digit) => digit !== '');
		const confirmComplete = confirmPin.every((digit) => digit !== '');
		if (!resetToken) {
			console.error(' Reset token is missing');
			showToast('Session expired. Please restart the process.', 'error');
			handleCancel?.();
			return;
		}

		if (!pinComplete) {
			errormessage = 'Enter a New PIN';
			showNewPinError = true;
			showConfirmPinError = false;
			isPinValid = false;
			return;
		} else if (!confirmComplete) {
			errormessage = 'Re-enter the PIN to continue';
			showNewPinError = false;
			showConfirmPinError = true;
			isPinValid = false;
			return;
		} else if (pin.join('') !== confirmPin.join('')) {
			errormessage = 'PIN dont match. Try again';
			showNewPinError = false;
			showConfirmPinError = true;
			isPinValid = false;
			return;
		}

		loading = true;
		let newPin = pin.join('');

		try {
			let pinResetResponse = await resetPin(resetToken, newPin);

			if (pinResetResponse.success) {
				showToast('PIN updated. Use the new PIN from now on.', 'success');
				localStorage.setItem('resetSuccess', 'true');
				handlePinChangeConfirm?.();
			} else {
				errormessage = 'New PIN cannot be the same as the old PIN.';
				showNewPinError = true;
				showConfirmPinError = false;
				pin = ['', '', '', ''];
				confirmPin = ['', '', '', ''];
				isPinValid = false;
				document.querySelector('input[name="new-pin-0"]')?.focus();
			}
		} catch (error) {
			console.log('Error in Pin change', 'error');
		} finally {
			loading = false;
		}
	}

	function handlePinChange() {
		errormessage = '';
		showNewPinError = false;
		showConfirmPinError = false;
		isPinValid = false;
	}

	$effect(() => {
		handlePinChange();
	});
</script>

<div
	in:scale={{ duration: 300, start: 1 }}
	class="fixed inset-0 z-40 flex items-start justify-center pt-[100px]"
>
	<div
		class="flex h-auto w-full max-w-[432px] flex-col gap-6 rounded-xl bg-white p-6 shadow-[0px_0px_6px_0px_#0000000A,0px_1px_3px_0px_#00000005]"
	>
		<div class="flex flex-col gap-2">
			<h2 class="text-center text-2xl leading-9 font-medium text-[#262626]">Reset PIN</h2>
			<p class="text-md text-center font-light text-[#8C8D8F]">
				Choose a PIN that you haven't used before.
			</p>
		</div>

		<div class="flex flex-col gap-3">
			<div class="flex flex-col gap-2">
				<!-- New PIN Input -->
				<PinInput
					bind:value={pin}
					length={4}
					gap="8px"
					title="New PIN"
					idPrefix="new"
					errorMessage={showNewPinError ? errormessage : ''}
					showError={showNewPinError}
					inputType="password"
					autoFocus={true}
					inputStyle="height: 56px; width: 56px; font-size: 48px; caret-color: transparent;"
				/>

				<!-- Confirm PIN Input -->
				<PinInput
					bind:value={confirmPin}
					length={4}
					gap="8px"
					title="Confirm PIN"
					idPrefix="confirm"
					errorMessage={showConfirmPinError ? errormessage : ''}
					showError={showConfirmPinError}
					inputType="password"
					inputStyle="height: 56px; width: 56px; font-size: 48px; caret-color: transparent;"
				/>
			</div>

			<div class="flex">
				<PrimaryButton
					handleButtonClick={validatePins}
					buttonType="primary"
					buttonDisabled={isButtonDisabled}
					buttonActionDisabled={loading}
					buttonWidth="100%"
					buttonHeight="40px"
					buttonTitle="Continue"
					buttonTitleSize="14px"
					buttonBorderRadius="8px"
					buttonPaddingX="12px"
					buttonPaddingY="8px"
					showSpinner={loading}
				/>
			</div>
		</div>
	</div>
</div>
