<script>
    import { fade } from 'svelte/transition';
    import { browser } from '$app/environment';
    import { page } from '$app/stores';
    import { goto, invalidateAll } from '$app/navigation';
    import { base } from '$app/paths';
    import { AppRoutes } from '$lib/utils/AppRoutes';
    import { isDev } from '$lib/config/environment';
    import { showToast } from '$lib/stores/globalStore';
    import AlertModal from '$lib/components/modal/alertModal.svelte';
    import SupportModal from '../modal/supportModal.svelte';
    import { switchSelectedBusiness } from '$lib/services/cloudFunctionServices';
    import LottieLoader from '../loading/lottieLoader.svelte';
    import { supabase } from '$lib/supabaseClient';
    import { resetAnalytics } from '$lib/analytics';
    import SidebarLogoIcon from '$lib/components/icons/nav/sidebarLogoIcon.svelte';
    import DashboardNavIcon from '$lib/components/icons/nav/dashboardNavIcon.svelte';
    import WarehouseNavIcon from '$lib/components/icons/nav/warehouseNavIcon.svelte';
    import VendorsNavIcon from '$lib/components/icons/nav/vendorsNavIcon.svelte';
    import OrdersNavIcon from '$lib/components/icons/nav/ordersNavIcon.svelte';
    import DeliveryNavIcon from '$lib/components/icons/nav/deliveryNavIcon.svelte';
    import PaymentsNavIcon from '$lib/components/icons/nav/paymentsNavIcon.svelte';
    import ReportsNavIcon from '$lib/components/icons/nav/reportsNavIcon.svelte';
    import HelpNavIcon from '$lib/components/icons/nav/helpNavIcon.svelte';
    import SettingsNavIcon from '$lib/components/icons/nav/settingsNavIcon.svelte';
    import LogoutIcon from '$lib/components/icons/nav/logoutIcon.svelte';
    import CheckmarkIcon from '$lib/components/icons/nav/checkmarkIcon.svelte';

    // All data comes from page.data (set by +layout.server.js)
    let userAccounts = $derived(
        $page.data.businesses?.map(b => ({
            id: b.business_id,
            name: b.businesses?.name || 'Unknown Business',
            logo: b.businesses?.logo || '/comingSoon.jpg',
            category: b.businesses?.settings?.category || '',
            role: b.role || '',
            selected: b.business_id === $page.data.user?.selected_business_id
        })) ?? []
    )

    let selectedBusiness = $derived(
        userAccounts.find(acc => acc.selected) ?? userAccounts[0] ?? null
    )

    let displayBusinessName = $derived(selectedBusiness?.name || 'Loading...')
    let displayBusinessLogo = $derived(selectedBusiness?.logo || '/comingSoon.jpg')

    let isClicked = $state(false);
    let dropdownRef = $state('');
    let switchingToBusinessName = $state('');
    let isSwitching = $state(false);
    let openHelpModal = $state(false);
    let showAlert = $state(false);
    let isUsingKeyboard = $state(false);
    let logoutLoading = $state(false);
    let currentPath = $derived($page.url.pathname);

    $effect(() => {
        if (!browser) return
        const handleGlobalMouseDown = () => isUsingKeyboard = false
        const handleGlobalKeyDown = (e) => { if (e.key === 'Tab') isUsingKeyboard = true }
        window.addEventListener('mousedown', handleGlobalMouseDown)
        window.addEventListener('keydown', handleGlobalKeyDown)
        return () => {
            window.removeEventListener('mousedown', handleGlobalMouseDown)
            window.removeEventListener('keydown', handleGlobalKeyDown)
        }
    })

    function formatRole(role) {
        if (!role) return '';
        return role.split('_')
            .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
            .join(' ');
    }

    async function selectBusiness(business) {
        if (business.id === selectedBusiness?.id) {
            isClicked = false;
            return;
        }

        switchingToBusinessName = business.name;
        isSwitching = true;

        try {
            const success = await switchSelectedBusiness(business.id)
            if (!success) throw new Error('Business switch failed')

            // Confirm first, then do a full reload onto the dashboard, so
            // nothing from the previous business survives in memory (stores,
            // caches, an open order or a half-filled form). The new selection
            // is already saved on the user, so the reload loads the new
            // business. The "Switching to…" overlay stays up until the page goes.
            showToast(`Switched to '${business.name}'`, 'success', true)
            await new Promise(resolve => setTimeout(resolve, 1000))
            window.location.replace(AppRoutes.DASHBOARD.baseUrl())
        } catch (error) {
            console.error('Error switching business:', error)
            showToast(error.message || 'Could not switch business.', 'error')
            isSwitching = false;
            switchingToBusinessName = '';
        }
    }

    async function logout() {
        await supabase.auth.signOut()
        resetAnalytics()
        goto('/login')
    }

    function handleLogout() {
        showAlert = true;
    }

    const isPathActive = (itemPath) => currentPath.includes(itemPath)
    function handleClick() { isClicked = !isClicked }
    function handleSupportItemClick(item) {
        if (item.label === 'Help') openHelpModal = true;
    }
    function handleClickOutside(event) {
        if (dropdownRef && !dropdownRef.contains(event.target) && isClicked) {
            isClicked = false;
        }
    }
    function handleBackgroundClick(event) {
        if (event.target.id === 'background-blur-area') openHelpModal = false;
    }

	// Navigation menu items (hardcoded for UI)
	const menuItems = [
		{
			iconComponent: DashboardNavIcon,
			label: 'Dashboard',
			path: AppRoutes.DASHBOARD.baseUrl()
		},
		{
			iconComponent: WarehouseNavIcon,
			label: 'Warehouse',
			path: AppRoutes.WAREHOUSE.baseUrl()
		},
		{
			iconComponent: VendorsNavIcon,
			label: 'Vendors',
			path: AppRoutes.INTERNALVENDORS.baseUrl()
		},
		{
			iconComponent: OrdersNavIcon,
			label: 'Orders',
			path: AppRoutes.MANUALORDERS.baseUrl()
		},
		{
			iconComponent: DeliveryNavIcon,
			label: 'Delivery',
			path: AppRoutes.DELIVERY.baseUrl()
		},
		{
			iconComponent: PaymentsNavIcon,
			inactiveColor: '#A4A4A6',
			label: 'Payments',
			path: AppRoutes.PAYMENTS.baseUrl()
		},
		{
			iconComponent: ReportsNavIcon,
			label: 'Reports',
			path: AppRoutes.REPORTS.baseUrl()
		}
	];

	// Support menu items
	const supportItems = [
		{
			iconComponent: HelpNavIcon,
			label: 'Help',
			// Help pages are dev-only for now; staging/prod keep the Help modal.
			path: isDev ? '/help' : undefined
		},
		{
			iconComponent: SettingsNavIcon,
			label: 'Settings',
			path: '/settings'
		}
	];

	const ACTIVE_NAV_COLOR = '#623CEA';

</script>

<svelte:window onclick={handleClickOutside} />

{#if showAlert}
	<AlertModal
		modalType="logout"
		handleConfirm={async () => {
			logoutLoading = true;
			// await activityManager.handleLogout();
			await logout()
			await invalidateAll();
			logoutLoading = false;
			showAlert = false;
		}}
		loading = {logoutLoading}
		handleCancel={() => (showAlert = false)}
	/>
{/if}

<div class="relative flex h-full w-[250px] flex-col pl-4">
	<!-- Logo Section -->
	<a href="{base}/" aria-label="home">
		<div class="py-4">
			<div class="p-1">
				<SidebarLogoIcon width={107} height={24} />
			</div>
		</div>
	</a>

	<div>
		<svg
			width="234"
			height="2"
			viewBox="0 0 234 2"
			fill="none"
			xmlns="http://www.w3.org/2000/svg"
			class=""
		>
			<g clip-path="url(#clip0_2391_24183)">
				<rect width="234" height="1" fill="#EDEDED" />
				<rect y="1" width="234" height="1" fill="white" />
			</g>
			<defs>
				<clipPath id="clip0_2391_24183">
					<rect width="234" height="2" rx="1" fill="white" />
				</clipPath>
			</defs>
		</svg>
	</div>

	<!-- Business card: the selected business and your role in it. With more
	     than one business, the whole card toggles the switcher, which drops
	     down below it. -->
	<div class="relative mt-2">
		<button
			type="button"
			bind:this={dropdownRef}
			disabled={userAccounts.length <= 1}
			onclick={handleClick}
			aria-label="Select Account"
			aria-expanded={isClicked}
			class="group flex w-full items-center gap-2 rounded-lg bg-[#FFFFFF] px-3 py-2.5 text-left shadow-[0px_1px_4px_0px_rgba(0,0,0,0.05)] outline-none disabled:cursor-default {isUsingKeyboard
				? 'focus:shadow-[0px_0px_0px_2px_rgba(122,40,255,0.2)]'
				: 'focus:ring-0'}"
		>
			<img
				src={displayBusinessLogo}
				class="size-10 shrink-0 rounded-full border border-[#F4F4F5]"
				alt="business Logo"
			/>
			<div class="flex min-w-0 flex-1 flex-col">
				<div class="truncate text-sm font-medium text-[#262626]">{displayBusinessName}</div>
				{#if selectedBusiness?.role}
					<div class="truncate text-sm font-normal text-[#8C8D8F]">{formatRole(selectedBusiness.role)}</div>
				{/if}
			</div>
			{#if userAccounts.length > 1}
				<div class="shrink-0 rounded-md p-0.5 group-hover:bg-[#F3F0FF]">
					<svg
						width="24"
						height="24"
						viewBox="0 0 28 28"
						fill="none"
						xmlns="http://www.w3.org/2000/svg"
						class="transition-transform duration-200 {isClicked ? 'rotate-180' : ''}"
					>
						<path
							d="M8 11C9.577 13.1808 11.4229 15.1364 13.4899 16.8172C13.7897 17.0609 14.2103 17.0609 14.5101 16.8172C16.5771 15.1364 18.423 13.1808 20 11"
							stroke="#939596"
							class="group-hover:stroke-[#623CEA]"
							stroke-width="1.75"
							stroke-linecap="round"
							stroke-linejoin="round"
						/>
					</svg>
				</div>
			{/if}
		</button>

		{#if isClicked && userAccounts.length > 0}
			<div
				transition:fade={{ duration: 200 }}
				class="custom-scrollbar absolute top-full left-0 z-20 mt-2 max-h-[312px] w-[375px] overflow-y-auto rounded-xl bg-[#FFFFFF] p-2 shadow-[0_0_12px_0px_#0000000A]"
			>
				<div class="space-y-2">
					{#each [...userAccounts].sort((a, b) => (a.name ?? '').localeCompare(b.name ?? '')) as business (business.id)}
						<!-- svelte-ignore a11y_click_events_have_key_events -->
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<div
							class="flex h-14 cursor-pointer items-center gap-3 rounded-lg p-2 hover:bg-[#F3F0FF]"
							onclick={() => selectBusiness(business)}
						>
							<img src={business.logo} class="size-10 shrink-0 rounded-full" alt="business Logo" />
							<div class="flex min-w-0 flex-1 flex-col">
								<div class="truncate text-sm font-normal text-[#262626]">{business.name}</div>
								{#if business.role}
									<div class="truncate text-sm text-[#8C8D8F]">{formatRole(business.role)}</div>
								{/if}
							</div>
							{#if business.id === selectedBusiness?.id}
								<div class="shrink-0">
									<CheckmarkIcon size={24} />
								</div>
							{/if}
						</div>
					{/each}
				</div>
			</div>
		{/if}
	</div>

	<!-- Main Navigation -->
	<div class="mt-2 flex h-full flex-col justify-between">
		<div class="flex flex-col gap-1">
			{#each menuItems as item}
				<!-- PROTO: only Payments is clickable in this prototype. -->
				<a
					href={item.path}
					aria-disabled={item.label !== 'Payments'}
					tabindex={item.label !== 'Payments' ? -1 : undefined}
					class="{item.label !== 'Payments' ? 'pointer-events-none' : ''} flex h-9 cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-sm font-normal transition-colors {isPathActive(
						item.path
					)
						? 'bg-[#FFFFFF] font-medium text-[#623CEA] shadow-[0px_1px_4px_0px_rgba(0,0,0,0.05)]'
						: 'text-[#262626] hover:bg-[#F4F4F5]'}"
				>
					<div class="flex flex-1 items-center gap-2">
						<div class="shrink-0">
							<item.iconComponent
								size={16}
								color={isPathActive(item.path) ? ACTIVE_NAV_COLOR : (item.inactiveColor ?? '#939596')}
							/>
						</div>
						<span class="truncate">{item.label}</span>
					</div>
				</a>
			{/each}
		</div>

		<div class="flex flex-col gap-1">
			<!-- Support Navigation -->
			{#each supportItems as item}
				{#if item.path}
					<a href={item.path} aria-disabled="true" tabindex="-1" class="pointer-events-none">
						<div
							class="flex h-9 cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-normal text-[#262626] {isPathActive(
								item.path
							)
								? 'bg-[#FFFFFF] font-medium text-[#623CEA] shadow-[0px_1px_4px_0px_rgba(0,0,0,0.05)]'
								: 'text-[#262626] hover:bg-[#F4F4F5]'}"
						>
							<div>
								<item.iconComponent size={16} color={isPathActive(item.path) ? ACTIVE_NAV_COLOR : '#939596'} />
							</div>
							<div>{item.label}</div>
						</div>
					</a>
				{:else}
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<!-- svelte-ignore a11y_no_static_element_interactions -->
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<div
						class="flex h-9 cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-normal text-[#262626] hover:bg-[#F4F4F5]"
						onclick={() => handleSupportItemClick(item)}
					>
						<div>
							<item.iconComponent size={16} />
						</div>
						<div>{item.label}</div>
					</div>
				{/if}
			{/each}
		</div>
	</div>

	<div class="mt-2">
		<svg
			width="234"
			height="2"
			viewBox="0 0 234 2"
			fill="none"
			xmlns="http://www.w3.org/2000/svg"
			class=""
		>
			<g clip-path="url(#clip0_2391_24183)">
				<rect width="234" height="1" fill="#EDEDED" />
				<rect y="1" width="234" height="1" fill="white" />
			</g>
			<defs>
				<clipPath id="clip0_2391_24183">
					<rect width="234" height="2" rx="1" fill="white" />
				</clipPath>
			</defs>
		</svg>
	</div>

	<div class="flex flex-col gap-2 pt-2 pb-4">
		<!-- Log Out -->
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class="flex h-9 cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm font-normal text-[#262626] hover:bg-[#F4F4F5]"
			onclick={handleLogout}
		>
			<div>
				<button
					onclick={handleLogout}
					aria-label="logOut"
					class="flex cursor-pointer items-center rounded-lg text-[#262626]"
				>
					<LogoutIcon size={16} />
				</button>
			</div>
			<div>Log Out</div>
		</div>
	</div>
</div>
{#if isSwitching}
	<div
		class="fixed top-0 left-0 z-40 flex h-screen w-full flex-col items-center justify-center bg-white"
	>
		<LottieLoader text={`Switching to ${switchingToBusinessName}`} />
	</div>
{/if}

{#if openHelpModal}
	<!-- svelte-ignore a11y_click_events_have_key_events -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		transition:fade={{ duration: 200 }}
		id="background-blur-area"
		class="fixed inset-0 z-50 flex h-screen w-full items-start justify-center pt-[120px]"
		style="background: #1A1A1A4D; backdrop-filter: blur(25px);"
		onclick={handleBackgroundClick}
	>
		<SupportModal
			heading="Help"
			infoText="Please contact our Support team if you need assistance or have questions."
			handleClose={() => {
				openHelpModal = false;
			}}
		/>
	</div>
{/if}

<style>
	.custom-scrollbar::-webkit-scrollbar {
		width: 4px;
	}
	.custom-scrollbar::-webkit-scrollbar-track {
		background: transparent;
	}
	.custom-scrollbar::-webkit-scrollbar-thumb {
		background: #ededed;
		border-radius: 8px;
		height: 96px;
	}
</style>
