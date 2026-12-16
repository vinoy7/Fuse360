<script>
	// PROTO: trimmed copy of the real root layout (shell, sidebar rule, toast).
	import '../app.css';
	import { page } from '$app/stores';
	import { base } from '$app/paths';
	import Sidebar from '$lib/components/bars/Sidebar.svelte';
	import ToastNotificationComponent from '$lib/components/common/toastNotificationComponent.svelte';
	import { toastNotificationStore, hideToast, currentBusinessData, currentBusinessId, signedInUser } from '$lib/stores/globalStore';
	import { setUserRole } from '$lib/services/permissionsService';
	import { autoSmoothCorners } from '$lib/proto/autoSmoothCorners.js';

	let { data, children } = $props();

	currentBusinessData.set(data.currentBusinessDetail);
	currentBusinessId.set(data.currentBusinessDetail.id);
	signedInUser.set(data.user);
	setUserRole(data.currentBusinessDetail.id, 'owner');

	// Standalone pages opened in a new tab have no sidebar.
	let showSidebar = $derived(!$page.url.pathname.startsWith(`${base}/cheques`));
</script>

{#if $toastNotificationStore.toastVisibility}
	<ToastNotificationComponent
		handleToastClose={() => hideToast()}
		toastTitle={$toastNotificationStore.toastMessage}
		toastType={$toastNotificationStore.toastType}
		noNav={$toastNotificationStore.noNav}
	/>
{/if}

<svelte:body use:autoSmoothCorners />

<div class="flex h-screen w-full flex-col bg-[#F9FAFB]">
	<div class="flex min-h-0 flex-1 overflow-hidden">
		{#if showSidebar}
			<Sidebar />
		{/if}
		<div class="flex h-full min-h-0 min-w-0 flex-1 flex-col">
			{@render children()}
		</div>
	</div>
</div>
