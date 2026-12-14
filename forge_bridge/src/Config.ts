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
	/** Projects and their boards, or null when FORGE_BOARD_DB isn't set. */
	board: BoardConfig | null;
}

export interface BoardConfig {
	/** The SQLite file of projects and boards. */
	database: string;
	/** Forge admins (FORGE_ADMIN_USERS, Forge HUB user ids): create projects and act in every project. */
	admins: Array<string>;
	/** Forge HUB's public origin, such as https://forgehub.rathforge.com: the board's link and the MCP address. */
	publicOrigin: string;
	/** A staff channel's webhook for "card added" and "card moved", or null for none. */
	webhookUrl: string | null;
	/** Discord's /card command, or null when it isn't set up. */
	discord: {applicationId: string; guildId: string; publicKey: string} | null;
}

const SNOWFLAKE = /^\d{17,20}$/;

function boardConfig(env: NodeJS.ProcessEnv, readFile: ReadFile): BoardConfig | null {
	const database = env.FORGE_BOARD_DB || undefined;
	if (database === undefined) return null;
	const origin = env.FORGE_PUBLIC_ORIGIN || undefined;
	if (origin === undefined)
		throw new Error('FORGE_BOARD_DB needs FORGE_PUBLIC_ORIGIN, such as https://forgehub.example.com');
	const parsed = new URL(origin);
	if (parsed.protocol !== 'https:' && parsed.hostname !== 'localhost') {
		throw new Error(`FORGE_PUBLIC_ORIGIN must be an https:// origin, not ${origin}`);
	}
	const applicationId = env.FORGE_DISCORD_APPLICATION_ID || undefined;
	const guildId = env.FORGE_DISCORD_GUILD_ID || undefined;
	const publicKey = env.FORGE_DISCORD_PUBLIC_KEY || undefined;
	const discordSet = [applicationId, guildId, publicKey].filter((value) => value !== undefined).length;
	if (discordSet !== 0 && discordSet !== 3) {
		throw new Error(
			'Set all of FORGE_DISCORD_APPLICATION_ID, FORGE_DISCORD_GUILD_ID and FORGE_DISCORD_PUBLIC_KEY, or none of them',
		);
	}
	if (applicationId !== undefined && (!SNOWFLAKE.test(applicationId) || !SNOWFLAKE.test(guildId ?? ''))) {
		throw new Error('FORGE_DISCORD_APPLICATION_ID and FORGE_DISCORD_GUILD_ID must be Discord ids (digits)');
	}
	if (publicKey !== undefined && !/^[a-f\d]{64}$/i.test(publicKey)) {
		throw new Error('FORGE_DISCORD_PUBLIC_KEY must be the application’s 64-character public key');
	}
	const admins = (env.FORGE_ADMIN_USERS ?? '')
		.split(',')
		.map((id) => id.trim())
		.filter(Boolean);
	const badAdmin = admins.find((id) => !SNOWFLAKE.test(id));
	if (badAdmin !== undefined) throw new Error(`FORGE_ADMIN_USERS takes Forge HUB user ids (digits), not ${badAdmin}`);
	return {
		database,
		admins,
		publicOrigin: parsed.origin,
		webhookUrl: setting(env, 'FORGE_BOARD_WEBHOOK_URL', readFile) ?? null,
		discord:
			applicationId !== undefined && guildId !== undefined && publicKey !== undefined
				? {applicationId, guildId, publicKey}
				: null,
	};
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
		board: boardConfig(env, readFile),
	};
}
