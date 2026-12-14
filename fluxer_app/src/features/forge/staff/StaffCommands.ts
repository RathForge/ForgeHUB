// SPDX-License-Identifier: AGPL-3.0-or-later

import {readErrorBody} from '@app/features/forge/projects/ProjectHelpers';
import {type InboxFilter, inboxParams, playersParams} from '@app/features/forge/staff/StaffHelpers';
import type {
	PlayerDetailResponse,
	PlayerSearchResponse,
	ServerDto,
	StaffTicketDto,
	TicketQueuePage,
} from '@app/features/forge/staff/StaffTypes';
import {http} from '@app/features/platform/transport/RestTransport';
import {HttpError} from '@app/features/platform/types/EndpointError';

/**
 * The staff panel's read views, served by forge-bridge through the Fluxer server extension like /forge/board. The
 * bridge asks the panel as the signed-in person's linked Discord account and passes the panel's JSON through.
 */
const INBOX = '/forge/inbox';
const SERVERS = '/forge/servers';
const PLAYERS = '/forge/players';

export async function fetchInbox(filter: InboxFilter): Promise<TicketQueuePage> {
	return (await http.get<TicketQueuePage>(INBOX, {query: inboxParams(filter)})).body;
}

export async function fetchTicket(id: number): Promise<StaffTicketDto> {
	return (await http.get<StaffTicketDto>(`${INBOX}/${encodeURIComponent(String(id))}`)).body;
}

export async function fetchServers(): Promise<Array<ServerDto>> {
	return (await http.get<Array<ServerDto>>(SERVERS)).body;
}

/** Rationed by the panel (20 a minute per person): only on an explicit search. */
export async function searchPlayers(server: string, q: string): Promise<PlayerSearchResponse> {
	return (await http.get<PlayerSearchResponse>(PLAYERS, {query: playersParams(server, q)})).body;
}

export async function fetchPlayer(server: string, accountId: string): Promise<PlayerDetailResponse> {
	return (
		await http.get<PlayerDetailResponse>(`${PLAYERS}/${encodeURIComponent(server)}/${encodeURIComponent(accountId)}`)
	).body;
}

export interface StaffFailure {
	status: number | null;
	/**
	 * The bridge's code: needs_discord, no_role, not_allowed, not_found, invalid, rate_limited, feature_off,
	 * server_unreachable, panel_unavailable, panel_error; or null.
	 */
	code: string | null;
	/** The bridge's own explanation, to show as is; '' when there is none. */
	message: string;
}

export function staffFailureOf(error: unknown): StaffFailure {
	if (!(error instanceof HttpError)) return {status: null, code: null, message: ''};
	const body = readErrorBody(error.body);
	return {status: error.status, code: body?.code ?? null, message: body?.message ?? ''};
}
