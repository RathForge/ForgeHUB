// SPDX-License-Identifier: AGPL-3.0-or-later

// Who may use the board: anyone the staff panel gives a role, asked by Discord id. The answer is kept for a short
// while so that dragging cards around doesn't ask the panel each time; a role taken away stops working within that.

import type {PanelClient, StaffAccess} from '../Panel';
import {BoardError} from './BoardModel';

const KEEP_MS = 30_000;
const MAX_ENTRIES = 500;

export interface Staff {
	discordId: string;
	access: StaffAccess;
}

export class StaffGate {
	private readonly cache = new Map<string, {access: StaffAccess | null; until: number}>();

	constructor(
		private readonly panel: PanelClient,
		private readonly now: () => number = Date.now,
	) {}

	/** The staff member with this Discord id, or a 403/503 refusal. */
	async require(discordId: string): Promise<Staff> {
		if (!this.panel.configured) {
			throw new BoardError(503, 'board_unavailable', 'Forge isn’t connected to the staff panel yet.');
		}
		const now = this.now();
		const kept = this.cache.get(discordId);
		let access: StaffAccess | null;
		if (kept && kept.until > now) {
			access = kept.access;
		} else {
			try {
				access = await this.panel.getStaffAccess(discordId);
			} catch {
				throw new BoardError(503, 'board_unavailable', 'The staff panel isn’t responding. Try again in a moment.');
			}
			if (this.cache.size >= MAX_ENTRIES) this.cache.clear();
			this.cache.set(discordId, {access, until: now + KEEP_MS});
		}
		if (!access) throw new BoardError(403, 'no_role', 'The staff panel has no role for this Discord account.');
		return {discordId, access};
	}
}
