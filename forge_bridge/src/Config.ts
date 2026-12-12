// SPDX-License-Identifier: AGPL-3.0-or-later

export interface BridgeConfig {
	natsUrl: string;
	natsToken: string | undefined;
	/** Must match the subject of the forge extension in FLUXER_API_EXTENSIONS. */
	subject: string;
	discordProvider: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): BridgeConfig {
	return {
		natsUrl: env.FORGE_BRIDGE_NATS_URL || 'nats://127.0.0.1:4222',
		natsToken: env.FORGE_BRIDGE_NATS_TOKEN || undefined,
		subject: env.FORGE_BRIDGE_SUBJECT || 'forge.bridge',
		discordProvider: env.FORGE_DISCORD_PROVIDER || 'discord',
	};
}
