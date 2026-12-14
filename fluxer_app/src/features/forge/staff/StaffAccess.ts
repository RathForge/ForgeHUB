// SPDX-License-Identifier: AGPL-3.0-or-later

import type {ForgeStaffAccess} from '@app/features/forge/commands/ForgeCommands';
import ServersStore from '@app/features/forge/staff/ServersStore';
import {hasPermission, permissionScope, type ServerChoice, serverChoices} from '@app/features/forge/staff/StaffHelpers';
import {STAFF_PERMISSIONS, type StaffView} from '@app/features/forge/staff/StaffTypes';
import ForgeAccess from '@app/features/forge/state/ForgeAccess';

/** What the staff panel lets the signed-in person do, once Forge knows they have a staff role; otherwise null. */
export function staffAccess(): ForgeStaffAccess | null {
	if (ForgeAccess.state !== 'ready') return null;
	const panel = ForgeAccess.me?.panel;
	return panel?.status === 'ok' ? panel.access : null;
}

/** A staff view shows only when the person's panel role holds its permission on at least one server. */
export function staffViewAvailable(view: StaffView): boolean {
	return hasPermission(staffAccess(), STAFF_PERMISSIONS[view]);
}

/** The servers a view's server filter offers, named once the servers list is known. */
export function staffViewServers(view: StaffView): Array<ServerChoice> {
	const access = staffAccess();
	if (!access) return [];
	return serverChoices(permissionScope(access, STAFF_PERMISSIONS[view]), access.servers, ServersStore.servers ?? []);
}

/** Loads the servers list for names in a picker, when the person may see it. */
export function loadServerNames(): void {
	if (staffViewAvailable('servers')) ServersStore.ensureLoaded();
}
