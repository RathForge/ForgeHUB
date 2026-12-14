// SPDX-License-Identifier: AGPL-3.0-or-later

// Runs the bridge against a real NATS server. Set FORGE_BRIDGE_TEST_NATS_URL (for example nats://127.0.0.1:4222)
// to run it; without it the test is skipped.

import {connect, type NatsConnection} from '@nats-io/transport-node';
import {afterAll, beforeAll, describe, expect, it} from 'vitest';
import {UNCONFIGURED_PANEL} from '../src/Panel';
import {type RunningBridge, startBridge} from '../src/Server';

const natsUrl = process.env.FORGE_BRIDGE_TEST_NATS_URL;
const subject = `forge.bridge.test.${process.pid}`;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

describe.skipIf(!natsUrl)('forge-bridge over NATS', () => {
	let bridge: RunningBridge;
	let client: NatsConnection;

	beforeAll(async () => {
		bridge = await startBridge(
			{natsUrl: natsUrl!, natsToken: undefined, subject, discordProvider: 'discord', panel: null, board: null},
			{panel: UNCONFIGURED_PANEL, discordProvider: 'discord'},
		);
		client = await connect({servers: natsUrl!});
	});

	afterAll(async () => {
		await client?.close();
		await bridge?.stop();
	});

	async function call(payload: unknown): Promise<{status: number; body?: unknown}> {
		const reply = await client.request(subject, encoder.encode(JSON.stringify(payload)), {timeout: 5000});
		return JSON.parse(decoder.decode(reply.data));
	}

	it('answers GET /forge/me the way Fluxer forwards it', async () => {
		// The payload shape fluxer_api/src/api/extension/ExtensionRoutes.ts sends.
		const reply = await call({
			v: 1,
			op: 'http',
			route: 'GET /forge/me',
			path: '/forge/me',
			params: {},
			query: {},
			body: null,
			raw_body: null,
			headers: {},
			user: {
				id: '1400000000000000001',
				flags: '0',
				locale: 'en-US',
				token_type: 'session',
				purchase_blocked: null,
				capabilities: [],
				connections: [{provider: 'discord', subject: '123456789012345678', name: 'kali'}],
			},
			admin: null,
			ctx: {ip: '127.0.0.1', country: null, region: null, request_id: 'req-1', ua: null, locale: 'en-US'},
		});
		expect(reply).toEqual({
			status: 200,
			body: {
				user_id: '1400000000000000001',
				discord: {linked: true, id: '123456789012345678', name: 'kali'},
				panel: {status: 'not_configured', access: null},
			},
		});
	});

	it('answers 400 to something that is not a route call', async () => {
		expect((await call({v: 1, op: 'user.export'})).status).toBe(400);
	});
});
