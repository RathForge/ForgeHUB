// SPDX-License-Identifier: AGPL-3.0-or-later

import {mkdtempSync, rmSync} from 'node:fs';
import {createServer, type IncomingMessage, type Server} from 'node:http';
import type {AddressInfo} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, describe, expect, it} from 'vitest';
import {createPanelClient, PanelError, parseHubMe} from '../src/PanelHttp';

const HUB_ME = {
	user: {id: '42', display: 'Minerva'},
	locale: 'pt-BR',
	rank: 3,
	servers: ['br'],
	permissions: [
		{permission: 'tickets.read', servers: ['br']},
		{permission: 'audit.view', servers: '*'},
	],
};

type Handler = (req: IncomingMessage) => {status: number; body: unknown};

const servers: Array<Server> = [];
const dirs: Array<string> = [];

afterEach(async () => {
	await Promise.all(servers.splice(0).map((server) => new Promise((resolve) => server.close(resolve))));
	for (const dir of dirs.splice(0)) rmSync(dir, {recursive: true, force: true});
});

function serve(handler: Handler, listen: (server: Server) => void): Promise<Server> {
	const server = createServer((req, res) => {
		const {status, body} = handler(req);
		res.writeHead(status, {'content-type': 'application/json'}).end(JSON.stringify(body));
	});
	servers.push(server);
	return new Promise((resolve) => {
		server.once('listening', () => resolve(server));
		listen(server);
	});
}

async function overSocket(handler: Handler) {
	const dir = mkdtempSync(join(tmpdir(), 'forge-panel-'));
	dirs.push(dir);
	const socketPath = join(dir, 'panel.sock');
	await serve(handler, (server) => server.listen(socketPath));
	return createPanelClient({address: {socketPath}, token: 'fsv_test'});
}

describe('createPanelClient', () => {
	it('asks /api/hub/me as the acting staff member, over a Unix socket', async () => {
		const seen: Array<Record<string, unknown>> = [];
		const panel = await overSocket((req) => {
			seen.push({
				method: req.method,
				url: req.url,
				auth: req.headers.authorization,
				acting: req.headers['x-forge-acting-discord'],
			});
			return {status: 200, body: HUB_ME};
		});
		expect(await panel.getStaffAccess('123456789012345678')).toEqual({
			user_id: '42',
			display: 'Minerva',
			locale: 'pt-BR',
			rank: 3,
			servers: ['br'],
			permissions: HUB_ME.permissions,
		});
		expect(seen).toEqual([{method: 'GET', url: '/api/hub/me', auth: 'Bearer fsv_test', acting: '123456789012345678'}]);
	});

	it('works over loopback TCP too', async () => {
		const server = await serve(
			() => ({status: 200, body: HUB_ME}),
			(s) => s.listen(0, '127.0.0.1'),
		);
		const {port} = server.address() as AddressInfo;
		const panel = createPanelClient({address: {url: `http://127.0.0.1:${port}`}, token: 'fsv_test'});
		expect((await panel.getStaffAccess('1'))?.display).toBe('Minerva');
	});

	it('reads hub.not_staff as no access', async () => {
		const panel = await overSocket(() => ({status: 403, body: {key: 'hub.not_staff'}}));
		expect(await panel.getStaffAccess('1')).toBeNull();
	});

	it('fails on any other answer', async () => {
		const panel = await overSocket(() => ({status: 401, body: {key: 'service.unauthorized'}}));
		await expect(panel.getStaffAccess('1')).rejects.toThrow('panel answered 401 service.unauthorized');
		const down = createPanelClient({address: {socketPath: '/nonexistent/panel.sock'}, token: 't'});
		await expect(down.getStaffAccess('1')).rejects.toThrow();
	});
});

describe('parseHubMe', () => {
	it('refuses a malformed answer', () => {
		expect(() => parseHubMe(null)).toThrow(PanelError);
		expect(() => parseHubMe({...HUB_ME, servers: 'br'})).toThrow(PanelError);
		expect(() => parseHubMe({...HUB_ME, permissions: [{permission: 1, servers: '*'}]})).toThrow(PanelError);
	});
});
