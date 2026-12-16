<script>
	import DangerButton from "../buttons/dangerButton.svelte";
	import PrimaryButton from "../buttons/primaryButton.svelte";
	import AlertLogoutIcon from "$lib/components/icons/common/alertLogoutIcon.svelte";
	import AlertDeleteIcon from "$lib/components/icons/common/alertDeleteIcon.svelte";
	import AlertPinIcon from "$lib/components/icons/common/alertPinIcon.svelte";
	import AlertLockIcon from "$lib/components/icons/common/alertLockIcon.svelte";
	import AlertDeleteOrderIcon from "$lib/components/icons/common/alertDeleteOrderIcon.svelte";
	import AlertInactiveIcon from "$lib/components/icons/common/alertInactiveIcon.svelte";
	import AlertCancelRequestIcon from "$lib/components/icons/common/alertCancelRequestIcon.svelte";
	import AlertDefaultIcon from "$lib/components/icons/common/alertDefaultIcon.svelte";

	const {
		handleCancel,
		handleConfirm,
		loading = false,
		title = "Log Out",
		modalAction = "danger",  // "danger = red button" or "primary = blue button"
		message = "Are you sure you want to log out? You’ll need to log in again to continue.",
		modalType = "Logout",
		confirmButtonTitle = "Log Out",
		PrimaryButtonTitle = "Proceed",
		secondaryButtonTitle = "Cancel",
		height = "268px",
		isCentered = false,
		showTernary = true,
		showSecondaryButton=false,
		// False when the caller already renders the modal inside its own
		// modal-overlay, so the backdrop isn't doubled.
		showOverlay = true,
	} = $props();

	const normalizedModalType = $derived(modalType?.toLowerCase());
</script>

<div
	class="{showOverlay ? 'modal-overlay' : ''} fixed inset-0 z-50 flex"
	style={`${isCentered ? "justify-content: center; align-items: center;" : ""}`}
>
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		onclick={(e) => e.stopPropagation()}
		class="mx-auto my-auto mt-[120px] flex h-{height} w-[400px] flex-col items-center gap-6 rounded-xl bg-[#FFFFFF] p-6 shadow-[0px_8px_8px_-4px_rgba(16,24,40,0.08),0px_20px_24px_-4px_rgba(16,24,40,0.14)]"
	>
		<div class="flex flex-col gap-4">
			<div class="flex justify-center">
				{#if normalizedModalType === "logout"}
					<AlertLogoutIcon />
				{:else if normalizedModalType === "delete"}
					<AlertDeleteIcon />
				{:else if normalizedModalType === "pin"}
					<AlertPinIcon />
				{:else if normalizedModalType === "lock"}
					<AlertLockIcon />
				{:else if normalizedModalType === "deleteorder"}
					<AlertDeleteOrderIcon />
				{:else if normalizedModalType === "inactive"}
					<AlertInactiveIcon />
				{:else if normalizedModalType === "cancelrequest"}
					<AlertCancelRequestIcon />
				{:else}
					<AlertDefaultIcon />
				{/if}
			</div>

			<div class=" flex flex-col items-center gap-2">
				<div class="text-xl font-semibold text-[#101828]">{title}</div>
				<div class="text-center text-base font-normal text-[#667085]">
					{@html message}
				</div>
			</div>
		</div>

		<div class=" flex w-full justify-center gap-4">
			{#if showTernary}
				<div class="w-full">
					<PrimaryButton
						buttonType="ternary"
						buttonWidth="100%"
						buttonHeight="40px"
						buttonPaddingY="10px"
						buttonPaddingX="16px"
						buttonTitle={secondaryButtonTitle}
						handleButtonClick={handleCancel}
					/>
				</div>
				{:else if showSecondaryButton}
				<div class="w-full">
					<PrimaryButton
						buttonType="secondary"
						buttonWidth="100%"
						buttonHeight="40px"
						buttonPaddingY="10px"
						buttonPaddingX="16px"
						buttonTitle={secondaryButtonTitle}
						handleButtonClick={handleCancel}
					/>
				</div>
			{/if}
			<div class="w-full">
				{#if modalAction == "danger"}
					<DangerButton handleButtonClick={handleConfirm} buttonTitle={confirmButtonTitle} />
				{:else}
					<PrimaryButton
						buttonWidth="100%"
						buttonHeight="40px"
						buttonPaddingY="10px"
						buttonPaddingX="16px"
						buttonTitle={PrimaryButtonTitle}
						handleButtonClick={handleConfirm}
						showSpinner={loading}
					/>
				{/if}
			</div>
		</div>
	</div>
</div>
