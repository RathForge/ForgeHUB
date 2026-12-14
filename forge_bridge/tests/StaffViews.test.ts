// SPDX-License-Identifier: AGPL-3.0-or-later

import {createServer, type Server} from 'node:http';
import type {AddressInfo} from 'node:net';
import {afterEach, describe, expect, it} from 'vitest';
import {type PanelAnswer, type PanelClient, UNCONFIGURED_PANEL} from '../src/Panel';
import {createPanelClient} from '../src/PanelHttp';
import type {ForwardedUser, HttpRequest} from '../src/Protocol';
import {handleRequest} from '../src/Router';
import {panelRefusal} from '../src/views/StaffViews';

const DISCORD = {provider: 'discord', subject: '123456789012345678', name: 'kali'};

function request(
	route: string,
	options: {params?: Record<string, string>; query?: Record<string, string>; user?: Partial<ForwardedUser> | null} = {},
): HttpRequest {
	const user = options.user === undefined ? {connections: [DISCORD]} : options.user;
	return {
		v: 1,
		op: 'http',
		route,
		path: route.split(' ')[1]!,
		params: options.params ?? {},
		query: options.query ?? {},
		body: null,
		raw_body: null,
		headers: {},
		user: user && {id: '1400000000000000001', flags: '0', locale: 'en-US', capabilities: [], ...user},
		admin: null,
		ctx: {request_id: 'req-1', locale: 'en-US'},
	};
}

function recordingPanel(answer: PanelAnswer | Error): {panel: PanelClient; calls: Array<[string, string]>} {
	const calls: Array<[string, string]> = [];
	return {
		calls,
		panel: {
			configured: true,
			async getStaffAccess() {
				return null;
			},
			async read(discordId, path) {
				calls.push([discordId, path]);
				if (answer instanceof Error) throw answer;
				return answer;
			},
		},
	};
}

const deps = (panel: PanelClient) => ({panel, discordProvider: 'discord'});

describe('staff views', () => {
	it('asks the panel as the linked Discord account and passes its answer through', async () => {
		const {panel, calls} = recordingPanel({status: 200, body: [{id: 'br', name: 'Brazil'}]});
		const reply = await handleRequest(request('GET /forge/servers'), deps(panel));
		expect(reply).toEqual({status: 200, body: [{id: 'br', name: 'Brazil'}]});
		expect(calls).toEqual([[DISCORD.subject, '/api/hub/servers']]);
	});

	it('passes on only the query keys a view takes', async () => {
		const {panel, calls} = recordingPanel({status: 200, body: {rows: [], page: 1, more: false}});
		await handleRequest(
			request('GET /forge/inbox', {query: {status: 'active', server: 'br', q: 'broom stuck', evil: 'x', page: ''}}),
			deps(panel),
		);
		expect(calls[0]![1]).toBe('/api/hub/tickets?status=active&server=br&q=broom+stuck');
	});

	it('encodes path params', async () => {
		const {panel, calls} = recordingPanel({status: 200, body: {}});
		await handleRequest(
			request('GET /forge/players/:server/:accountId', {params: {server: 'br', accountId: '../me'}}),
			deps(panel),
		);
		await handleRequest(request('GET /forge/inbox/:id', {params: {id: '12'}}), deps(panel));
		expect(calls.map((call) => call[1])).toEqual(['/api/hub/players/br/..%2Fme', '/api/hub/tickets/12']);
	});

	it('needs a signed-in user with Discord linked, and a configured panel', async () => {
		const {panel, calls} = recordingPanel({status: 200, body: {}});
		expect((await handleRequest(request('GET /forge/inbox', {user: null}), deps(panel))).status).toBe(401);
		expect(await handleRequest(request('GET /forge/inbox', {user: {connections: []}}), deps(panel))).toMatchObject({
			status: 403,
			body: {code: 'needs_discord'},
		});
		expect(await handleRequest(request('GET /forge/inbox'), deps(UNCONFIGURED_PANEL))).toMatchObject({
			status: 503,
			body: {code: 'panel_unavailable'},
		});
		expect(calls).toEqual([]);
	});

	it('answers 503 when the panel cannot be reached', async () => {
		const {panel} = recordingPanel(new Error('ECONNREFUSED'));
		expect(await handleRequest(request('GET /forge/servers'), deps(panel))).toMatchObject({
			status: 503,
			body: {code: 'panel_unavailable'},
		});
	});

	it('turns panel refusals into Forge codes', () => {
		const code = (status: number, key: string | null) => {
			const reply = panelRefusal(status, key ? {key} : null);
			return [reply.status, (reply.body as {code: string}).code];
		};
		expect(code(403, 'hub.not_staff')).toEqual([403, 'no_role']);
		expect(code(403, 'authz.not_granted')).toEqual([403, 'not_allowed']);
		expect(code(403, 'authz.out_of_scope')).toEqual([403, 'not_allowed']);
		expect(code(404, 'ticket.not_found')).toEqual([404, 'not_found']);
		expect(code(400, 'request.invalid')).toEqual([400, 'invalid']);
		expect(code(429, 'request.rate_limited')).toEqual([429, 'rate_limited']);
		expect(code(503, 'feature.disabled')).toEqual([503, 'feature_off']);
		expect(code(503, 'agent.offline')).toEqual([503, 'server_unreachable']);
		expect(code(504, 'agent.timeout')).toEqual([504, 'server_unreachable']);
		expect(code(500, null)).toEqual([502, 'panel_error']);
	});
});

describe('PanelHttp read', () => {
	let server: Server | null = null;
	afterEach(() => {
		server?.close();
		server = null;
	});

	it('sends the hub token, the acting Discord id, and the query, over a loopback URL', async () => {
		const seen: Array<{url: string | undefined; auth: string | undefined; acting: string | undefined}> = [];
		server = createServer((req, res) => {
			seen.push({
				url: req.url,
				auth: req.headers.authorization,
				acting: req.headers['x-forge-acting-discord'] as string | undefined,
			});
			res.writeHead(404, {'content-type': 'application/json'}).end('{"key":"ticket.not_found"}');
		});
		await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
		const {port} = server.address() as AddressInfo;
		const client = createPanelClient({address: {url: `http://127.0.0.1:${port}`}, token: 'fsv_test'});
		const answer = await client.read(DISCORD.subject, '/api/hub/tickets?status=open');
		expect(answer).toEqual({status: 404, body: {key: 'ticket.not_found'}});
		expect(seen).toEqual([{url: '/api/hub/tickets?status=open', auth: 'Bearer fsv_test', acting: DISCORD.subject}]);
		await expect(client.read(DISCORD.subject, '/api/servers')).rejects.toThrow('/api/hub/');
	});
});
