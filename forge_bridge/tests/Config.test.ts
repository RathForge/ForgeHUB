// SPDX-License-Identifier: AGPL-3.0-or-later

import {describe, expect, it} from 'vitest';
import {loadConfig} from '../src/Config';

describe('loadConfig', () => {
	it('uses the defaults', () => {
		expect(loadConfig({})).toEqual({
			natsUrl: 'nats://127.0.0.1:4222',
			natsToken: undefined,
			subject: 'forge.bridge',
			discordProvider: 'discord',
			panel: null,
			board: null,
		});
	});

	it('reads the token from a file, without its trailing newline', () => {
		const config = loadConfig({FORGE_BRIDGE_NATS_TOKEN_FILE: '/run/secrets/nats-token'}, (path) => {
			expect(path).toBe('/run/secrets/nats-token');
			return 'abc123\n';
		});
		expect(config.natsToken).toBe('abc123');
	});

	it('refuses the token and its file together', () => {
		expect(() => loadConfig({FORGE_BRIDGE_NATS_TOKEN: 'a', FORGE_BRIDGE_NATS_TOKEN_FILE: '/x'}, () => 'b')).toThrow(
			/set only one/,
		);
	});

	it('sets up the panel from a socket and a token file', () => {
		const config = loadConfig(
			{FORGE_PANEL_SOCKET: '/run/forgehub-panel/panel.sock', FORGE_PANEL_TOKEN_FILE: '/run/forgehub/panel-token'},
			() => 'fsv_token\n',
		);
		expect(config.panel).toEqual({address: {socketPath: '/run/forgehub-panel/panel.sock'}, token: 'fsv_token'});
	});

	it('takes a loopback panel URL only', () => {
		expect(loadConfig({FORGE_PANEL_URL: 'http://127.0.0.1:27100/', FORGE_PANEL_TOKEN: 't'}).panel).toEqual({
			address: {url: 'http://127.0.0.1:27100'},
			token: 't',
		});
		expect(() => loadConfig({FORGE_PANEL_URL: 'https://panel.rathforge.com', FORGE_PANEL_TOKEN: 't'})).toThrow(
			/loopback/,
		);
		expect(() => loadConfig({FORGE_PANEL_URL: 'http://127.0.0.1:27100', FORGE_PANEL_SOCKET: '/x'})).toThrow(/only one/);
	});

	it('leaves the panel off without a token', () => {
		expect(loadConfig({FORGE_PANEL_SOCKET: '/run/forgehub-panel/panel.sock'}).panel).toBeNull();
	});
});
