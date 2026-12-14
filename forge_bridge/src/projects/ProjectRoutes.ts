// SPDX-License-Identifier: AGPL-3.0-or-later

// The project and docs routes (deploy/forgehub/extensions.json lists them). Every app route needs a signed-in Forge HUB user;
// what they may do is decided per project by their roles (Projects.access). /forge/mcp and
// /forge/discord/interactions carry their own proof instead.

import type {KeyObject} from 'node:crypto';
import {errorReply, type HttpRequest, type Reply} from '../Protocol';
import {Cards} from './Cards';
import {answerDiscord, type DiscordCommandConfig} from './Discord';
import type {ForgeData} from './ForgeData';
import {answerMcp} from './Mcp';
import {hashMcpKey, MCP_KEY_HEADER, newMcpKey} from './McpKeys';
import type {Actor} from './Projects';
import type {ProjectsResponse} from './ProjectTypes';
import {Refusal} from './Validate';

export interface ProjectDeps {
	data: ForgeData;
	/** Forge HUB user ids of the Forge admins (FORGE_ADMIN_USERS). */
	admins: ReadonlySet<string>;
	/** The public address of the MCP endpoint, shown to people who make a key. */
	mcpEndpoint: string;
	discord: {config: DiscordCommandConfig; key: KeyObject} | null;
}

type Handler = (request: HttpRequest, deps: ProjectDeps, actor: Actor) => Reply;

const ok = (body: unknown, status = 200): Reply => ({status, body});
const none: Reply = {status: 204};

function body(request: HttpRequest): Record<string, unknown> {
	const value = request.body;
	if (value === null || value === undefined) return {};
	if (typeof value !== 'object' || Array.isArray(value)) throw new Refusal(400, 'invalid', 'Send a JSON object.');
	return value as Record<string, unknown>;
}

const param = (request: HttpRequest, name: string) => request.params[name] ?? '';

/** The project in the route, as this person sees it. */
function access(request: HttpRequest, deps: ProjectDeps, actor: Actor) {
	return deps.data.projects.access(param(request, 'project'), actor);
}

const number = (request: HttpRequest) => Cards.number(param(request, 'number'));

const USER_ROUTES: Record<string, Handler> = {
	'GET /forge/projects': (_request, deps, actor) => {
		const response: ProjectsResponse = {
			me: deps.data.projects.person(actor.userId),
			forge_admin: actor.admin,
			projects: deps.data.projects.list(actor),
		};
		return ok(response);
	},
	'POST /forge/projects': (request, deps, actor) => ok(deps.data.projects.create(body(request), actor), 201),
	'GET /forge/projects/:project': (request, deps, actor) => ok(deps.data.projects.detail(access(request, deps, actor))),
	'PATCH /forge/projects/:project': (request, deps, actor) =>
		ok(deps.data.projects.update(access(request, deps, actor), body(request))),
	'PUT /forge/projects/:project/stages': (request, deps, actor) =>
		ok(deps.data.projects.setStages(access(request, deps, actor), body(request))),
	'POST /forge/projects/:project/areas': (request, deps, actor) =>
		ok(deps.data.projects.addArea(access(request, deps, actor), body(request).name), 201),
	'DELETE /forge/projects/:project/areas/:area': (request, deps, actor) =>
		ok(deps.data.projects.deleteArea(access(request, deps, actor), param(request, 'area'))),
	'POST /forge/projects/:project/roles': (request, deps, actor) =>
		ok(deps.data.projects.createRole(access(request, deps, actor), body(request)), 201),
	'PATCH /forge/projects/:project/roles/:role': (request, deps, actor) =>
		ok(deps.data.projects.updateRole(access(request, deps, actor), param(request, 'role'), body(request))),
	'DELETE /forge/projects/:project/roles/:role': (request, deps, actor) =>
		ok(deps.data.projects.deleteRole(access(request, deps, actor), param(request, 'role'))),
	'GET /forge/projects/:project/members': (request, deps, actor) =>
		ok({members: deps.data.projects.members(access(request, deps, actor))}),
	'PATCH /forge/projects/:project/members/:user': (request, deps, actor) =>
		ok(deps.data.projects.setMemberRoles(access(request, deps, actor), param(request, 'user'), body(request))),
	'DELETE /forge/projects/:project/members/:user': (request, deps, actor) => {
		deps.data.projects.removeMember(access(request, deps, actor), param(request, 'user'));
		return none;
	},
	'GET /forge/projects/:project/invites': (request, deps, actor) =>
		ok({invites: deps.data.projects.invites(access(request, deps, actor))}),
	'POST /forge/projects/:project/invites': (request, deps, actor) =>
		ok(deps.data.projects.createInvite(access(request, deps, actor), body(request)), 201),
	'DELETE /forge/projects/:project/invites/:code': (request, deps, actor) => {
		deps.data.projects.revokeInvite(access(request, deps, actor), param(request, 'code'));
		return none;
	},
	'GET /forge/invites/:code': (request, deps, actor) =>
		ok(deps.data.projects.previewInvite(param(request, 'code'), actor)),
	'POST /forge/invites/:code': (request, deps, actor) =>
		ok(deps.data.projects.acceptInvite(param(request, 'code'), actor)),
	'GET /forge/projects/:project/activity': (request, deps, actor) =>
		ok({entries: deps.data.projects.activity(access(request, deps, actor), request.query.before)}),
	'GET /forge/projects/:project/board': (request, deps, actor) =>
		ok(deps.data.cards.board(access(request, deps, actor))),
	'POST /forge/projects/:project/cards': (request, deps, actor) =>
		ok(deps.data.cards.create(access(request, deps, actor), body(request)), 201),
	'GET /forge/projects/:project/cards/:number': (request, deps, actor) =>
		ok(deps.data.cards.card(access(request, deps, actor), number(request))),
	'PATCH /forge/projects/:project/cards/:number': (request, deps, actor) =>
		ok(deps.data.cards.update(access(request, deps, actor), number(request), body(request))),
	'POST /forge/projects/:project/cards/:number/move': (request, deps, actor) =>
		ok(deps.data.cards.move(access(request, deps, actor), number(request), body(request))),
	'DELETE /forge/projects/:project/cards/:number': (request, deps, actor) => {
		deps.data.cards.archive(access(request, deps, actor), number(request));
		return none;
	},
	'POST /forge/projects/:project/cards/:number/comments': (request, deps, actor) =>
		ok(deps.data.cards.comment(access(request, deps, actor), number(request), body(request).body), 201),
	'DELETE /forge/projects/:project/comments/:id': (request, deps, actor) => {
		deps.data.cards.deleteComment(access(request, deps, actor), param(request, 'id'));
		return none;
	},
	'GET /forge/my-tasks': (_request, deps, actor) => ok(deps.data.cards.myTasks(actor)),
	// Fluxer checks the caller is in the server and forwards their permissions there (the route's guild_param).
	'PUT /forge/projects/:project/server/:guild': (request, deps, actor) =>
		ok(deps.data.projects.linkGuild(access(request, deps, actor), request.guild)),
	'DELETE /forge/projects/:project/server': (request, deps, actor) =>
		ok(deps.data.projects.unlinkGuild(access(request, deps, actor))),
	'GET /forge/projects/:project/pages': (request, deps, actor) => ok(deps.data.docs.list(access(request, deps, actor))),
	'POST /forge/projects/:project/pages': (request, deps, actor) =>
		ok(deps.data.docs.create(access(request, deps, actor), body(request)), 201),
	'GET /forge/projects/:project/pages/:page': (request, deps, actor) =>
		ok(deps.data.docs.page(access(request, deps, actor), param(request, 'page'))),
	'PUT /forge/projects/:project/pages/:page': (request, deps, actor) =>
		ok(deps.data.docs.save(access(request, deps, actor), param(request, 'page'), body(request))),
	'PATCH /forge/projects/:project/pages/:page': (request, deps, actor) =>
		ok(deps.data.docs.rename(access(request, deps, actor), param(request, 'page'), body(request))),
	'DELETE /forge/projects/:project/pages/:page': (request, deps, actor) => {
		deps.data.docs.archive(access(request, deps, actor), param(request, 'page'));
		return none;
	},
	'POST /forge/projects/:project/pages/:page/move': (request, deps, actor) =>
		ok(deps.data.docs.move(access(request, deps, actor), param(request, 'page'), body(request))),
	'POST /forge/projects/:project/pages/:page/restore': (request, deps, actor) =>
		ok(deps.data.docs.restore(access(request, deps, actor), param(request, 'page'))),
	'GET /forge/projects/:project/archived-pages': (request, deps, actor) =>
		ok(deps.data.docs.archived(access(request, deps, actor))),
	'PUT /forge/projects/:project/pages/:page/access': (request, deps, actor) =>
		ok(deps.data.docs.setAccess(access(request, deps, actor), param(request, 'page'), body(request))),
	'POST /forge/projects/:project/pages/:page/files': (request, deps, actor) =>
		ok(deps.data.docs.upload(access(request, deps, actor), param(request, 'page'), body(request)), 201),
	'GET /forge/projects/:project/files/:file': (request, deps, actor) =>
		deps.data.docs.file(access(request, deps, actor), param(request, 'file')),
	'PUT /forge/projects/:project/pages/:page/cards/:number': (request, deps, actor) =>
		ok(deps.data.docs.linkCard(access(request, deps, actor), param(request, 'page'), number(request))),
	'DELETE /forge/projects/:project/pages/:page/cards/:number': (request, deps, actor) =>
		ok(deps.data.docs.unlinkCard(access(request, deps, actor), param(request, 'page'), number(request))),
	'GET /forge/search': (request, deps, actor) =>
		ok(deps.data.docs.search(actor, request.query.q, request.query.project)),
	'GET /forge/mcp-key': (_request, deps, actor) => {
		const createdAt = deps.data.mcpKeyCreatedAt(actor.userId);
		return ok({exists: createdAt !== null, created_at: createdAt, endpoint: deps.mcpEndpoint});
	},
	// A sudo route: Fluxer checks the password or second factor before it gets here. A new key replaces the old one.
	'POST /forge/mcp-key': (_request, deps, actor) => {
		const key = newMcpKey();
		const createdAt = deps.data.setMcpKey(actor.userId, hashMcpKey(key));
		return ok({key, endpoint: deps.mcpEndpoint, created_at: createdAt}, 201);
	},
	'DELETE /forge/mcp-key': (_request, deps, actor) => {
		deps.data.deleteMcpKey(actor.userId);
		return none;
	},
};

export const PROJECT_ROUTES = [
	...Object.keys(USER_ROUTES),
	'POST /forge/mcp',
	'GET /forge/mcp',
	'POST /forge/discord/interactions',
];

export function refusalReply(error: unknown): Reply {
	if (error instanceof Refusal) return errorReply(error.status, error.code, error.message, error.extra);
	throw error;
}

/** Answers a project route, or returns null when the route isn't one. */
export async function answerProjects(
	request: HttpRequest,
	deps: ProjectDeps | null,
	discordProvider: string,
): Promise<Reply | null> {
	if (!PROJECT_ROUTES.includes(request.route)) return null;
	if (!deps) return errorReply(503, 'projects_unavailable', 'Projects aren’t set up on this server.');
	if (request.route === 'GET /forge/mcp') {
		// No server-sent events: MCP clients then send each message as a POST.
		return errorReply(405, 'method_not_allowed', 'POST MCP messages to this address.');
	}
	if (request.route === 'POST /forge/mcp') return answerMcp(request.body, request.headers[MCP_KEY_HEADER], deps);
	if (request.route === 'POST /forge/discord/interactions') {
		if (!deps.discord) return errorReply(404, 'not_found', 'The Discord command isn’t set up.');
		return answerDiscord(request.headers, request.raw_body, {...deps.discord, data: deps.data, admins: deps.admins});
	}
	const user = request.user;
	if (!user) return errorReply(401, 'unauthorized', 'Sign in to use Forge.');
	try {
		const discord = user.connections?.find((connection) => connection.provider === discordProvider);
		deps.data.projects.see({
			id: user.id,
			username: user.username,
			global_name: user.global_name,
			avatar: user.avatar,
			// Only when Fluxer sent the connections at all; otherwise keep what we knew.
			discord: user.connections === undefined ? undefined : discord ? {id: discord.subject, name: discord.name} : null,
		});
		return USER_ROUTES[request.route](request, deps, {userId: user.id, admin: deps.admins.has(user.id)});
	} catch (error) {
		return refusalReply(error);
	}
}
