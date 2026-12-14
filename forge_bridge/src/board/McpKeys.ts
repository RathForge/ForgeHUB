// SPDX-License-Identifier: AGPL-3.0-or-later

// Each staff member's key for the board's MCP endpoint. Only its SHA-256 is stored; the key itself is shown once.
// Clients send it in X-Forge-Key, not Authorization: Fluxer reads Authorization itself and counts an unknown bearer
// token as a refused sign-in.

import {createHash, randomBytes} from 'node:crypto';

export const MCP_KEY_HEADER = 'x-forge-key';
const PREFIX = 'fmcp_';

export function newMcpKey(): string {
	return PREFIX + randomBytes(32).toString('base64url');
}

export function hashMcpKey(key: string): string {
	return createHash('sha256').update(key).digest('hex');
}

export function looksLikeMcpKey(value: unknown): value is string {
	return typeof value === 'string' && value.startsWith(PREFIX) && /^fmcp_[A-Za-z0-9_-]{43}$/.test(value);
}
