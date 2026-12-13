// SPDX-License-Identifier: AGPL-3.0-or-later

import {loadConfig} from './Config';
import {UNCONFIGURED_PANEL} from './Panel';
import {createPanelClient} from './PanelHttp';
import {startBridge} from './Server';

const config = loadConfig();
const log = (message: string, details?: Record<string, unknown>) =>
	console.log(JSON.stringify({time: new Date().toISOString(), message, ...details}));

const panel = config.panel ? createPanelClient(config.panel) : UNCONFIGURED_PANEL;
const bridge = await startBridge(config, {panel, discordProvider: config.discordProvider, log});
log('forge-bridge listening', {
	subject: config.subject,
	nats: config.natsUrl,
	panel: config.panel
		? 'socketPath' in config.panel.address
			? config.panel.address.socketPath
			: config.panel.address.url
		: null,
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
	process.once(signal, () => {
		log('forge-bridge stopping', {signal});
		void bridge.stop().then(() => process.exit(0));
	});
}
