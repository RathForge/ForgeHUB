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

/** A panel answer as it came: its status and its JSON body (null when there is none or it isn't JSON). */
export interface PanelAnswer {
	status: number;
	body: unknown;
}

export interface PanelClient {
	readonly configured: boolean;
	/** The staff member's access, or null when no active panel user has this Discord id. */
	getStaffAccess(discordId: string): Promise<StaffAccess | null>;
	/**
	 * One of the panel's Forge HUB read views (`/api/hub/…`, path and query), as the staff member with this Discord id.
	 * Throws when the panel can't be reached or its answer is too large.
	 */
	read(discordId: string, pathAndQuery: string): Promise<PanelAnswer>;
}

/** Used when no panel is set up (no token or no address): /forge/me reports the panel as not configured. */
export const UNCONFIGURED_PANEL: PanelClient = {
	configured: false,
	async getStaffAccess() {
		return null;
	},
	async read() {
		throw new Error('the panel is not configured');
	},
};
