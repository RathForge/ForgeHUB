// SPDX-License-Identifier: AGPL-3.0-or-later

import {readFileSync} from 'node:fs';
import type {PanelAddress} from './PanelHttp';

export interface BridgeConfig {
	natsUrl: string;
	natsToken: string | undefined;
	/** Must match the subject of the forge extension in FLUXER_API_EXTENSIONS. */
	subject: string;
	discordProvider: string;
	/** The staff panel, or null when no address or no token is set (the panel is then "not configured"). */
	panel: {address: PanelAddress; token: string} | null;
}

type ReadFile = (path: string) => string;

const readText: ReadFile = (path) => readFileSync(path, 'utf8');

/** A setting from NAME, or from the file NAME_FILE names (one trailing newline dropped); never both. */
function setting(env: NodeJS.ProcessEnv, name: string, readFile: ReadFile): string | undefined {
	const value = env[name] || undefined;
	const file = env[`${name}_FILE`] || undefined;
	if (value !== undefined && file !== undefined) {
		throw new Error(`${name} and ${name}_FILE are both set, set only one`);
	}
	if (file === undefined) return value;
	return readFile(file).replace(/\r?\n$/, '') || undefined;
}

function panelAddress(env: NodeJS.ProcessEnv): PanelAddress | null {
	const socketPath = env.FORGE_PANEL_SOCKET || undefined;
	const url = env.FORGE_PANEL_URL || undefined;
	if (socketPath !== undefined && url !== undefined) {
		throw new Error('FORGE_PANEL_SOCKET and FORGE_PANEL_URL are both set, set only one');
	}
	if (socketPath !== undefined) return {socketPath};
	if (url === undefined) return null;
	const parsed = new URL(url);
	// The panel answers service callers on loopback only, over plain HTTP.
	if (parsed.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname)) {
		throw new Error(`FORGE_PANEL_URL must be a loopback http:// URL, not ${url}`);
	}
	return {url: parsed.origin};
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env, readFile: ReadFile = readText): BridgeConfig {
	const address = panelAddress(env);
	const token = setting(env, 'FORGE_PANEL_TOKEN', readFile);
	return {
		natsUrl: env.FORGE_BRIDGE_NATS_URL || 'nats://127.0.0.1:4222',
		natsToken: setting(env, 'FORGE_BRIDGE_NATS_TOKEN', readFile),
		subject: env.FORGE_BRIDGE_SUBJECT || 'forge.bridge',
		discordProvider: env.FORGE_DISCORD_PROVIDER || 'discord',
		panel: address !== null && token !== undefined ? {address, token} : null,
	};
}
