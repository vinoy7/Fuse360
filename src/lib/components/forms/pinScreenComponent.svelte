<script>
	import NavbarComponent from '../common/navbarComponent.svelte';
	import PrimaryButton from '../buttons/primaryButton.svelte';
	import NavBackPinBar from '../bars/navBackPinBar.svelte';
	import { startResetPin, verifyPinAuth } from '$lib/services/cloudFunctionServices';
	import { showToast, signedInUser } from '$lib/stores/globalStore';
	import AlertModal from '../modal/alertModal.svelte';
	import VerifyOtpModal from '../modal/verifyOtpModal.svelte';
	import ResetPinModalGeneral from '../modal/resetPinModalGeneral.svelte';
	import PinLockedIcon from '../icons/auth/pinLockedIcon.svelte';
	import { autoFocus } from '$lib/actions/autoFocus';

	let {
		transactionType,
		businessId,
		onSuccess,
		onForgotPin,
		onBack,
		canSubmit = () => true,
		heading = 'Enter PIN'
	} = $props();

	// UI State only (for input management)
	let pin = $state(['', '', '', '']);
	let isLoading = $state(false);
	let errorMessage = $state('');
	let attemptsLeft = $state(3);
	let isLocked = $state(false);

	// Derived state for UI validation
	const isPinComplete = $derived(pin.every((digit) => digit !== ''));

	// Forgot PIN flow state
	let showForgotPinFlow = $state(false);
	let currentStep = $state(''); // "warning" | "enterOtp" | "enterNewPin"
	let otpSendingLoading = $state(false);
	let verificationToken = $state('');
	let userEmail = $state($signedInUser?.email); // Get from your auth store

	function handleForgotPIN() {
		showForgotPinFlow = true;
		currentStep = 'warning';
		onForgotPin?.();
	}

	async function handleOtpSending() {
		otpSendingLoading = true;
		try {
			const pinResetStatus = await startResetPin();
			if (pinResetStatus?.success) {
				otpSendingLoading = false;
				currentStep = 'enterOtp';
			} else {
				showToast('Something went Wrong! Try again', 'error');
			}
		} catch (error) {
			showToast('Something went Wrong! Try again', 'error');
		}
		otpSendingLoading = false;
	}

	function handlePaste(e, index) {
		e.preventDefault();
		const pasteData = e.clipboardData.getData('text').replace(/\D/g, '');

		if (pasteData.length > 0) {
			const chars = pasteData.split('').slice(0, 4);

			// Fill pin array based on paste length
			chars.forEach((char, i) => {
				if (index + i < 4) {
					pin[index + i] = char;
				}
			});

			// Force reactivity
			pin = [...pin];

			// Focus management
			const nextIndex = Math.min(index + pasteData.length, 3);
			focusInput(nextIndex);
		}
	}

	function handlePinInput(index, event) {
		const value = event.target.value;

		// Allow only numbers
		if (value.length <= 1 && /^\d*$/.test(value)) {
			pin[index] = value;
			pin = [...pin];

			// Auto-focus next input
			if (value && index < 3) {
				focusInput(index + 1);
			}
		} else {
			event.target.value = pin[index];
		}
	}

	function handleKeyDown(e, index) {
		if (e.key === 'Backspace') {
			if (!pin[index] && index > 0) {
				e.preventDefault(); 
				focusInput(index - 1);
			}
		} else if (e.key === 'Enter') {
			handleSubmit();
		}
	}

	function focusInput(index) {
		const input = document.querySelector(`input[name=pin-${index}]`);
		if (input) {
			input.focus();
			requestAnimationFrame(() => {
				input.setSelectionRange(input.value.length, input.value.length);
			});
		}
	}

	function handleFocus(e) {
		const input = e.target;
		requestAnimationFrame(() => {
			input.setSelectionRange(input.value.length, input.value.length);
		});
	}

	async function handleSubmit() {
		if (isLoading || isLocked) return;

		if (!isPinComplete) {
			const isEmpty = pin.every((digit) => digit === '');
			errorMessage = isEmpty
				? 'Enter your 4-digit PIN'
				: 'Incomplete PIN. Enter all 4 digits.';
			return;
		}

		if (!businessId) {
			errorMessage = 'Business ID not found. Please try again.';
			return;
		}

		isLoading = true;
		errorMessage = '';
		

		try {
			const verifyPinResponse = await verifyPinAuth(pin.join(''), transactionType, businessId);
			const responseData = verifyPinResponse?.data;

			if (responseData?.success) {
				await onSuccess?.(verifyPinResponse);
			} else if (responseData?.exhausted) {
				isLocked = true;
				attemptsLeft = 0;
				errorMessage = 'You have used all attempts. Reset your PIN to continue.';
			} else if (responseData?.error === 'INCORRECT_PIN') {
				attemptsLeft = responseData?.attemptsLeft ?? attemptsLeft - 1;
				errorMessage = `Incorrect PIN. ${attemptsLeft} attempt${attemptsLeft !== 1 ? 's' : ''} remaining.`;
				pin = ['', '', '', ''];
				focusInput(0);
			} else {
				errorMessage = 'PIN verification failed. Please try again.';
				pin = ['', '', '', ''];
				focusInput(0);
			}
		} catch (error) {
			console.error('PIN verification error:', error);
			errorMessage = 'PIN verification failed. Please try again.';
			pin = ['', '', '', ''];
			focusInput(0);
		} finally {
			isLoading = false;
		}
	}
</script>

<div class="flex h-screen w-full flex-col">
	<NavbarComponent />

	<NavBackPinBar ifDisable={isLoading} handleBack={onBack} />

	<div class="relative mx-auto mt-10 flex">
		<div
			class="flex w-[432px] flex-col gap-8 rounded-xl bg-white p-6 shadow-[0px_0px_6px_0px_#0000000A,0px_1px_3px_0px_#00000005]"
		>
			<div>
				<h2 class="mb-6 text-center text-2xl font-medium text-[#262626]">{heading}</h2>

				<div style="height: {isLocked ? '100px' : '80px'};" class="mb-2 flex flex-col gap-1">
					<div class="flex justify-center gap-2">
						{#each pin as digit, i}
							{#if !isLocked}
								<input
									type="password"
									inputmode="numeric"
									autocomplete="one-time-code"
									name="pin-{i}"
									id="pin-{i}"
									maxlength="1"
									value={digit}
									disabled={isLoading}
									oninput={(e) => handlePinInput(i, e)}
									onkeydown={(e) => handleKeyDown(e, i)}
									onpaste={(e) => handlePaste(e, i)}
									onfocus={handleFocus}
									use:autoFocus={i === 0 && !isLoading && !currentStep}
									class="h-14 w-14 cursor-pointer rounded-lg border border-[#D4D4D6] p-2 text-center text-xl hover:border-[#A4A4A6]
                                    focus:border-[#623CEA]
                                    focus:shadow-[0px_0px_0px_2px_#623CEA33]
                                    focus:ring-[#623CEA]
                                    focus:outline-none
                                    disabled:cursor-not-allowed disabled:bg-gray-100"
								/>
							{:else}
								<div
									class="flex h-14 w-14 cursor-pointer items-center justify-center rounded-lg border border-[#E3E3E5] bg-[#F4F4F5] p-2 text-center text-xl"
								>
									<PinLockedIcon size={24} />
								</div>
							{/if}
						{/each}
					</div>

					<div class="mx-auto min-h-5 max-w-[254px] text-center text-sm text-[#E72D2D]">
						{errorMessage}
					</div>
				</div>

				<div class="text-center">
					<button
						class="inline-block rounded-md px-1 py-0.5 text-sm text-[#623CEA] hover:bg-[#F3F0FF]"
						onclick={handleForgotPIN}
					>
						{!isLocked ? 'Forgot PIN?' : 'Reset PIN'}
					</button>
				</div>
			</div>

			<PrimaryButton
				buttonWidth="100%"
				handleButtonClick={handleSubmit}
				buttonTitle="Continue"
				showSpinner={isLoading}
				buttonHeight="42px"
				buttonActionDisabled={isLoading || isLocked}
				buttonDisabled={!isPinComplete}
			/>
		</div>
	</div>
</div>
<!-- Forgot PIN Flow -->
{#if currentStep}
	<div
		class="modal-overlay fixed top-0 left-0 z-50 flex h-screen w-full items-start justify-center pt-32"
	>
		{#if currentStep === 'warning'}
			<AlertModal
				title="Reset PIN"
				showOverlay={false}
				modalType="pin"
				modalAction="primary"
				loading={otpSendingLoading}
				message="You'll need to verify with OTP to reset your PIN. Are you sure you want to proceed?"
				handleCancel={() => {
					currentStep = '';
					showForgotPinFlow = false;
				}}
				handleConfirm={async () => {
					await handleOtpSending();
				}}
			/>
		{:else if currentStep === 'enterOtp'}
			<VerifyOtpModal
				{userEmail}
				handleVerify={() => {
					currentStep = 'enterNewPin';
				}}
				handleCancel={() => {
					currentStep = '';
					showForgotPinFlow = false;
				}}
				bind:resetPinToken={verificationToken}
			/>
		{:else if currentStep === 'enterNewPin'}
			<ResetPinModalGeneral
				handleCancel={() => {
					currentStep = '';
					showForgotPinFlow = false;
				}}
				handlePinChangeConfirm={() => {
					currentStep = '';
					showForgotPinFlow = false;
					pin = ['', '', '', ''];
					isLocked = false;
					attemptsLeft = 3;
					errorMessage = '';
				}}
				resetToken={verificationToken}
			/>
		{/if}
	</div>
{/if}
