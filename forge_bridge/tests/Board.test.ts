// SPDX-License-Identifier: AGPL-3.0-or-later

import {generateKeyPairSync, sign} from 'node:crypto';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {BoardError, DEFAULT_AREAS, LIMITS, normalizeDetails} from '../src/board/BoardModel';
import type {BoardDeps} from '../src/board/BoardRoutes';
import {BoardStore} from '../src/board/BoardStore';
import {DISCORD_COMMAND} from '../src/board/Discord';
import {importChronixBoard} from '../src/board/ImportChronix';
import {hashMcpKey, newMcpKey} from '../src/board/McpKeys';
import {checkWebhookUrl, NoticeSender} from '../src/board/Notices';
import {StaffGate} from '../src/board/StaffGate';
import {loadConfig} from '../src/Config';
import type {PanelClient, StaffAccess} from '../src/Panel';
import type {ForwardedUser, HttpRequest, Reply} from '../src/Protocol';
import {handleRequest, type RouterDeps} from '../src/Router';

const STAFF_DISCORD = '123456789012345678';
const OTHER_DISCORD = '223456789012345678';
const DISCORD = {provider: 'discord', subject: STAFF_DISCORD, name: 'kali'};
const ACCESS: StaffAccess = {user_id: 'u1', display: 'Kali', locale: 'pt-BR', rank: 90, servers: '*', permissions: []};

const panel: PanelClient = {
	configured: true,
	async getStaffAccess(discordId) {
		return discordId === STAFF_DISCORD ? ACCESS : null;
	},
	async read() {
		return {status: 500, body: null};
	},
};

function request(
	route: string,
	options: {
		params?: Record<string, string>;
		body?: unknown;
		user?: Partial<ForwardedUser> | null;
		headers?: Record<string, string>;
		raw_body?: string | null;
	} = {},
): HttpRequest {
	const user = options.user === undefined ? {connections: [DISCORD]} : options.user;
	return {
		v: 1,
		op: 'http',
		route,
		path: route.split(' ')[1]!,
		params: options.params ?? {},
		query: {},
		body: options.body ?? null,
		raw_body: options.raw_body ?? null,
		headers: options.headers ?? {},
		user: user && {id: '1400000000000000001', flags: '0', locale: 'en-US', capabilities: [], ...user},
		admin: null,
		ctx: {request_id: 'req-1', locale: 'en-US'},
	};
}

let store: BoardStore;
let board: BoardDeps;
let deps: RouterDeps;

beforeEach(() => {
	store = new BoardStore(':memory:', {notices: true, now: () => new Date('2026-12-14T12:00:00Z')});
	board = {store, gate: new StaffGate(panel), mcpEndpoint: 'https://hub.example/api/v1/forge/mcp', discord: null};
	deps = {panel, discordProvider: 'discord', board};
});

afterEach(() => store.close());

const call = (route: string, options?: Parameters<typeof request>[1]): Promise<Reply> =>
	handleRequest(request(route, options), deps);

describe('the board store', () => {
	it('starts with the Chronix board’s four areas and no cards', () => {
		expect(store.view()).toEqual({
			stages: ['ideas', 'planned', 'in_progress', 'review', 'done'],
			areas: DEFAULT_AREAS,
			cards: [],
		});
	});

	it('creates, moves, edits and archives a card, with a notice for each new or moved card', () => {
		const card = store.createCard({title: ' Revisar evento ', area: 'Eventos'}, 'Kali');
		expect(card).toMatchObject({title: 'Revisar evento', stage: 'ideas', revision: 0, created_by: 'Kali'});
		const moved = store.moveCard(card.id, 'review', 'Sav');
		expect(moved).toMatchObject({stage: 'review', revision: 1, updated_by: 'Sav'});
		const edited = store.updateCard(card.id, {revision: 1, owner: 'Sav', details: {priority: 'urgent', tags: ['palco']}}, 'Sav');
		expect(edited).toMatchObject({owner: 'Sav', revision: 2, details: {priority: 'urgent', tags: ['palco']}});
		expect(store.view().cards[0]).toMatchObject({priority: 'urgent', tags: ['palco'], checklist_total: 0});
		const first = store.nextNotice();
		expect(first).toMatchObject({kind: 'created', title: 'Revisar evento', stage: 'ideas', actor: 'Kali'});
		store.dropNotice(first!.id);
		expect(store.nextNotice()).toMatchObject({kind: 'moved', stage: 'review', actor: 'Sav'});
		store.archiveCard(card.id, 'Kali');
		expect(store.view().cards).toEqual([]);
		expect(() => store.card(card.id)).toThrow(BoardError);
	});

	it('refuses an edit made from an old revision', () => {
		const card = store.createCard({title: 'A', area: 'Eventos'}, 'Kali');
		store.updateCard(card.id, {revision: 0, title: 'B'}, 'Kali');
		expect(() => store.updateCard(card.id, {revision: 0, title: 'C'}, 'Sav')).toThrow(
			expect.objectContaining({status: 409, code: 'conflict'}),
		);
	});

	it('puts a moved card at the end of its new stage', () => {
		const a = store.createCard({title: 'A', area: 'Eventos', stage: 'done'}, 'Kali');
		const b = store.createCard({title: 'B', area: 'Eventos'}, 'Kali');
		store.moveCard(b.id, 'done', 'Kali');
		expect(store.view().cards.map((card) => card.title)).toEqual([a.title, b.title]);
	});

	it('checks areas, stages, dates and sizes', () => {
		expect(() => store.createCard({title: 'A', area: 'Nope'}, 'Kali')).toThrow(/areas/);
		expect(() => store.createCard({title: '', area: 'Eventos'}, 'Kali')).toThrow(/title/);
		expect(() => store.createCard({title: 'A', area: 'Eventos', stage: 'Ideias'}, 'Kali')).toThrow(/Stage/);
		expect(() => store.createCard({title: 'A', area: 'Eventos', due: '14/12/2026'}, 'Kali')).toThrow(/YYYY-MM-DD/);
		expect(() => store.addArea('Eventos')).toThrow(/already/);
		expect(store.addArea('Staff')).toEqual({name: 'Staff'});
		expect(() => normalizeDetails({links: [{url: 'javascript:alert(1)'}]})).toThrow(/http/);
		expect(() => normalizeDetails({checklist: [{text: '  '}]})).toThrow(/empty/);
		expect(() => normalizeDetails({images: [{src: `data:image/png;base64,${'A'.repeat(LIMITS.dataImage)}`}]})).toThrow(/too big/);
		expect(normalizeDetails({images: [{src: 'data:image/webp;base64,AAAA', caption: 'x'}]}).images).toHaveLength(1);
	});

	it('queues no notices when no channel is set up', () => {
		const quiet = new BoardStore(':memory:', {notices: false});
		quiet.createCard({title: 'A', area: 'Eventos'}, 'Kali');
		expect(quiet.nextNotice()).toBeNull();
		quiet.close();
	});
});

describe('the board routes', () => {
	it('lets staff read and change the board', async () => {
		const created = await call('POST /forge/board/cards', {body: {title: 'Revisar evento', area: 'Eventos'}});
		expect(created.status).toBe(201);
		const id = (created.body as {id: string}).id;
		expect((await call('GET /forge/board')).body).toMatchObject({cards: [{id, title: 'Revisar evento'}]});
		expect((await call('POST /forge/board/cards/:id/move', {params: {id}, body: {stage: 'done'}})).body).toMatchObject({
			stage: 'done',
			updated_by: 'Kali',
		});
		const stale = await call('PATCH /forge/board/cards/:id', {params: {id}, body: {revision: 0, title: 'x'}});
		expect(stale).toMatchObject({status: 409, body: {code: 'conflict'}});
		expect((await call('DELETE /forge/board/cards/:id', {params: {id}})).status).toBe(204);
		expect(await call('GET /forge/board/cards/:id', {params: {id}})).toMatchObject({status: 404});
	});

	it('refuses people without Discord linked or without a panel role', async () => {
		expect(await call('GET /forge/board', {user: {connections: []}})).toMatchObject({
			status: 403,
			body: {code: 'needs_discord'},
		});
		expect(
			await call('GET /forge/board', {user: {connections: [{...DISCORD, subject: OTHER_DISCORD}]}}),
		).toMatchObject({status: 403, body: {code: 'no_role'}});
	});

	it('says the board is unavailable when it isn’t set up', async () => {
		deps = {panel, discordProvider: 'discord', board: null};
		expect(await call('GET /forge/board')).toMatchObject({status: 503, body: {code: 'board_unavailable'}});
	});

	it('makes, shows and removes a person’s MCP key', async () => {
		expect((await call('GET /forge/board/mcp-key')).body).toEqual({
			exists: false,
			created_at: null,
			endpoint: 'https://hub.example/api/v1/forge/mcp',
		});
		const made = (await call('POST /forge/board/mcp-key')).body as {key: string};
		expect(made.key).toMatch(/^fmcp_[A-Za-z0-9_-]{43}$/);
		expect(store.mcpKeyOwner(hashMcpKey(made.key))).toBe(STAFF_DISCORD);
		expect((await call('GET /forge/board/mcp-key')).body).toMatchObject({exists: true});
		await call('DELETE /forge/board/mcp-key');
		expect(store.mcpKeyOwner(hashMcpKey(made.key))).toBeNull();
	});
});

describe('the MCP endpoint', () => {
	const rpc = (body: unknown, key?: string) =>
		call('POST /forge/mcp', {user: null, body, headers: key ? {'x-forge-key': key} : {}});

	it('refuses calls without a known key, and keys of people no longer staff', async () => {
		expect(await rpc({jsonrpc: '2.0', id: 1, method: 'tools/list'})).toMatchObject({status: 403});
		expect(await rpc({jsonrpc: '2.0', id: 1, method: 'tools/list'}, newMcpKey())).toMatchObject({status: 403});
		const key = newMcpKey();
		store.setMcpKey(OTHER_DISCORD, hashMcpKey(key));
		expect(await rpc({jsonrpc: '2.0', id: 1, method: 'tools/list'}, key)).toMatchObject({status: 403});
	});

	it('initializes, lists its tools and works on the board as the key’s owner', async () => {
		const key = newMcpKey();
		store.setMcpKey(STAFF_DISCORD, hashMcpKey(key));
		const init = await rpc({jsonrpc: '2.0', id: 1, method: 'initialize', params: {protocolVersion: '2025-03-26'}}, key);
		expect(init.body).toMatchObject({result: {protocolVersion: '2025-03-26', serverInfo: {name: 'forge-board'}}});
		expect(await rpc({jsonrpc: '2.0', method: 'notifications/initialized'}, key)).toEqual({status: 202});
		const tools = (await rpc({jsonrpc: '2.0', id: 2, method: 'tools/list'}, key)).body as {
			result: {tools: Array<{name: string}>};
		};
		expect(tools.result.tools.map((tool) => tool.name)).toEqual([
			'list_board',
			'get_card',
			'create_area',
			'create_card',
			'move_card',
			'update_card',
		]);
		const created = (await rpc(
			{
				jsonrpc: '2.0',
				id: 3,
				method: 'tools/call',
				params: {name: 'create_card', arguments: {title: 'Pela IA', area: 'Comunidade', details: {tags: ['ia']}}},
			},
			key,
		)).body as {result: {content: Array<{text: string}>}};
		const card = JSON.parse(created.result.content[0]!.text) as {id: string; created_by: string};
		expect(card.created_by).toBe('Kali');
		const updated = (await rpc(
			{
				jsonrpc: '2.0',
				id: 4,
				method: 'tools/call',
				params: {name: 'update_card', arguments: {id: card.id, revision: 0, details: {priority: 'high'}}},
			},
			key,
		)).body as {result: {content: Array<{text: string}>}};
		// update_card keeps the parts of the details it isn't sent.
		expect(JSON.parse(updated.result.content[0]!.text).details).toMatchObject({priority: 'high', tags: ['ia']});
		const refused = (await rpc(
			{jsonrpc: '2.0', id: 5, method: 'tools/call', params: {name: 'create_card', arguments: {title: 'x', area: 'Nope'}}},
			key,
		)).body as {result: {isError: boolean}};
		expect(refused.result.isError).toBe(true);
	});
});

describe('the Discord /card command', () => {
	const {publicKey, privateKey} = generateKeyPairSync('ed25519');
	const publicHex = (publicKey.export({format: 'der', type: 'spki'}) as Buffer).subarray(12).toString('hex');
	const APP = '1300000000000000001';
	const GUILD = '1300000000000000002';

	function signed(payload: unknown, timestamp = String(Math.floor(Date.now() / 1000))) {
		const raw = Buffer.from(JSON.stringify(payload));
		const signature = sign(null, Buffer.concat([Buffer.from(timestamp), raw]), privateKey).toString('hex');
		return {
			user: null,
			raw_body: raw.toString('base64'),
			headers: {'x-signature-ed25519': signature, 'x-signature-timestamp': timestamp},
		};
	}

	beforeEach(() => {
		board.discord = {config: {applicationId: APP, guildId: GUILD, publicKey: publicHex}, key: publicKey};
	});

	const command = (id: string, user: string, options: Array<{name: string; value: string}>) => ({
		id,
		type: 2,
		application_id: APP,
		guild_id: GUILD,
		locale: 'pt-BR',
		member: {user: {id: user}},
		data: {name: DISCORD_COMMAND.name, options},
	});

	it('answers Discord’s ping and refuses a bad signature', async () => {
		expect((await call('POST /forge/discord/interactions', signed({type: 1}))).body).toEqual({type: 1});
		const forged = signed({type: 1});
		forged.headers['x-signature-ed25519'] = 'ab'.repeat(64);
		expect((await call('POST /forge/discord/interactions', forged)).status).toBe(401);
		expect((await call('POST /forge/discord/interactions', signed({type: 1}, '1000'))).status).toBe(401);
	});

	it('adds a card for staff, once, and refuses everyone else', async () => {
		const options = [
			{name: 'title', value: 'Revisar evento'},
			{name: 'area', value: 'Eventos'},
		];
		const first = await call('POST /forge/discord/interactions', signed(command('900', STAFF_DISCORD, options)));
		expect(first.body).toMatchObject({type: 4, data: {content: 'Cartão criado em Eventos · Ideias: Revisar evento', flags: 64}});
		await call('POST /forge/discord/interactions', signed(command('900', STAFF_DISCORD, options)));
		expect(store.view().cards).toHaveLength(1);
		expect(store.view().cards[0]).toMatchObject({updated_by: 'Kali'});
		const stranger = await call('POST /forge/discord/interactions', signed(command('901', OTHER_DISCORD, options)));
		expect((stranger.body as {data: {content: string}}).data.content).toMatch(/cargo no painel/);
		expect(store.view().cards).toHaveLength(1);
	});

	it('autocompletes the area', async () => {
		const reply = await call(
			'POST /forge/discord/interactions',
			signed({...command('902', STAFF_DISCORD, []), type: 4, data: {name: 'card', options: [{name: 'area', value: 'dEs', focused: true}]}}),
		);
		expect(reply.body).toEqual({type: 8, data: {choices: [{name: 'Desenvolvimento', value: 'Desenvolvimento'}]}});
	});
});

describe('channel notices', () => {
	it('posts the oldest notice, drops it, and waits longer after a failure', async () => {
		store.createCard({title: 'A', area: 'Eventos'}, 'Kali');
		let now = 0;
		const remote = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(new Response('busy', {status: 503}))
			.mockResolvedValueOnce(new Response(null, {status: 204}));
		const sender = new NoticeSender({
			store,
			webhookUrl: 'https://hub.example/api/webhooks/1/abc',
			boardUrl: 'https://hub.example/channels/@forge/board',
			remote,
			now: () => now,
		});
		await sender.tick();
		expect(store.nextNotice()).not.toBeNull();
		await sender.tick();
		expect(remote).toHaveBeenCalledTimes(1);
		now = 5000;
		await sender.tick();
		expect(store.nextNotice()).toBeNull();
		const sent = JSON.parse(String(remote.mock.calls[1]![1]!.body)) as {content: string; allowed_mentions: unknown};
		expect(sent.content).toBe('**Novo cartão** · A\nEventos · Ideias · Kali\nhttps://hub.example/channels/@forge/board');
		expect(sent.allowed_mentions).toEqual({parse: []});
	});

	it('only takes a channel webhook address', () => {
		expect(checkWebhookUrl('https://hub.example/api/webhooks/1234/abc-DEF_1')).toBe(
			'https://hub.example/api/webhooks/1234/abc-DEF_1',
		);
		expect(() => checkWebhookUrl('http://hub.example/api/webhooks/1/abc')).toThrow();
		expect(() => checkWebhookUrl('https://hub.example/api/users/@me')).toThrow();
	});
});

describe('importing the Chronix team board', () => {
	let dir: string;
	beforeEach(() => {
		dir = mkdtempSync(path.join(tmpdir(), 'forge-board-'));
	});
	afterEach(() => rmSync(dir, {recursive: true, force: true}));

	it('copies areas and cards once, mapping stages and priorities', () => {
		const file = path.join(dir, 'fluxer.sqlite');
		const source = new DatabaseSync(file);
		source.exec(`
			CREATE TABLE areas (name TEXT PRIMARY KEY);
			CREATE TABLE cards (id TEXT PRIMARY KEY, title TEXT NOT NULL, area TEXT NOT NULL, stage TEXT NOT NULL,
				owner TEXT NOT NULL, due TEXT NOT NULL, notes TEXT NOT NULL, details TEXT NOT NULL DEFAULT '{}',
				revision INTEGER NOT NULL DEFAULT 0);
			INSERT INTO areas VALUES ('Baile');
		`);
		const insert = source.prepare('INSERT INTO cards (id, title, area, stage, owner, due, notes, details) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
		insert.run('c1', 'Palco', 'Baile', 'Em revisão', 'Sav', '2026-12-20', 'montar', JSON.stringify({priority: 'Urgente', tags: ['palco'], checklist: [{text: 'luzes', done: true}]}));
		insert.run('c2', 'Convites', 'Comunidade', 'Concluído', '', '', '', JSON.stringify({images: [{src: `data:image/png;base64,${'A'.repeat(300_000)}`}]}));
		source.close();

		const report = importChronixBoard(file, store);
		expect(report).toMatchObject({areas: 1, cards: 2, skipped: 0});
		expect(report.notes).toEqual(['"Convites": 1 image(s) too big for the new board were left out']);
		expect(store.areas()).toContain('Baile');
		expect(store.card('c1')).toMatchObject({
			stage: 'review',
			owner: 'Sav',
			due: '2026-12-20',
			details: {priority: 'urgent', tags: ['palco'], checklist: [{text: 'luzes', done: true}]},
		});
		expect(store.card('c2')).toMatchObject({stage: 'done', details: {images: []}});
		expect(importChronixBoard(file, store)).toMatchObject({cards: 0, skipped: 2});
	});
});

describe('board settings', () => {
	it('turns the board on with FORGE_BOARD_DB and needs the public origin', () => {
		expect(loadConfig({}).board).toBeNull();
		expect(() => loadConfig({FORGE_BOARD_DB: '/var/lib/forge-bridge/board.sqlite'})).toThrow(/FORGE_PUBLIC_ORIGIN/);
		expect(
			loadConfig({FORGE_BOARD_DB: '/b.sqlite', FORGE_PUBLIC_ORIGIN: 'https://hub.example/'}).board,
		).toEqual({database: '/b.sqlite', publicOrigin: 'https://hub.example', webhookUrl: null, discord: null});
		expect(() =>
			loadConfig({FORGE_BOARD_DB: '/b.sqlite', FORGE_PUBLIC_ORIGIN: 'https://hub.example', FORGE_DISCORD_GUILD_ID: '1'}),
		).toThrow(/all of/);
	});
});
