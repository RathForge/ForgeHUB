// SPDX-License-Identifier: AGPL-3.0-or-later

import {request} from 'node:http';
import type {PanelAnswer, PanelClient, StaffAccess, StaffPermission} from './Panel';

/** Where the panel answers: a Unix socket that forwards to it (in a container), or its loopback URL (on the host). */
export type PanelAddress = {socketPath: string} | {url: string};

export interface PanelClientOptions {
	address: PanelAddress;
	/** The panel's `hub` service token (`fsv_…`). */
	token: string;
	timeoutMs?: number;
}

export class PanelError extends Error {
	constructor(
		message: string,
		readonly status: number | null,
	) {
		super(message);
		this.name = 'PanelError';
	}
}

const ME_PATH = '/api/hub/me';
const MAX_BODY_BYTES = 256 * 1024;
/**
 * A read view's answer (a ticket with its messages, a search over every server) may be larger than /me's, but it must
 * still fit in one NATS message back to Fluxer (1 MiB by default) with the reply around it.
 */
export const MAX_VIEW_BYTES = 900 * 1024;
/** The panel gives a player search up to 12 s per server, in parallel. */
export const VIEW_TIMEOUT_MS = 15_000;

interface GetOptions {
	maxBytes: number;
	timeoutMs: number;
}

function get(
	options: PanelClientOptions,
	path: string,
	headers: Record<string, string>,
	limits: GetOptions = {maxBytes: MAX_BODY_BYTES, timeoutMs: options.timeoutMs ?? 5000},
): Promise<PanelAnswer> {
	const target =
		'socketPath' in options.address
			? {socketPath: options.address.socketPath, path}
			: (() => {
					const url = new URL(path, options.address.url);
					return {host: url.hostname, port: url.port || 80, path: `${url.pathname}${url.search}`};
				})();
	return new Promise((resolve, reject) => {
		const req = request(
			{...target, method: 'GET', headers: {accept: 'application/json', ...headers}, timeout: limits.timeoutMs},
			(res) => {
				const chunks: Array<Buffer> = [];
				let size = 0;
				res.on('data', (chunk: Buffer) => {
					size += chunk.length;
					if (size > limits.maxBytes) {
						req.destroy(new PanelError('panel answer too large', res.statusCode ?? null));
						return;
					}
					chunks.push(chunk);
				});
				res.on('end', () => {
					const text = Buffer.concat(chunks).toString('utf8');
					let body: unknown = null;
					try {
						body = text ? JSON.parse(text) : null;
					} catch {
						body = null;
					}
					resolve({status: res.statusCode ?? 0, body});
				});
				res.on('error', reject);
			},
		);
		req.on('timeout', () => req.destroy(new PanelError('panel request timed out', null)));
		req.on('error', reject);
		req.end();
	});
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const isServers = (value: unknown): value is Array<string> | '*' =>
	value === '*' || (Array.isArray(value) && value.every((server) => typeof server === 'string'));

function parsePermission(value: unknown): StaffPermission | null {
	if (!isObject(value) || typeof value.permission !== 'string' || !isServers(value.servers)) return null;
	return {permission: value.permission, servers: value.servers};
}

/** The panel's HubMeResponse as StaffAccess; anything else is a PanelError. */
export function parseHubMe(body: unknown): StaffAccess {
	if (!isObject(body) || !isObject(body.user)) throw new PanelError('panel answer has no user', 200);
	const {user} = body;
	if (typeof user.id !== 'string' || typeof user.display !== 'string')
		throw new PanelError('panel user is malformed', 200);
	if (typeof body.rank !== 'number' || typeof body.locale !== 'string' || !isServers(body.servers)) {
		throw new PanelError('panel access is malformed', 200);
	}
	if (!Array.isArray(body.permissions)) throw new PanelError('panel permissions are malformed', 200);
	const permissions = body.permissions.map(parsePermission);
	if (permissions.some((permission) => permission === null))
		throw new PanelError('panel permissions are malformed', 200);
	return {
		user_id: user.id,
		display: user.display,
		locale: body.locale,
		rank: body.rank,
		servers: body.servers,
		permissions: permissions as Array<StaffPermission>,
	};
}

export function createPanelClient(options: PanelClientOptions): PanelClient {
	return {
		configured: true,
		async getStaffAccess(discordId) {
			const res = await get(options, ME_PATH, {
				authorization: `Bearer ${options.token}`,
				'x-forge-acting-discord': discordId,
			});
			if (res.status === 200) return parseHubMe(res.body);
			const key = isObject(res.body) && typeof res.body.key === 'string' ? res.body.key : null;
			if (res.status === 403 && key === 'hub.not_staff') return null;
			throw new PanelError(`panel answered ${res.status}${key ? ` ${key}` : ''}`, res.status);
		},
		async read(discordId, pathAndQuery) {
			if (!pathAndQuery.startsWith('/api/hub/')) throw new PanelError('forge-bridge reads only /api/hub/', null);
			return get(
				options,
				pathAndQuery,
				{authorization: `Bearer ${options.token}`, 'x-forge-acting-discord': discordId},
				{maxBytes: MAX_VIEW_BYTES, timeoutMs: VIEW_TIMEOUT_MS},
			);
		},
	};
}
