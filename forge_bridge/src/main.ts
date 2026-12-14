// SPDX-License-Identifier: AGPL-3.0-or-later

import {BoardStore} from './board/BoardStore';
import {discordPublicKey, registerDiscordCommand} from './board/Discord';
import {importChronixBoard} from './board/ImportChronix';
import {checkWebhookUrl, NoticeSender} from './board/Notices';
import {StaffGate} from './board/StaffGate';
import {loadConfig} from './Config';
import {UNCONFIGURED_PANEL} from './Panel';
import {createPanelClient} from './PanelHttp';
import {startBridge} from './Server';

const config = loadConfig();
const log = (message: string, details?: Record<string, unknown>) =>
	console.log(JSON.stringify({time: new Date().toISOString(), message, ...details}));

const [command, argument] = process.argv.slice(2);

if (command === 'board-import') {
	// node main.mjs board-import /path/to/fluxer.sqlite: copies the Chronix team board's areas and cards, once.
	if (!config.board) throw new Error('Set FORGE_BOARD_DB first');
	if (!argument) throw new Error('Usage: board-import <fluxer.sqlite>');
	const store = new BoardStore(config.board.database, {notices: false});
	const report = importChronixBoard(argument, store);
	store.close();
	log('board import done', {...report});
	process.exit(0);
}

if (command === 'discord-register') {
	// FORGE_DISCORD_BOT_TOKEN=… node main.mjs discord-register: adds /card (/cartao) to the team's server. The token
	// is used for this one call and isn't kept.
	const token = process.env.FORGE_DISCORD_BOT_TOKEN;
	if (!config.board?.discord) throw new Error('Set FORGE_DISCORD_APPLICATION_ID, FORGE_DISCORD_GUILD_ID and FORGE_DISCORD_PUBLIC_KEY');
	if (!token) throw new Error('Set FORGE_DISCORD_BOT_TOKEN for this command only');
	await registerDiscordCommand(config.board.discord, token);
	log('discord command registered', {guild: config.board.discord.guildId});
	process.exit(0);
}

if (command !== undefined) throw new Error(`Unknown command ${command}: use board-import or discord-register`);

const panel = config.panel ? createPanelClient(config.panel) : UNCONFIGURED_PANEL;
let board = null;
let notices: NoticeSender | null = null;
if (config.board) {
	const webhookUrl = config.board.webhookUrl ? checkWebhookUrl(config.board.webhookUrl) : null;
	const store = new BoardStore(config.board.database, {notices: webhookUrl !== null});
	board = {
		store,
		gate: new StaffGate(panel),
		mcpEndpoint: `${config.board.publicOrigin}/api/v1/forge/mcp`,
		discord: config.board.discord
			? {config: config.board.discord, key: discordPublicKey(config.board.discord.publicKey)}
			: null,
	};
	if (webhookUrl) {
		notices = new NoticeSender({store, webhookUrl, boardUrl: `${config.board.publicOrigin}/channels/@forge/board`, log});
	}
}
const timer = notices
	? setInterval(() => {
			void notices.tick();
		}, 2500)
	: null;

const bridge = await startBridge(config, {panel, discordProvider: config.discordProvider, board, log});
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
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
	process.once(signal, () => {
		log('forge-bridge stopping', {signal});
		if (timer) clearInterval(timer);
		void bridge.stop().then(() => {
			board?.store.close();
			process.exit(0);
		});
	});
}
