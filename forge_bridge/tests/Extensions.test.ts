// SPDX-License-Identifier: AGPL-3.0-or-later

import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {loadConfig} from '../src/Config';
import {UNCONFIGURED_PANEL} from '../src/Panel';
import {handleRequest} from '../src/Router';

interface ExtensionRoute {
	method: string;
	path: string;
}

const extensions = JSON.parse(
	readFileSync(new URL('../../deploy/forgehub/extensions.json', import.meta.url), 'utf8'),
) as Array<{name: string; subject: string; routes: Array<ExtensionRoute>}>;
const forge = extensions.find((extension) => extension.name === 'forge');

describe('deploy/forgehub/extensions.json', () => {
	it('sends the forge extension to the subject the bridge listens on by default', () => {
		expect(forge?.subject).toBe(loadConfig({}).subject);
	});

	it.each(forge?.routes ?? [])('has a handler for $method $path', async (route) => {
		const reply = await handleRequest(
			{
				v: 1,
				op: 'http',
				route: `${route.method} ${route.path}`,
				path: route.path,
				params: {},
				query: {},
				body: null,
				raw_body: null,
				headers: {},
				user: {
					id: '1',
					flags: '0',
					locale: 'en-US',
					token_type: 'session',
					capabilities: [],
				},
				admin: null,
				ctx: {request_id: 'req-1', locale: 'en-US'},
			},
			{panel: UNCONFIGURED_PANEL, discordProvider: 'discord'},
		);
		expect(reply.status).not.toBe(404);
	});
});
