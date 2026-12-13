// SPDX-License-Identifier: AGPL-3.0-or-later

import {readFileSync} from 'node:fs';

export interface BridgeConfig {
	natsUrl: string;
	natsToken: string | undefined;
	/** Must match the subject of the forge extension in FLUXER_API_EXTENSIONS. */
	subject: string;
	discordProvider: string;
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

export function loadConfig(env: NodeJS.ProcessEnv = process.env, readFile: ReadFile = readText): BridgeConfig {
	return {
		natsUrl: env.FORGE_BRIDGE_NATS_URL || 'nats://127.0.0.1:4222',
		natsToken: setting(env, 'FORGE_BRIDGE_NATS_TOKEN', readFile),
		subject: env.FORGE_BRIDGE_SUBJECT || 'forge.bridge',
		discordProvider: env.FORGE_DISCORD_PROVIDER || 'discord',
	};
}
