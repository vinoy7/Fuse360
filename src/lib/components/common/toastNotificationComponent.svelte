<script>
	import { fly } from "svelte/transition";
	import { onMount, onDestroy } from "svelte";
	import CloseCross from "../buttons/closeCross.svelte";
	import ToastSuccessIcon from "$lib/components/icons/common/toastSuccessIcon.svelte";
	import ToastWarningIcon from "$lib/components/icons/common/toastWarningIcon.svelte";
	import ToastErrorIcon from "$lib/components/icons/common/toastErrorIcon.svelte";
	import ToastInfoIcon from "$lib/components/icons/common/toastInfoIcon.svelte";

	const {
		toastTitle = "Toast Notification",
		toastType = "info",
		handleToastClose,
		noNav = false
	} = $props();
	const normalizedToastType = $derived(toastType?.toLowerCase());
	let timer;
	const topPosition = $derived(noNav ? "top-6" : "top-[76px]");

	// Create a function to handle closing the toast
	function closeToast() {
		clearTimeout(timer);
		if (handleToastClose) {
			handleToastClose();
		}
	}

	// Set up auto-close timer whenever the component is shown
	onMount(() => {
		timer = setTimeout(() => {
			closeToast();
		}, 3000);

		// Clean up function returned from onMount
		return () => {
			clearTimeout(timer);
		};
	});
</script>

<div
	transition:fly={{ duration: 400, x: 0, y: -100 }}
	class="absolute left-1/2 {topPosition} z-999 flex min-w-[400px] max-w-[400px] -translate-x-1/2 gap-4 rounded-xl bg-[#FFF] p-3 shadow-[0px_0px_10px_0px_rgba(0,0,0,0.08),0px_2px_4px_0px_rgba(0,0,0,0.04)]"
>
	<div class="flex w-full gap-3">
		<div class="flex shrink-0 items-start">
			{#if normalizedToastType === "success"}
				<ToastSuccessIcon />
			{:else if normalizedToastType === "warning"}
				<ToastWarningIcon />
			{:else if normalizedToastType === "error"}
				<ToastErrorIcon />
			{:else}
				<ToastInfoIcon />
			{/if}
		</div>
		<p class="max-w-[400px] flex items-center justify-center text-sm font-medium text-[#262626]">{toastTitle}</p>
	</div>
	
	<div class="flex items-center">
	<CloseCross closeForm={closeToast} />
</div>
</div>
