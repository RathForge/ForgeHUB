// SPDX-License-Identifier: AGPL-3.0-or-later

import type {PanelClient, StaffAccess} from './Panel';
import {errorReply, type HttpRequest, type Reply} from './Protocol';
import {answerProjects, type ProjectDeps} from './projects/ProjectRoutes';
import {answerView} from './views/StaffViews';

export interface RouterDeps {
	panel: PanelClient;
	/** The id of the Fluxer connection provider set up for Discord. */
	discordProvider: string;
	/** Projects and their boards, or null when FORGE_BOARD_DB isn't set. */
	projects?: ProjectDeps | null;
	log?: (message: string, details?: Record<string, unknown>) => void;
}

export type PanelStatus = 'needs_discord' | 'not_configured' | 'no_role' | 'unavailable' | 'ok';

export interface ForgeMe {
	user_id: string;
	discord: {linked: false} | {linked: true; id: string; name: string};
	panel: {status: PanelStatus; access: StaffAccess | null};
}

async function forgeMe(request: HttpRequest, deps: RouterDeps): Promise<Reply> {
	const user = request.user;
	if (!user) return errorReply(401, 'unauthorized', 'Sign in to use Forge.');
	const discord = user.connections?.find((connection) => connection.provider === deps.discordProvider);
	const me: ForgeMe = {user_id: user.id, discord: {linked: false}, panel: {status: 'needs_discord', access: null}};
	if (!discord) return {status: 200, body: me};
	me.discord = {linked: true, id: discord.subject, name: discord.name};
	if (!deps.panel.configured) {
		me.panel.status = 'not_configured';
		return {status: 200, body: me};
	}
	try {
		const access = await deps.panel.getStaffAccess(discord.subject);
		me.panel = access ? {status: 'ok', access} : {status: 'no_role', access: null};
	} catch (error) {
		deps.log?.('panel request failed', {error: String(error), request_id: request.ctx.request_id});
		me.panel.status = 'unavailable';
	}
	return {status: 200, body: me};
}

const ROUTES: Record<string, (request: HttpRequest, deps: RouterDeps) => Promise<Reply>> = {
	'GET /forge/me': forgeMe,
};

export async function handleRequest(request: HttpRequest, deps: RouterDeps): Promise<Reply> {
	const handler = ROUTES[request.route];
	if (!handler) {
		const view = await answerView(request, deps);
		if (view) return view;
		const projects = await answerProjects(request, deps.projects ?? null, deps.discordProvider);
		if (projects) return projects;
		return errorReply(404, 'not_found', `forge-bridge has no route ${request.route}.`);
	}
	return handler(request, deps);
}
