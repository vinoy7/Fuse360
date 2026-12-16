// Roles are stored lowercase. Owner and admin share most privileges; team
// members are read-mostly.

export const USER_ROLE = {
	OWNER: 'owner',
	ADMIN: 'admin',
	TEAM_MEMBER: 'team_member'
};

export const USER_ROLE_LABELS = {
	[USER_ROLE.OWNER]: 'Owner',
	[USER_ROLE.ADMIN]: 'Admin',
	[USER_ROLE.TEAM_MEMBER]: 'Team Member'
};

export const USER_ROLE_OPTIONS = Object.values(USER_ROLE).map((value) => ({
	value,
	label: USER_ROLE_LABELS[value]
}));

export const DEFAULT_USER_ROLE = USER_ROLE.ADMIN;

// Roles allowed to reverse a recorded payment or edit/delete a credit note.
export const ELEVATED_ROLES = [USER_ROLE.OWNER, USER_ROLE.ADMIN];

export function hasElevatedRole(role) {
	return ELEVATED_ROLES.includes(String(role || '').toLowerCase());
}

// Membership status on business_members / users.
export const MEMBER_STATUS = {
	ACTIVE: 'active',
	INVITED: 'invited',
	DEACTIVATED: 'deactivated'
};

export const MEMBER_STATUS_LABELS = {
	[MEMBER_STATUS.ACTIVE]: 'Active',
	[MEMBER_STATUS.INVITED]: 'Invited',
	[MEMBER_STATUS.DEACTIVATED]: 'Deactivated'
};

export const MEMBER_STATUS_OPTIONS = Object.values(MEMBER_STATUS).map((value) => ({
	value,
	label: MEMBER_STATUS_LABELS[value]
}));
