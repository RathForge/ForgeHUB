// SPDX-License-Identifier: AGPL-3.0-or-later

import {loadConfig} from './Config';
import {UNCONFIGURED_PANEL} from './Panel';
import {startBridge} from './Server';

const config = loadConfig();
const log = (message: string, details?: Record<string, unknown>) =>
	console.log(JSON.stringify({time: new Date().toISOString(), message, ...details}));

const bridge = await startBridge(config, {panel: UNCONFIGURED_PANEL, discordProvider: config.discordProvider, log});
log('forge-bridge listening', {subject: config.subject, nats: config.natsUrl});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
	process.once(signal, () => {
		log('forge-bridge stopping', {signal});
		void bridge.stop().then(() => process.exit(0));
	});
}
