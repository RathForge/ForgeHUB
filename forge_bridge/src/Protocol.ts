// SPDX-License-Identifier: AGPL-3.0-or-later

// The request and reply shapes of Fluxer's server extension routes (fluxer_api/src/api/extension/ExtensionRoutes.ts).

export interface ForwardedConnection {
	provider: string;
	subject: string;
	name: string;
}

export interface ForwardedUser {
	id: string;
	/** Forge HUB forwards these (fluxer_api ExtensionRoutes forwardedUser); an older API leaves them out. */
	username?: string;
	global_name?: string | null;
	avatar?: string | null;
	flags: string;
	locale: string | null;
	token_type?: 'session' | 'bearer' | 'bot';
	capabilities: Array<string>;
	/** Present when the extension lists user_connections: the user's verified links to those providers. */
	connections?: Array<ForwardedConnection>;
}

/** Forge HUB: the guild a route names (its guild_param), with the caller's permissions there. */
export interface ForwardedGuild {
	id: string;
	name: string;
	icon: string | null;
	owner_id: string;
	/** The caller's permission bits in the guild, as a decimal string. */
	permissions: string;
}

export interface HttpRequest {
	v: 1;
	op: 'http';
	/** The matched route, for example "GET /forge/me". */
	route: string;
	path: string;
	params: Record<string, string>;
	query: Record<string, string>;
	body: unknown;
	raw_body: string | null;
	headers: Record<string, string>;
	user: ForwardedUser | null;
	admin: unknown;
	/** Present on routes with a guild_param: Fluxer has checked the caller is a member. */
	guild?: ForwardedGuild;
	ctx: {request_id: string | null; locale: string | null};
}

export interface Reply {
	status: number;
	body?: unknown;
	/** A binary body instead of JSON (Fluxer sends it as it is, with the content-type header). */
	body_base64?: string;
	headers?: Record<string, string>;
}

export function parseHttpRequest(value: unknown): HttpRequest | null {
	if (value === null || typeof value !== 'object') return null;
	const request = value as Partial<HttpRequest>;
	if (request.v !== 1 || request.op !== 'http' || typeof request.route !== 'string') return null;
	return request as HttpRequest;
}

export function errorReply(status: number, code: string, message: string, extra?: Record<string, unknown>): Reply {
	return {status, body: {code, message, ...extra}};
}
