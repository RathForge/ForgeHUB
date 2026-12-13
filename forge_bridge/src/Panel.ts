// SPDX-License-Identifier: AGPL-3.0-or-later

// The staff panel (forge-platform) stays the source of truth for staff and their permissions. forge-bridge asks it,
// as the acting staff member's Discord id, what that person may do: GET /api/hub/me with the panel's `hub` service
// token (forge-platform, apps/forge-panel/server/http/routes/hub.ts).

export interface StaffPermission {
	permission: string;
	/** The game servers the permission covers, or '*' for every one. */
	servers: Array<string> | '*';
}

export interface StaffAccess {
	/** The staff member's panel user id. */
	user_id: string;
	display: string;
	locale: string;
	rank: number;
	servers: Array<string> | '*';
	permissions: Array<StaffPermission>;
}

export interface PanelClient {
	readonly configured: boolean;
	/** The staff member's access, or null when no active panel user has this Discord id. */
	getStaffAccess(discordId: string): Promise<StaffAccess | null>;
}

/** Used when no panel is set up (no token or no address): /forge/me reports the panel as not configured. */
export const UNCONFIGURED_PANEL: PanelClient = {
	configured: false,
	async getStaffAccess() {
		return null;
	},
};
