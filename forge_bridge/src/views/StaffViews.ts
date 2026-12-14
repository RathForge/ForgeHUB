// SPDX-License-Identifier: AGPL-3.0-or-later

// The staff panel's read views in Forge: the ticket inbox, the servers and the players. forge-bridge asks the panel's
// Forge HUB API (`/api/hub/…`, forge-platform apps/forge-panel/server/http/routes/hub-reads.ts) as the signed-in
// staff member's linked Discord account, so each answers exactly what that person's panel role shows, and passes the
// panel's answer through. Nothing here writes: replying, claiming and the like stay on the panel for now.

import type {PanelClient} from '../Panel';
import {errorReply, type HttpRequest, type Reply} from '../Protocol';

export interface ViewDeps {
	panel: PanelClient;
	/** The id of the Fluxer connection provider set up for Discord. */
	discordProvider: string;
	log?: (message: string, details?: Record<string, unknown>) => void;
}

interface View {
	/** The panel path for this request; params are encoded here. */
	path: (request: HttpRequest) => string;
	/** The query keys passed on to the panel; any other is dropped. */
	query: ReadonlyArray<string>;
}

const segment = (value: string | undefined) => encodeURIComponent(value ?? '');

export const VIEWS: Readonly<Record<string, View>> = {
	'GET /forge/servers': {path: () => '/api/hub/servers', query: []},
	'GET /forge/inbox': {
		path: () => '/api/hub/tickets',
		query: ['status', 'server', 'category', 'claimedBy', 'opener', 'q', 'sort', 'page'],
	},
	'GET /forge/inbox/:id': {path: (request) => `/api/hub/tickets/${segment(request.params.id)}`, query: []},
	'GET /forge/players': {path: () => '/api/hub/players', query: ['server', 'q', 'limit']},
	'GET /forge/players/:server/:accountId': {
		path: (request) => `/api/hub/players/${segment(request.params.server)}/${segment(request.params.accountId)}`,
		query: [],
	},
};

/** The panel path and query for a view request. */
export function panelPath(view: View, request: HttpRequest): string {
	const query = new URLSearchParams();
	for (const key of view.query) {
		const value = request.query[key];
		if (typeof value === 'string' && value !== '') query.set(key, value);
	}
	const search = query.toString();
	return search ? `${view.path(request)}?${search}` : view.path(request);
}

const keyOf = (body: unknown): string | null =>
	typeof body === 'object' && body !== null && typeof (body as {key?: unknown}).key === 'string'
		? (body as {key: string}).key
		: null;

/** A panel refusal as Forge's own error: a code the app can act on, and the panel's key for the rest. */
export function panelRefusal(status: number, body: unknown): Reply {
	const key = keyOf(body);
	if (status === 403 && key === 'hub.not_staff') {
		return errorReply(403, 'no_role', 'Your Discord account has no staff role in the panel.');
	}
	if (status === 403 || status === 428) {
		return errorReply(403, 'not_allowed', "Your panel role doesn't include this.", {panel_key: key});
	}
	if (status === 404)
		return errorReply(404, 'not_found', "That isn't there, or your role can't see it.", {panel_key: key});
	if (status === 400) return errorReply(400, 'invalid', 'The panel refused this search.', {panel_key: key});
	if (status === 429) return errorReply(429, 'rate_limited', 'Too many searches. Wait a minute and try again.');
	if (status === 503 && key === 'feature.disabled') {
		return errorReply(503, 'feature_off', 'The panel has this turned off.', {panel_key: key});
	}
	if ((status === 503 || status === 504) && key?.startsWith('agent.')) {
		return errorReply(status, 'server_unreachable', "The game server didn't answer.", {panel_key: key});
	}
	return errorReply(502, 'panel_error', `The panel answered ${status}.`, {panel_key: key});
}

/** Answers a view route, or null when the request isn't one. */
export async function answerView(request: HttpRequest, deps: ViewDeps): Promise<Reply | null> {
	const view = VIEWS[request.route];
	if (!view) return null;
	const user = request.user;
	if (!user) return errorReply(401, 'unauthorized', 'Sign in to use Forge.');
	const discord = user.connections?.find((connection) => connection.provider === deps.discordProvider);
	if (!discord) return errorReply(403, 'needs_discord', 'Link your Discord account to use the staff tools.');
	if (!deps.panel.configured) return errorReply(503, 'panel_unavailable', "Forge isn't connected to the staff panel.");
	let answer: Awaited<ReturnType<PanelClient['read']>>;
	try {
		answer = await deps.panel.read(discord.subject, panelPath(view, request));
	} catch (error) {
		deps.log?.('panel view failed', {route: request.route, error: String(error), request_id: request.ctx.request_id});
		return errorReply(503, 'panel_unavailable', "The staff panel didn't answer. Try again in a moment.");
	}
	if (answer.status === 200) return {status: 200, body: answer.body};
	return panelRefusal(answer.status, answer.body);
}
