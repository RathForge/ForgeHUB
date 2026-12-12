// SPDX-License-Identifier: AGPL-3.0-or-later

// The staff panel (forge-platform) stays the source of truth for staff roles and permissions. forge-bridge asks it,
// as the acting staff member's Discord id, what that person may do.

export interface StaffRole {
	key: string;
	title: string;
	rank: number;
}

export interface StaffGrant {
	permission: string;
	/** The game server the grant is limited to, or null for every server. */
	server: string | null;
}

export interface StaffAccess {
	role: StaffRole;
	grants: Array<StaffGrant>;
}

export interface PanelClient {
	readonly configured: boolean;
	/** The staff member's role and grants, or null when this Discord account has no panel role. */
	getStaffAccess(discordId: string): Promise<StaffAccess | null>;
}

/**
 * Used until the panel client is written. The panel's API lives in forge-platform, which forge-bridge's authors
 * can't read yet, so no endpoint is guessed here: /forge/me reports the panel as not configured.
 */
export const UNCONFIGURED_PANEL: PanelClient = {
	configured: false,
	async getStaffAccess() {
		return null;
	},
};
