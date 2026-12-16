import { writable } from 'svelte/store';
import { DEFAULT_BUSINESS_SETTINGS } from '$lib/utils/constants/businessSettings.js';
// global variable to check whether user is signed in or not
export const userSignedIn = writable(false);

export const G_isUserRegistered = writable(null);

export const signedInUser = writable(null);

export const currentBusinessId = writable(null);

export const showAccountsSwitcher = writable(null);
export const fuse360Enabled = writable(null);
export const fusepayEnabled = writable(null);

export const toastNotificationStore = writable({
	toastVisibility: false,
	toastMessage: 'Toast Notification Message',
	toastType: 'success',
	noNav: false
});
// Toast helper functions
export const showToast = (message, type = 'success', noNav = false) => {
	// First ensure any previous toast is hidden to reset the state
	hideToast();

	// Small delay to ensure the previous toast is removed from DOM
	// before showing the new one (prevents animation issues)
	setTimeout(() => {
		toastNotificationStore.set({
			toastVisibility: true,
			toastMessage: message,
			toastType: type,
			noNav: noNav
		});
	}, 10);
};

export const hideToast = () => {
	toastNotificationStore.update((store) => ({
		...store,
		toastVisibility: false
	}));
};

export const notifications = writable(null);
export const paymentRequestNotification = writable(null);

export const NotificationStore = writable({
	toPay: {
		approved: false,
		declined: false,
		pending: false
	},
	toReceive: {
		approved: false,
		declined: false,
		pending: false
	}
});

export const isAccountSwitched = writable(false);

export const currentBusinessData = writable(null);
export const currentUserBusinessDetails = writable(null);

// The current business's `business_settings` row (feature toggles), set once
// by the root layout. Always a full object — defaults fill any gaps.
export const businessSettings = writable({ ...DEFAULT_BUSINESS_SETTINGS });

export const isLoadingBusinessData = writable(false);
export const isLoadingUserData = writable(false);

export const inventoryItems = writable([]);
export const selectedInventoryItem = writable(null);

export const setBusinessData = (data) => {
	currentBusinessData.set(data);
};

export const setUserBusinessDetails = (data) => {
	currentUserBusinessDetails.set(data);
};

export const setLoadingBusinessData = (loading) => {
	isLoadingBusinessData.set(loading);
};

export const setLoadingUserData = (loading) => {
	isLoadingUserData.set(loading);
};


export const clearFuse360Context = () => {
	currentBusinessId.set(null);
	currentBusinessData.set(null);
	currentUserBusinessDetails.set(null);
	businessSettings.set({ ...DEFAULT_BUSINESS_SETTINGS });
	signedInUser.set(null);
	isLoadingBusinessData.set(false);
	isLoadingUserData.set(false);
	inventoryItems.set([]);
	selectedInventoryItem.set(null);

	// if (typeof localStorage !== 'undefined') {
	// 	localStorage.removeItem('selectedBusinessId');
	// 	localStorage.removeItem('businessData');
	// 	localStorage.removeItem('userBusinessDetails');
	// }
	if (typeof localStorage !== 'undefined') {
		localStorage.clear();
	}
};
