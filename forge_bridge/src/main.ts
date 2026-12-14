// SPDX-License-Identifier: AGPL-3.0-or-later

import {loadConfig} from './Config';
import {UNCONFIGURED_PANEL} from './Panel';
import {createPanelClient} from './PanelHttp';
import {discordPublicKey, registerDiscordCommand} from './projects/Discord';
import {ForgeData} from './projects/ForgeData';
import {checkWebhookUrl, NoticeSender} from './projects/Notices';
import type {ProjectDeps} from './projects/ProjectRoutes';
import {startBridge} from './Server';

const config = loadConfig();
const log = (message: string, details?: Record<string, unknown>) =>
	console.log(JSON.stringify({time: new Date().toISOString(), message, ...details}));

const [command] = process.argv.slice(2);

if (command === 'discord-register') {
	// FORGE_DISCORD_BOT_TOKEN=… node main.mjs discord-register: adds /card (/cartao) to the team's server. The token
	// is used for this one call and isn't kept.
	const token = process.env.FORGE_DISCORD_BOT_TOKEN;
	if (!config.board?.discord)
		throw new Error('Set FORGE_DISCORD_APPLICATION_ID, FORGE_DISCORD_GUILD_ID and FORGE_DISCORD_PUBLIC_KEY');
	if (!token) throw new Error('Set FORGE_DISCORD_BOT_TOKEN for this command only');
	await registerDiscordCommand(config.board.discord, token);
	log('discord command registered', {guild: config.board.discord.guildId});
	process.exit(0);
}

if (command !== undefined) throw new Error(`Unknown command ${command}: use discord-register`);

const panel = config.panel ? createPanelClient(config.panel) : UNCONFIGURED_PANEL;
let projects: ProjectDeps | null = null;
let notices: NoticeSender | null = null;
if (config.board) {
	const webhookUrl = config.board.webhookUrl ? checkWebhookUrl(config.board.webhookUrl) : null;
	const data = new ForgeData(config.board.database, {notices: webhookUrl !== null});
	projects = {
		data,
		admins: new Set(config.board.admins),
		mcpEndpoint: `${config.board.publicOrigin}/api/v1/forge/mcp`,
		discord: config.board.discord
			? {config: config.board.discord, key: discordPublicKey(config.board.discord.publicKey)}
			: null,
	};
	if (webhookUrl) notices = new NoticeSender({cards: data.cards, webhookUrl, origin: config.board.publicOrigin, log});
}
const timer = notices
	? setInterval(() => {
			void notices.tick();
		}, 2500)
	: null;

const bridge = await startBridge(config, {panel, discordProvider: config.discordProvider, projects, log});
log('forge-bridge listening', {
	subject: config.subject,
	nats: config.natsUrl,
	panel: config.panel
		? 'socketPath' in config.panel.address
			? config.panel.address.socketPath
			: config.panel.address.url
		: null,
	board: config.board ? config.board.database : null,
	board_notices: notices !== null,
	board_discord: config.board?.discord ? config.board.discord.guildId : null,
	forge_admins: config.board?.admins.length ?? 0,
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
	process.once(signal, () => {
		log('forge-bridge stopping', {signal});
		if (timer) clearInterval(timer);
		void bridge.stop().then(() => {
			projects?.data.close();
			process.exit(0);
		});
	});
}
