<script>
	import {
		verifyResetPinOtp,
		verifyResetPasswordOtp,
		startResetPin
	} from '$lib/services/cloudFunctionServices';
	import { showToast } from '$lib/stores/globalStore';
	import { maskEmail, maskPhone } from '$lib/services/globalClientSideFunction';
	import PrimaryButton from '../buttons/primaryButton.svelte';

	// States
	let loading = $state(false);
	let errorMessage = $state('');
	let otp = $state(['', '', '', '', '', '']);
	let resendOTPCount = $state(0);
	let timer = $state(45);
	let timerInterval = $state(null);

	let {
		handleCancel,
		handleVerify,
		resetPinToken = $bindable(null),
		userEmail = 'Fetching...',
		verificationType = 'pin'
	} = $props();

	const isEmail = userEmail.includes('@');
	const maskedValue = isEmail ? maskEmail(userEmail) : maskPhone(userEmail);

	async function handleVerification() {
		if (otp.join('').length === 0) {
			errorMessage = 'Enter the 6-digit OTP we sent you';
			return;
		}
		if (otp.join('').length < 6) {
			errorMessage = 'Incomplete OTP. Enter all 6 digits.';
			return;
		}
		let enteredOtp = otp.join('');
		loading = true;
		if (verificationType === 'pin') {
			try {
				let verifyOtpResponse = await verifyResetPinOtp(enteredOtp);

				if (verifyOtpResponse.success) {
					resetPinToken = verifyOtpResponse?.resetToken;

					if (!resetPinToken) {
						errorMessage = 'Verification failed. Please try again.';
						loading = false;
						return;
					}

					handleVerify();
				} else {
					errorMessage = 'Invalid OTP. Check and try again or click on Resend OTP';
					otp = ['', '', '', '', '', ''];

					setTimeout(() => {
						const firstInput = document.querySelector('input[name=otp-0]');
						if (firstInput) firstInput.focus();
					}, 0);
				}
				loading = false;
			} catch (error) {
				error = 'Invalid OTP. Check and try again or click on Resend OTP';
				otp = ['', '', '', '', '', ''];
				setTimeout(() => {
					const firstInput = document.querySelector('input[name=otp-0]');
					if (firstInput) firstInput.focus();
				}, 0);
			} finally {
				loading = false;
			}
		} else {
			try {
				let verifyOtpResponse = await verifyResetPasswordOtp(enteredOtp);

				if (verifyOtpResponse.success) {
					resetPinToken = verifyOtpResponse?.resetToken;
					handleVerify();
				} else {
					otp = ['', '', '', '', '', ''];
					errorMessage = 'Invalid OTP. Check and try again or click on Resend OTP';
					setTimeout(() => {
						const firstInput = document.querySelector('input[name=otp-0]');
						if (firstInput) firstInput.focus();
					}, 0);
				}
				loading = false;
			} catch (error) {
				otp = ['', '', '', '', '', ''];
				errorMessage = 'Invalid OTP. Check and try again or click on Resend OTP';
				setTimeout(() => {
					const firstInput = document.querySelector('input[name=otp-0]');
					if (firstInput) firstInput.focus();
				}, 0);
			} finally {
				loading = false;
			}
		}
	}
	function handlePaste(e, index) {
		e.preventDefault();
		const pasteData = e.clipboardData.getData('text').replace(/\D/g, ''); // Remove non-digits

		if (pasteData.length >= 6) {
			// Paste full OTP - start from beginning regardless of current index
			for (let i = 0; i < 6; i++) {
				otp[i] = pasteData[i] || '';
			}
			// Force reactivity update for Svelte 5
			otp = [...otp];

			// Focus the last input
			const lastInput = document.querySelector('input[name=otp-5]');
			if (lastInput) lastInput.focus();
		} else if (pasteData.length > 0) {
			// Paste partial OTP starting from current position
			for (let i = 0; i < pasteData.length && index + i < 6; i++) {
				otp[index + i] = pasteData[i];
			}
			// Force reactivity update
			otp = [...otp];

			// Focus next appropriate input
			const nextIndex = Math.min(index + pasteData.length, 5);
			const nextInput = document.querySelector(`input[name=otp-${nextIndex}]`);
			if (nextInput) nextInput.focus();
		}

		// Clear error message
		errorMessage = '';
	}

	const handleOTPInput = (index, event) => {
		const value = event.target.value;
		if (value.length <= 1 && /^\d*$/.test(value)) {
			otp[index] = value;
			otp = [...otp];
			errorMessage = ''; // Clear error message on input

			if (value && index < 5) {
				const nextInput = document.querySelector(`input[name=otp-${index + 1}]`);
				if (nextInput) nextInput.focus();
			}
		} else {
			event.target.value = otp[index];
		}
	};

	const handleKeyDown = (e, index) => {
		if (e.key === 'Backspace' && index > 0 && !otp[index]) {
			otp[index] = '';
			const prevInput = document.querySelector(`input[name=otp-${index - 1}]`);
			if (prevInput) {
				prevInput.focus();
				// Optional: Clear the previous input value
				otp[index - 1] = '';
			}
		}
	};

	const startTimer = () => {
		clearInterval(timerInterval);
		timerInterval = setInterval(() => {
			if (timer > 0) {
				timer--;
			} else {
				clearInterval(timerInterval);
			}
		}, 1000);
	};

	const handleBackClick = () => {
		clearInterval(timerInterval);
		otp = ['', '', '', '', '', ''];
		handleCancel();
	};

	const resendOTP = async () => {
		if (timer === 0) {
			loading = true;
			try {
				// Enter pin Reset
				const pinResetStatus = await startResetPin();
				// Send the toast for successfull toast
				if (pinResetStatus?.success) {
					++resendOTPCount;
					timer = 45 + resendOTPCount * 45;
					clearInterval(timerInterval);
					startTimer();
					otp = ['', '', '', '', '', ''];
					showToast('OTP sent to your email', 'success', true);
					loading = false;
				} else {
					showToast('Something went Wrong! Try again', 'error');
				}
			} catch (error) {
				showToast('Something went Wrong! Try again', 'error');
			}
			loading = false;
		}
	};

	startTimer();
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="flex w-[432px] h-[356px] flex-col gap-8 rounded-xl bg-[#FFFFFF] p-6
    shadow-[0px_0px_6px_0px_#0000000A,0px_1px_3px_0px_#00000005]"
	onclick={(e) => e.stopPropagation()}
>
	<div class="flex flex-col gap-6">
		<div class="flex flex-col gap-2">
			<h2 class=" text-center text-2xl leading-9 font-medium text-[#262626]">
				Verify {isEmail ? 'Email' : 'Mobile Number'}
			</h2>
			<p class="text-md text-center text-[#939596]">
				Enter the OTP that we sent you at<br />
				<span class="text-md font-normal text-[#262626]">{maskEmail(maskedValue)}</span>
			</p>
		</div>
		<div class="flex flex-col gap-3">
			<!-- OTP Input Fields -->
			<div class="h-20">
				<div class="flex justify-center gap-4">
					<div class="flex gap-2">
						<!-- First group of 3 -->
						{#each otp.slice(0, 3) as digit, index}
							<input
								type="text"
								inputmode="numeric"
								autocomplete="off"
								name="otp-{index}"
								maxlength="1"
								class="h-14 w-14 cursor-pointer rounded-lg border border-[#D4D4D6] text-center text-[32px] font-normal
                       hover:border-[#A4A4A6]
                       focus:border-[#623CEA]
                       focus:shadow-[0px_0px_0px_2px_#623CEA33]
                       focus:ring-[#623CEA]
                       focus:outline-none"
								value={digit}
								oninput={(e) => handleOTPInput(index, e)}
								onkeydown={(e) => handleKeyDown(e, index)}
								onpaste={(e) => handlePaste(e, index)}
							/>
						{/each}
					</div>
					<div class="flex gap-2">
						<!-- Second group of 3 -->
						{#each otp.slice(3, 6) as digit, index}
							<input
								type="text"
								inputmode="numeric"
								autocomplete="off"
								name="otp-{index + 3}"
								maxlength="1"
								class="h-14 w-14 cursor-pointer rounded-lg border border-[#D4D4D6] text-center text-[32px] font-normal
                       hover:border-[#A4A4A6]
                       focus:border-[#623CEA]
                       focus:shadow-[0px_0px_0px_2px_#623CEA33]
                       focus:ring-[#623CEA]
                       focus:outline-none"
								value={digit}
								oninput={(e) => handleOTPInput(index + 3, e)}
								onkeydown={(e) => handleKeyDown(e, index + 3)}
								onpaste={(e) => handlePaste(e, index + 3)}
							/>
						{/each}
					</div>
				</div>
				{#if errorMessage}
					<div class="mt-1 text-center text-sm text-[#E72D2D]">
						{errorMessage}
					</div>
				{/if}
			</div>
			<!-- Resend OTP Timer -->
			<div class="flex justify-center">
				<div class="flex items-center gap-1">
					<PrimaryButton
						buttonType="tertiary"
						handleButtonClick={resendOTP}
						buttonActionDisabled={timer > 0}
						buttonDisabled={timer > 0}
						buttonTitle="Resend OTP"
						buttonTitleSize="16px"
					/>
					{#if timer > 0}
						<span class="text-sm text-[#8C8D8F]">
							in {Math.floor(timer / 60)
								.toString()
								.padStart(2, '0')}:{(timer % 60).toString().padStart(2, '0')}</span
						>
					{/if}
				</div>
			</div>
		</div>
	</div>
	<!-- Action Buttons -->
	<div class="flex justify-between gap-4">
		<PrimaryButton
			buttonType="secondary"
			handleButtonClick={handleBackClick}
			buttonDisabled={loading}
			buttonActionDisabled={loading}
			buttonWidth="100%"
			buttonHeight="44px"
			buttonTitle="Cancel"
		/>
		<PrimaryButton
			handleButtonClick={() => {
				if (otp.join('').length === 0) {
					errorMessage = 'Enter the 6-digit OTP we sent you';
				} else if (otp.join('').length < 6) {
					errorMessage = 'Incomplete OTP. Enter all 6 digits.';
				} else if (otp.join('').length === 6) {
					handleVerification();
				}
			}}
			buttonDisabled={otp.join('').length !== 6}
			buttonActionDisabled={loading}
			showSpinner={loading}
			buttonWidth="100%"
			buttonHeight="44px"
			buttonTitle="Verify"
		/>
	</div>
	<div id="recaptcha-container" class="invisible"></div>
</div>
