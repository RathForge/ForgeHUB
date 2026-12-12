// SPDX-License-Identifier: AGPL-3.0-or-later

import {connect, type NatsConnection} from '@nats-io/transport-node';
import type {BridgeConfig} from './Config';
import {errorReply, parseHttpRequest, type Reply} from './Protocol';
import {handleRequest, type RouterDeps} from './Router';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export async function answer(data: Uint8Array, deps: RouterDeps): Promise<Reply> {
	let parsed: unknown;
	try {
		parsed = JSON.parse(decoder.decode(data));
	} catch {
		return errorReply(400, 'bad_request', 'The request is not JSON.');
	}
	const request = parseHttpRequest(parsed);
	if (!request) return errorReply(400, 'bad_request', 'forge-bridge only answers route calls.');
	try {
		return await handleRequest(request, deps);
	} catch (error) {
		deps.log?.('route failed', {route: request.route, error: String(error)});
		return errorReply(500, 'internal', 'forge-bridge could not answer.');
	}
}

export interface RunningBridge {
	connection: NatsConnection;
	stop(): Promise<void>;
}

export async function startBridge(config: BridgeConfig, deps: RouterDeps): Promise<RunningBridge> {
	const connection = await connect({servers: config.natsUrl, token: config.natsToken, name: 'forge-bridge'});
	// A queue group lets several bridge processes share the work.
	const subscription = connection.subscribe(config.subject, {queue: 'forge-bridge'});
	const loop = (async () => {
		for await (const message of subscription) {
			const reply = await answer(message.data, deps);
			message.respond(encoder.encode(JSON.stringify(reply)));
		}
	})();
	return {
		connection,
		async stop() {
			await connection.drain();
			await loop;
		},
	};
}
