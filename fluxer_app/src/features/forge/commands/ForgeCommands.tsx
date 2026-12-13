// SPDX-License-Identifier: AGPL-3.0-or-later

import {UserSettingsModal} from '@app/features/app/components/dialogs/LoadableSettingsModals';
import {http} from '@app/features/platform/transport/RestTransport';
import * as ModalCommands from '@app/features/ui/commands/ModalCommands';
import {modal} from '@app/features/ui/commands/ModalCommands';

/** Served by forge-bridge through a Fluxer server extension (forge_bridge/extension.json). */
const FORGE_ME_ENDPOINT = '/forge/me';

type ForgePanelStatus = 'needs_discord' | 'not_configured' | 'no_role' | 'unavailable' | 'ok';

/** What the staff panel says the signed-in staff member may do (forge-platform's GET /api/hub/me). */
export interface ForgeStaffAccess {
	user_id: string;
	display: string;
	locale: string;
	rank: number;
	/** The game servers they work on, or '*' for every one. */
	servers: Array<string> | '*';
	permissions: Array<{permission: string; servers: Array<string> | '*'}>;
}

export interface ForgeMe {
	user_id: string;
	discord: {linked: false} | {linked: true; id: string; name: string};
	panel: {status: ForgePanelStatus; access: ForgeStaffAccess | null};
}

export async function fetchForgeMe(): Promise<ForgeMe> {
	const response = await http.get<ForgeMe>(FORGE_ME_ENDPOINT);
	return response.body;
}

/** Opens Settings at Connections, where the user links their Discord account. */
export function openConnectionsSettings(): void {
	ModalCommands.push(
		modal(
			() => (
				<UserSettingsModal
					initialTab="privacy_safety"
					initialSubtab="connections"
					data-flx="forge.forge-commands.open-connections-settings.user-settings-modal"
				/>
			),
			'user-settings',
		),
	);
}
