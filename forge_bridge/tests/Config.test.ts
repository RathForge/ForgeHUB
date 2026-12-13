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
});
