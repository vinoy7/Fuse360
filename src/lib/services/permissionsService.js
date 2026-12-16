import { supabase } from '$lib/supabaseClient';
import { writable, derived, get } from 'svelte/store';
import { getCurrentUser } from './Adaptor/AuthService';
import { REVERSAL_ROLES } from '$lib/utils/paymentReversal';
import { ELEVATED_ROLES, USER_ROLE_LABELS, DEFAULT_USER_ROLE } from '$lib/utils/constants/user';

// Store for the user's current role. `businessId` records which business the
// resolved role belongs to, so a re-mount for the same business can reuse it
// instead of blanking it out and re-fetching (which flashes gated UI).
export const userRole = writable({
	loading: true,
	role: null,
	error: null,
	businessId: null
});

/**
 * Seed the role synchronously from data the app already has (the layout's
 * SSR business list carries every membership's role). Called on hydration and
 * on business switch so permission-gated UI is correct on first paint.
 * @param {string} businessId
 * @param {string|null|undefined} role
 */
export function setUserRole(businessId, role) {
	if (!businessId) return;
	const normalized = role ? String(role).toLowerCase() : null;
	const current = get(userRole);
	if (current.businessId === businessId && current.role === normalized && !current.loading) {
		return;
	}
	userRole.set({ loading: false, role: normalized, error: null, businessId });
}

// Define permission configurations - easy to modify later
export const permissionConfig = {
	// Define which roles can access which features
	inviteMembers: ['owner'],
	viewFullAccountNumbers: ['owner'], // Currently only owners can invite
	manageCreditNotes: ['owner', 'admin'], // Edit / delete a credit note
	reversePayments: REVERSAL_ROLES, // Undo a recorded payment
	editPurchaseOrders: ELEVATED_ROLES, // Edit an existing purchase order
	createOrderForOverdueVendor: ELEVATED_ROLES, // Create a delivery order for a vendor with overdue payments
	manageBusinessSettings: ['owner'], // See and change the Orders / Payments toggles in Settings > General
	viewDashboardOverview: ELEVATED_ROLES, // See the dashboard's Overview figures and charts
	setPaymentDate: ELEVATED_ROLES, // Pick a Payment Date when recording a payment (others record as of today)
	downloadVendors: ELEVATED_ROLES // Download every vendor's details as a CSV from the Vendors page
};

// Derived store that transforms the role into permissions
export const userPermissions = derived(userRole, ($userRole) => {
	if ($userRole.loading) {
		return { loading: true };
	}

	const role = $userRole.role;
	const permissions = {
		loading: false,
		role: role,
		// Check each permission against the user's role
		canInviteMembers: permissionConfig.inviteMembers.includes(role),
		canViewFullAccountNumbers: permissionConfig.viewFullAccountNumbers.includes(role),
		canManageCreditNotes: permissionConfig.manageCreditNotes.includes(role),
		canReversePayments: permissionConfig.reversePayments.includes(role),
		canEditPurchaseOrders: permissionConfig.editPurchaseOrders.includes(role),
		canCreateOrderForOverdueVendor: permissionConfig.createOrderForOverdueVendor.includes(role),
		canManageBusinessSettings: permissionConfig.manageBusinessSettings.includes(role),
		canViewDashboardOverview: permissionConfig.viewDashboardOverview.includes(role),
		canSetPaymentDate: permissionConfig.setPaymentDate.includes(role),
		canDownloadVendors: permissionConfig.downloadVendors.includes(role)
		// Add more as needed
	};

	return permissions;
});

/**
 * Loads the user's role for a specific business
 * @param {string} businessId - The business ID to check
 */
export async function loadUserRole(businessId, { force = false } = {}) {
	try {
		if (!businessId) {
			userRole.set({ loading: false, role: null, error: 'No business ID', businessId: null });
			return;
		}

		const current = get(userRole);
		const alreadyResolved = current.businessId === businessId && current.loading === false;

		// Already know the role for this business (seeded from layout data or a
		// previous load) — reuse it. Blanking it out to re-fetch is exactly what
		// makes permission-gated buttons disappear then pop back in.
		if (alreadyResolved && !force) {
			return { success: true, role: current.role };
		}

		// Only show a loading state when there is nothing usable for this business.
		if (!alreadyResolved) {
			userRole.set({ loading: true, role: null, error: null, businessId });
		}

		const currentUser = await getCurrentUser();

		if (!currentUser) {
			userRole.set({
				loading: false,
				role: alreadyResolved ? current.role : null,
				error: 'User not authenticated',
				businessId
			});
			return;
		}

		const { data, error } = await supabase
			.from('business_members')
			.select('role')
			.eq('business_id', businessId)
			.eq('user_id', currentUser.id)
			.single();

		if (error || !data) {
			userRole.set({
				loading: false,
				role: alreadyResolved ? current.role : null,
				error: error?.message || 'No role found for this business',
				businessId
			});
			return;
		}

		const role = data.role?.toLowerCase() || null;

		// Update the role store
		userRole.set({ loading: false, role, error: null, businessId });
		return { success: true, role, data };
	} catch (error) {
		console.error('Error loading user role:', error);
		const current = get(userRole);
		userRole.set({
			loading: false,
			role: current.businessId === businessId ? current.role : null,
			error: error.message,
			businessId
		});
	}
}

/**
 * Display label for the current user's role in a business ("Owner", "Team Member"),
 * stamped as the created-by / recorded-by role on new records. Reuses the role
 * store when it already holds this business; falls back to 'Admin' if no role is found.
 * @param {string} businessId
 * @returns {Promise<string>}
 */
export async function getUserRoleLabel(businessId) {
	const result = await loadUserRole(businessId);
	const role = result?.role;
	if (!role) return USER_ROLE_LABELS[DEFAULT_USER_ROLE];
	return USER_ROLE_LABELS[role] || role.charAt(0).toUpperCase() + role.slice(1);
}
