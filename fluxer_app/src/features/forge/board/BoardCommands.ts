// SPDX-License-Identifier: AGPL-3.0-or-later

import {type BoardErrorBody, readErrorBody} from '@app/features/forge/board/BoardHelpers';
import type {
	Board,
	Card,
	CardDetails,
	CardFields,
	McpKeyCreated,
	McpKeyStatus,
	StageId,
} from '@app/features/forge/board/BoardTypes';
import {http} from '@app/features/platform/transport/RestTransport';
import {HttpError} from '@app/features/platform/types/EndpointError';
import {APIErrorCodes} from '@fluxer/constants/src/ApiErrorCodes';

/** Served by forge-bridge through the Fluxer server extension, like /forge/me. */
const BOARD = '/forge/board';
const MCP_KEY = `${BOARD}/mcp-key`;
const card = (id: string) => `${BOARD}/cards/${encodeURIComponent(id)}`;

export async function fetchBoard(): Promise<Board> {
	return (await http.get<Board>(BOARD)).body;
}

export async function fetchCard(id: string): Promise<Card> {
	return (await http.get<Card>(card(id))).body;
}

export async function createArea(name: string): Promise<{name: string}> {
	return (await http.post<{name: string}>(`${BOARD}/areas`, {body: {name}})).body;
}

export async function createCard(fields: CardFields): Promise<Card> {
	return (await http.post<Card>(`${BOARD}/cards`, {body: fields})).body;
}

export interface CardChanges {
	revision: number;
	title?: string;
	area?: string;
	stage?: StageId;
	owner?: string;
	due?: string;
	notes?: string;
	details?: CardDetails;
}

/** Fails with 409 `conflict` when `revision` isn't the card's current one. */
export async function updateCard(id: string, changes: CardChanges): Promise<Card> {
	return (await http.patch<Card>(card(id), {body: changes})).body;
}

export async function moveCard(id: string, stage: StageId): Promise<Card> {
	return (await http.post<Card>(`${card(id)}/move`, {body: {stage}})).body;
}

/** Archives the card; the bridge keeps it. */
export async function archiveCard(id: string): Promise<void> {
	await http.delete(card(id));
}

export async function fetchMcpKey(): Promise<McpKeyStatus> {
	return (await http.get<McpKeyStatus>(MCP_KEY)).body;
}

/**
 * A sudo route. Sent with an empty body: when Fluxer answers SUDO_MODE_REQUIRED, the REST client opens the usual
 * sudo verification modal (password, authenticator, passkey or email code) and repeats the request with the proof.
 */
export async function createMcpKey(): Promise<McpKeyCreated> {
	return (await http.post<McpKeyCreated>(MCP_KEY, {body: {}})).body;
}

export async function deleteMcpKey(): Promise<void> {
	await http.delete(MCP_KEY);
}

export interface BoardFailure {
	status: number | null;
	/** The bridge's code (invalid, no_role, not_found, conflict, board_unavailable…), or null. */
	code: string | null;
	/** The bridge's own explanation, to show as is; '' when there is none. */
	message: string;
}

export function boardFailureOf(error: unknown): BoardFailure {
	if (!(error instanceof HttpError)) return {status: null, code: null, message: ''};
	const body: BoardErrorBody | null = readErrorBody(error.body);
	return {status: error.status, code: body?.code ?? null, message: body?.message ?? ''};
}

export function isConflict(failure: BoardFailure): boolean {
	return failure.status === 409 || failure.code === 'conflict';
}

/** The person closed the sudo verification modal instead of confirming. */
export function isSudoCancelled(failure: BoardFailure): boolean {
	return failure.code === APIErrorCodes.SUDO_MODE_REQUIRED;
}
