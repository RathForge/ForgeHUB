// SPDX-License-Identifier: AGPL-3.0-or-later

import {describe, expect, it} from 'vitest';
import {type PanelClient, UNCONFIGURED_PANEL} from '../src/Panel';
import type {ForwardedUser, HttpRequest} from '../src/Protocol';
import {handleRequest} from '../src/Router';

const DISCORD = {provider: 'discord', subject: '123456789012345678', name: 'kali'};

function request(route: string, user: Partial<ForwardedUser> | null): HttpRequest {
	return {
		v: 1,
		op: 'http',
		route,
		path: route.split(' ')[1]!,
		params: {},
		query: {},
		body: null,
		raw_body: null,
		headers: {},
		user: user && {id: '1400000000000000001', flags: '0', locale: 'en-US', capabilities: [], ...user},
		admin: null,
		ctx: {request_id: 'req-1', locale: 'en-US'},
	};
}

function panel(getStaffAccess: PanelClient['getStaffAccess']): PanelClient {
	return {configured: true, getStaffAccess, read: async () => ({status: 500, body: null})};
}

describe('GET /forge/me', () => {
	it('asks for Discord when the user has not linked it', async () => {
		const reply = await handleRequest(request('GET /forge/me', {connections: []}), {
			panel: UNCONFIGURED_PANEL,
			discordProvider: 'discord',
		});
		expect(reply).toEqual({
			status: 200,
			body: {user_id: '1400000000000000001', discord: {linked: false}, panel: {status: 'needs_discord', access: null}},
		});
	});

	it('only counts the configured Discord provider', async () => {
		const reply = await handleRequest(request('GET /forge/me', {connections: [{...DISCORD, provider: 'github'}]}), {
			panel: UNCONFIGURED_PANEL,
			discordProvider: 'discord',
		});
		expect(reply.body).toMatchObject({discord: {linked: false}});
	});

	it('reports a linked Discord account and an unconfigured panel', async () => {
		const reply = await handleRequest(request('GET /forge/me', {connections: [DISCORD]}), {
			panel: UNCONFIGURED_PANEL,
			discordProvider: 'discord',
		});
		expect(reply.body).toMatchObject({
			discord: {linked: true, id: DISCORD.subject, name: 'kali'},
			panel: {status: 'not_configured', access: null},
		});
	});

	it('returns the panel access for the Discord id', async () => {
		const access = {
			user_id: '7',
			display: 'Minerva',
			locale: 'it',
			rank: 20,
			servers: ['ita'],
			permissions: [{permission: 'reports.manage', servers: ['ita']}],
		};
		const asked: Array<string> = [];
		const reply = await handleRequest(request('GET /forge/me', {connections: [DISCORD]}), {
			panel: panel(async (discordId) => {
				asked.push(discordId);
				return access;
			}),
			discordProvider: 'discord',
		});
		expect(asked).toEqual([DISCORD.subject]);
		expect(reply.body).toMatchObject({panel: {status: 'ok', access}});
	});

	it('tells apart no panel role and a panel that is down', async () => {
		const deps = (getStaffAccess: PanelClient['getStaffAccess']) => ({
			panel: panel(getStaffAccess),
			discordProvider: 'discord',
		});
		const noRole = await handleRequest(
			request('GET /forge/me', {connections: [DISCORD]}),
			deps(async () => null),
		);
		const down = await handleRequest(
			request('GET /forge/me', {connections: [DISCORD]}),
			deps(async () => {
				throw new Error('connect ECONNREFUSED');
			}),
		);
		expect(noRole.body).toMatchObject({panel: {status: 'no_role'}});
		expect(down.body).toMatchObject({panel: {status: 'unavailable'}});
	});
});

describe('handleRequest', () => {
	it('answers 404 for a route it does not know', async () => {
		const reply = await handleRequest(request('GET /forge/nope', {}), {
			panel: UNCONFIGURED_PANEL,
			discordProvider: 'discord',
		});
		expect(reply.status).toBe(404);
	});
});
