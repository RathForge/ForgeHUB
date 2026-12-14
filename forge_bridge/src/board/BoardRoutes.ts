// SPDX-License-Identifier: AGPL-3.0-or-later

// The board's routes (deploy/forgehub/extensions.json lists them). The app's routes need a signed-in Fluxer user with
// Discord linked and a panel role; /forge/mcp and /forge/discord/interactions carry their own proof instead.

import type {KeyObject} from 'node:crypto';
import {errorReply, type HttpRequest, type Reply} from '../Protocol';
import {BoardError} from './BoardModel';
import type {BoardStore} from './BoardStore';
import {answerDiscord, type DiscordCommandConfig} from './Discord';
import {answerMcp} from './Mcp';
import {hashMcpKey, MCP_KEY_HEADER, newMcpKey} from './McpKeys';
import type {Staff, StaffGate} from './StaffGate';

export interface BoardDeps {
	store: BoardStore;
	gate: StaffGate;
	/** The public address of the MCP endpoint, shown to people who make a key. */
	mcpEndpoint: string;
	discord: {config: DiscordCommandConfig; key: KeyObject} | null;
}

type Handler = (request: HttpRequest, board: BoardDeps, staff: Staff) => Reply | Promise<Reply>;

const ok = (body: unknown, status = 200): Reply => ({status, body});

function body(request: HttpRequest): Record<string, unknown> {
	const value = request.body;
	if (value === null || value === undefined) return {};
	if (typeof value !== 'object' || Array.isArray(value)) throw new BoardError(400, 'invalid', 'Send a JSON object.');
	return value as Record<string, unknown>;
}

const cardId = (request: HttpRequest) => request.params.id ?? '';

const STAFF_ROUTES: Record<string, Handler> = {
	'GET /forge/board': (_request, board) => ok(board.store.view()),
	'GET /forge/board/cards/:id': (request, board) => ok(board.store.card(cardId(request))),
	'POST /forge/board/areas': (request, board) => ok(board.store.addArea(body(request).name), 201),
	'POST /forge/board/cards': (request, board, staff) => ok(board.store.createCard(body(request), staff.access.display), 201),
	'PATCH /forge/board/cards/:id': (request, board, staff) =>
		ok(board.store.updateCard(cardId(request), body(request), staff.access.display)),
	'POST /forge/board/cards/:id/move': (request, board, staff) =>
		ok(board.store.moveCard(cardId(request), body(request).stage, staff.access.display)),
	'DELETE /forge/board/cards/:id': (request, board, staff) => {
		board.store.archiveCard(cardId(request), staff.access.display);
		return {status: 204};
	},
	'GET /forge/board/mcp-key': (_request, board, staff) => {
		const createdAt = board.store.mcpKeyCreatedAt(staff.discordId);
		return ok({exists: createdAt !== null, created_at: createdAt, endpoint: board.mcpEndpoint});
	},
	// A sudo route: Fluxer checks the password or second factor before it gets here. A new key replaces the old one.
	'POST /forge/board/mcp-key': (_request, board, staff) => {
		const key = newMcpKey();
		const createdAt = board.store.setMcpKey(staff.discordId, hashMcpKey(key));
		return ok({key, endpoint: board.mcpEndpoint, created_at: createdAt}, 201);
	},
	'DELETE /forge/board/mcp-key': (_request, board, staff) => {
		board.store.deleteMcpKey(staff.discordId);
		return {status: 204};
	},
};

export const BOARD_ROUTES = [...Object.keys(STAFF_ROUTES), 'POST /forge/mcp', 'GET /forge/mcp', 'POST /forge/discord/interactions'];

function refusal(error: unknown): Reply {
	if (error instanceof BoardError) return errorReply(error.status, error.code, error.message);
	throw error;
}

/** Answers a board route, or returns null when the route isn't the board's. */
export async function answerBoard(
	request: HttpRequest,
	board: BoardDeps | null,
	discordProvider: string,
): Promise<Reply | null> {
	const isBoard = BOARD_ROUTES.includes(request.route);
	if (!isBoard) return null;
	if (!board) return errorReply(503, 'board_unavailable', 'The board isn’t set up on this server.');
	if (request.route === 'GET /forge/mcp') {
		// No server-sent events: MCP clients then send each message as a POST.
		return errorReply(405, 'method_not_allowed', 'POST MCP messages to this address.');
	}
	if (request.route === 'POST /forge/mcp') {
		return answerMcp(request.body, request.headers[MCP_KEY_HEADER], board);
	}
	if (request.route === 'POST /forge/discord/interactions') {
		if (!board.discord) return errorReply(404, 'not_found', 'The Discord command isn’t set up.');
		return answerDiscord(request.headers, request.raw_body, {...board.discord, store: board.store, gate: board.gate});
	}
	const user = request.user;
	if (!user) return errorReply(401, 'unauthorized', 'Sign in to use Forge.');
	const discord = user.connections?.find((connection) => connection.provider === discordProvider);
	if (!discord) return errorReply(403, 'needs_discord', 'Link your Discord account in Settings, Connections.');
	try {
		const staff = await board.gate.require(discord.subject);
		return await STAFF_ROUTES[request.route](request, board, staff);
	} catch (error) {
		return refusal(error);
	}
}
