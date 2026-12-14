// SPDX-License-Identifier: AGPL-3.0-or-later

import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import type {PanelClient} from '../src/Panel';
import type {HttpRequest, Reply} from '../src/Protocol';
import {checkBlocks, isAllowedLink} from '../src/projects/Blocks';
import type {
	ArchivedPage,
	PageAccess,
	PageDetail,
	PageFile,
	PageNode,
	PageSaved,
	PagesResponse,
	SearchResponse,
} from '../src/projects/DocTypes';
import {ForgeData} from '../src/projects/ForgeData';
import type {ActivityEntry, Card, Invite, ProjectDetail, Role} from '../src/projects/ProjectTypes';
import {ftsQuery} from '../src/projects/SearchIndex';
import {handleRequest, type RouterDeps} from '../src/Router';

const ADMIN = '1400000000000000001';
const LEAD = '1400000000000000002';
const DEV = '1400000000000000003';
const QA = '1400000000000000004';
const VIEWER = '1400000000000000005';
const STRANGER = '1400000000000000009';

const panel: PanelClient = {
	configured: false,
	async getStaffAccess() {
		return null;
	},
	async read() {
		return {status: 500, body: null};
	},
};

interface Options {
	as?: string;
	params?: Record<string, string>;
	query?: Record<string, string>;
	body?: unknown;
}

function request(route: string, options: Options = {}): HttpRequest {
	return {
		v: 1,
		op: 'http',
		route,
		path: route.split(' ')[1]!,
		params: {project: 'chronix-br', ...options.params},
		query: options.query ?? {},
		body: options.body ?? null,
		raw_body: null,
		headers: {},
		user: {id: options.as ?? ADMIN, username: 'u', flags: '0', locale: 'pt-BR', capabilities: []},
		admin: null,
		ctx: {request_id: 'req-1', locale: 'pt-BR'},
	};
}

let now: Date;
let data: ForgeData;
let deps: RouterDeps;

beforeEach(() => {
	now = new Date('2026-12-14T12:00:00Z');
	data = new ForgeData(':memory:', {notices: false, now: () => now});
	deps = {
		panel,
		discordProvider: 'discord',
		projects: {data, admins: new Set([ADMIN]), mcpEndpoint: 'https://hub.example/mcp', discord: null},
	};
});

afterEach(() => data.close());

const call = (route: string, options?: Options): Promise<Reply> => handleRequest(request(route, options), deps);

async function ok<T>(route: string, options?: Options): Promise<T> {
	const reply = await call(route, options);
	if (reply.status >= 300) throw new Error(`${route} → ${reply.status} ${JSON.stringify(reply.body)}`);
	return reply.body as T;
}

const roleId = (detail: ProjectDetail, name: string) => (detail.roles.find((role) => role.name === name) as Role).id;

/** A project with a Lead, a Developer, a QA and a Viewer. */
async function team(): Promise<ProjectDetail> {
	const detail = await ok<ProjectDetail>('POST /forge/projects', {
		body: {name: 'Chronix BR', slug: 'chronix-br', key: 'CRXBRA'},
	});
	for (const [user, role] of [
		[LEAD, 'Lead'],
		[DEV, 'Developer'],
		[QA, 'QA'],
		[VIEWER, 'Viewer'],
	] as const) {
		const invite = await ok<Invite>('POST /forge/projects/:project/invites', {body: {roles: [roleId(detail, role)]}});
		await ok('POST /forge/invites/:code', {as: user, params: {code: invite.code}});
	}
	return ok<ProjectDetail>('GET /forge/projects/:project');
}

const paragraph = (text: string) => ({type: 'paragraph', content: [{type: 'text', text, styles: {}}]});

function newPage(title: string, options: {as?: string; parent?: string | null; template?: string} = {}) {
	return ok<PageNode>('POST /forge/projects/:project/pages', {
		as: options.as,
		body: {title, parent_id: options.parent ?? null, template: options.template},
	});
}

const getPage = (id: string, as = ADMIN) =>
	ok<PageDetail>('GET /forge/projects/:project/pages/:page', {as, params: {page: id}});

function save(
	id: string,
	content: Array<unknown>,
	revision: number,
	options: {as?: string; title?: string; force?: boolean} = {},
) {
	return call('PUT /forge/projects/:project/pages/:page', {
		as: options.as,
		params: {page: id},
		body: {content, revision, title: options.title, force: options.force},
	});
}

const titles = (response: PagesResponse) => response.pages.map((page) => page.title);
const list = (as = ADMIN) => ok<PagesResponse>('GET /forge/projects/:project/pages', {as});

describe('the block check (ported from the website)', () => {
	it('accepts what the editor writes and refuses what it doesn’t', () => {
		expect(checkBlocks([paragraph('Olá')]).ok).toBe(true);
		expect(checkBlocks([{type: 'heading', props: {level: 2}, content: []}]).ok).toBe(true);
		expect(checkBlocks([{type: 'heading', props: {level: 9}, content: []}])).toEqual({
			ok: false,
			error: 'This page could not be saved: its content is not valid.',
		});
		expect(checkBlocks([{type: 'script', content: []}])).toEqual({
			ok: false,
			error: 'This page contains a kind of block that is not supported: script.',
		});
		expect(checkBlocks([{type: 'paragraph', props: {onclick: 'x'}}]).ok).toBe(false);
	});

	it('allows web, mail and app links, and only Forge’s own images', () => {
		expect(isAllowedLink('https://rathforge.com')).toBe(true);
		expect(isAllowedLink('mailto:kali@example.com')).toBe(true);
		expect(isAllowedLink('/channels/@forge/p/chronix-br/docs')).toBe(true);
		expect(isAllowedLink('javascript:alert(1)')).toBe(false);
		expect(isAllowedLink('/channels/../api/v1/users/@me')).toBe(false);
		expect(isAllowedLink('/channels/%2e%2e/x')).toBe(false);
		expect(isAllowedLink('/channels/..//evil.example/')).toBe(false);
		const image = (url: string) => checkBlocks([{type: 'image', props: {url}}]);
		expect(image('/forge/files/0b6f4bde-7d0f-4c1e-9a43-2f9d5d1e8b11').ok).toBe(true);
		expect(image('https://evil.example/x.png')).toEqual({ok: false, error: 'Images must be uploaded to Forge.'});
	});

	it('keeps a page under the NATS message size', () => {
		const big = Array.from({length: 2000}, () => paragraph('x'.repeat(400)));
		expect(checkBlocks(big).ok).toBe(false);
	});

	it('turns typed words into a safe search query', () => {
		expect(ftsQuery('poção  mágica')).toBe('"poção" "mágica"*');
		expect(ftsQuery('a"b OR c*')).toBe('"a" "b" "OR" "c"*');
		expect(ftsQuery('  ')).toBeNull();
	});
});

describe('pages and the tree', () => {
	it('creates pages under the project and under each other, in order', async () => {
		await team();
		const lore = await newPage('Lore', {as: DEV});
		await newPage('Casas', {as: DEV, parent: lore.id});
		await newPage('Eventos', {as: DEV});
		const tree = await list(VIEWER);
		expect(titles(tree)).toEqual(['Lore', 'Casas', 'Eventos']);
		expect(tree.pages.find((page) => page.title === 'Eventos')?.position).toBe(1);
		expect(tree.can).toEqual({create: false, archive: false, restrict: false});
		expect((await list(LEAD)).can).toEqual({create: true, archive: true, restrict: true});
	});

	it('lets only docs.create create, and hides the docs from people outside the project', async () => {
		await team();
		const refused = await call('POST /forge/projects/:project/pages', {as: QA, body: {title: 'Nope'}});
		expect(refused.status).toBe(403);
		expect((await call('GET /forge/projects/:project/pages', {as: STRANGER})).status).toBe(404);
		expect((await call('POST /forge/projects/:project/pages', {body: {title: '  '}})).status).toBe(400);
	});

	it('starts a feature page with its sections', async () => {
		await team();
		const page = await newPage('Poções', {template: 'feature'});
		const detail = await getPage(page.id);
		expect(detail.content?.length).toBe(12);
		expect(detail.content?.[7]).toEqual({type: 'checkListItem', props: {checked: false}, content: []});
	});

	it('moves pages, renumbers their siblings and refuses a loop', async () => {
		await team();
		const a = await newPage('A');
		const b = await newPage('B');
		const c = await newPage('C');
		const moved = await ok<PagesResponse>('POST /forge/projects/:project/pages/:page/move', {
			params: {page: c.id},
			body: {parent_id: null, position: 0},
		});
		expect(titles(moved)).toEqual(['C', 'A', 'B']);
		await ok('POST /forge/projects/:project/pages/:page/move', {params: {page: b.id}, body: {parent_id: a.id}});
		const loop = await call('POST /forge/projects/:project/pages/:page/move', {
			params: {page: a.id},
			body: {parent_id: b.id},
		});
		expect(loop.status).toBe(400);
		const tree = await list();
		expect(tree.pages.map((page) => [page.title, page.position, page.parent_id])).toEqual([
			['C', 0, null],
			['A', 1, null],
			['B', 0, a.id],
		]);
		const devMove = await call('POST /forge/projects/:project/pages/:page/move', {
			as: QA,
			params: {page: a.id},
			body: {parent_id: null},
		});
		expect(devMove.status).toBe(403);
	});

	it('archives a page with its sub-pages and restores them together', async () => {
		await team();
		const lore = await newPage('Lore');
		const casas = await newPage('Casas', {parent: lore.id});
		await newPage('Regras');
		expect(
			(await call('DELETE /forge/projects/:project/pages/:page', {as: VIEWER, params: {page: lore.id}})).status,
		).toBe(403);
		await ok('DELETE /forge/projects/:project/pages/:page', {as: DEV, params: {page: lore.id}});
		expect(titles(await list())).toEqual(['Regras']);
		expect((await call('GET /forge/projects/:project/pages/:page', {params: {page: casas.id}})).status).toBe(404);
		const archived = await ok<{pages: Array<ArchivedPage>}>('GET /forge/projects/:project/archived-pages');
		expect(archived.pages.map((page) => page.title)).toEqual(['Lore']);
		const child = await call('POST /forge/projects/:project/pages/:page/restore', {params: {page: casas.id}});
		expect(child.status).toBe(400);
		const restored = await ok<PageNode>('POST /forge/projects/:project/pages/:page/restore', {
			params: {page: lore.id},
		});
		expect(restored.position).toBe(1);
		expect(titles(await list())).toEqual(['Regras', 'Lore', 'Casas']);
	});
});

describe('saving a page', () => {
	it('saves against the revision, refuses a stale one with who saved, and can force', async () => {
		await team();
		const page = await newPage('Lore');
		const first = await save(page.id, [paragraph('Primeira versão')], 0, {as: DEV});
		expect(first.status).toBe(200);
		expect((first.body as PageSaved).revision).toBe(1);
		const stale = await save(page.id, [paragraph('Outra')], 0, {as: LEAD});
		expect(stale.status).toBe(409);
		expect(stale.body).toMatchObject({code: 'conflict', revision: 1, updated_by: {id: DEV}});
		const forced = await save(page.id, [paragraph('Outra')], 0, {as: LEAD, force: true});
		expect((forced.body as PageSaved).revision).toBe(2);
		const same = await save(page.id, [paragraph('Outra')], 2, {as: LEAD});
		expect((same.body as PageSaved).revision).toBe(2);
		const detail = await getPage(page.id, VIEWER);
		expect(detail.content).toEqual([paragraph('Outra')]);
		expect(detail.can.edit).toBe(false);
		expect(detail.updated_by.id).toBe(LEAD);
	});

	it('refuses content the editor couldn’t open and people without docs.edit', async () => {
		await team();
		const page = await newPage('Lore');
		const bad = await save(
			page.id,
			[{type: 'paragraph', content: [{type: 'link', href: 'javascript:x', content: []}]}],
			0,
		);
		expect(bad.status).toBe(400);
		expect((bad.body as {message: string}).message).toBe('Links must start with https://, http:// or mailto:.');
		expect((await save(page.id, [paragraph('x')], 0, {as: QA})).status).toBe(403);
	});

	it('renames (an edit) and changes the icon (not an edit)', async () => {
		await team();
		const page = await newPage('Lore');
		const icon = await ok<PageSaved>('PATCH /forge/projects/:project/pages/:page', {
			params: {page: page.id},
			body: {icon: '🧪'},
		});
		expect(icon.revision).toBe(0);
		const renamed = await ok<PageSaved>('PATCH /forge/projects/:project/pages/:page', {
			params: {page: page.id},
			body: {title: 'Lore de Hogwarts'},
		});
		expect(renamed.revision).toBe(1);
		const detail = await getPage(page.id);
		expect([detail.title, detail.icon]).toEqual(['Lore de Hogwarts', '🧪']);
		const bad = await call('PATCH /forge/projects/:project/pages/:page', {params: {page: page.id}, body: {icon: 'ab'}});
		expect(bad.status).toBe(400);
	});

	it('logs autosaves as one edit every few minutes', async () => {
		await team();
		const page = await newPage('Lore');
		await save(page.id, [paragraph('1')], 0);
		now = new Date(now.getTime() + 60_000);
		await save(page.id, [paragraph('2')], 1);
		now = new Date(now.getTime() + 11 * 60_000);
		await save(page.id, [paragraph('3')], 2);
		const activity = await ok<{entries: Array<ActivityEntry>}>('GET /forge/projects/:project/activity');
		expect(activity.entries.filter((entry) => entry.action === 'page.edit')).toHaveLength(2);
	});

	it('shows what a page links to and what links to it, as each person may see it', async () => {
		await team();
		const card = await ok<Card>('POST /forge/projects/:project/cards', {body: {title: 'Caldeirão'}});
		const target = await newPage('Poções');
		const source = await newPage('Aulas');
		const content = [
			{
				type: 'paragraph',
				content: [
					{type: 'text', text: 'Veja ', styles: {}},
					{type: 'pageMention', props: {pageId: target.id}},
					{type: 'cardMention', props: {cardId: card.id}},
				],
			},
			{type: 'pageLink', props: {pageId: target.id}},
		];
		expect((await save(source.id, content, 0)).status).toBe(200);
		const detail = await getPage(source.id, QA);
		expect(detail.references.pages[target.id]?.title).toBe('Poções');
		expect(detail.references.cards[card.id]).toMatchObject({ref: 'CRXBRA-1', stage_name: 'Backlog'});
		expect((await getPage(target.id)).linked_from.map((page) => page.title)).toEqual(['Aulas']);
	});
});

describe('page access', () => {
	async function restricted() {
		const detail = await team();
		const secret = await newPage('Roadmap');
		const child = await newPage('Datas', {parent: secret.id});
		const reply = await ok<PageAccess>('PUT /forge/projects/:project/pages/:page/access', {
			as: LEAD,
			params: {page: secret.id},
			body: {
				restricted: true,
				entries: [
					{kind: 'role', id: roleId(detail, 'Developer'), level: 'read'},
					{kind: 'user', id: VIEWER, level: 'edit'},
				],
			},
		});
		return {detail, secret, child, reply};
	}

	it('keeps a restricted page and its sub-pages from everyone not listed', async () => {
		const {secret, child, reply} = await restricted();
		expect(reply.restricted).toBe(true);
		expect(reply.entries.map((entry) => [entry.kind, entry.name, entry.level])).toEqual([
			['role', 'Developer', 'read'],
			['user', 'u', 'edit'],
		]);
		expect(titles(await list(QA))).toEqual([]);
		expect((await call('GET /forge/projects/:project/pages/:page', {as: QA, params: {page: child.id}})).status).toBe(
			404,
		);
		expect(titles(await list(DEV))).toEqual(['Roadmap', 'Datas']);
		expect((await list(LEAD)).pages.find((page) => page.id === secret.id)?.restricted).toBe(true);
		const childAccess = (await getPage(child.id, LEAD)).access;
		expect(childAccess?.inherited_from?.title).toBe('Roadmap');
	});

	it('only narrows what the roles allow', async () => {
		const {secret} = await restricted();
		// The Developer is listed for reading: their role's docs.edit doesn't get them past it.
		expect((await getPage(secret.id, DEV)).can.edit).toBe(false);
		expect((await save(secret.id, [paragraph('x')], 0, {as: DEV})).status).toBe(403);
		// The Viewer is listed for editing, but their role can't edit docs at all.
		expect((await getPage(secret.id, VIEWER)).can.edit).toBe(false);
		// Leads hold docs.restrict and are never kept out.
		expect((await save(secret.id, [paragraph('x')], 0, {as: LEAD})).status).toBe(200);
	});

	it('lifts a restriction and checks who can be listed', async () => {
		const {secret} = await restricted();
		const notMember = await call('PUT /forge/projects/:project/pages/:page/access', {
			params: {page: secret.id},
			body: {restricted: true, entries: [{kind: 'user', id: STRANGER, level: 'read'}]},
		});
		expect(notMember.status).toBe(400);
		const byDev = await call('PUT /forge/projects/:project/pages/:page/access', {
			as: DEV,
			params: {page: secret.id},
			body: {restricted: false},
		});
		expect(byDev.status).toBe(403);
		await ok('PUT /forge/projects/:project/pages/:page/access', {params: {page: secret.id}, body: {restricted: false}});
		expect(titles(await list(QA))).toEqual(['Roadmap', 'Datas']);
	});
});

describe('images', () => {
	const PNG = `data:image/png;base64,${Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]).toString('base64')}`;

	it('stores an uploaded image and serves it to the page’s readers only', async () => {
		const detail = await team();
		const page = await newPage('Arte');
		const file = await ok<PageFile>('POST /forge/projects/:project/pages/:page/files', {
			as: DEV,
			params: {page: page.id},
			body: {data: PNG},
		});
		expect(file.url).toBe(`/forge/files/${file.id}`);
		expect((await save(page.id, [{type: 'image', props: {url: file.url}}], 0)).status).toBe(200);
		const served = await call('GET /forge/projects/:project/files/:file', {as: VIEWER, params: {file: file.id}});
		expect(served.status).toBe(200);
		expect(served.headers?.['content-type']).toBe('image/png');
		expect(Buffer.from(served.body_base64 ?? '', 'base64')[0]).toBe(0x89);
		await ok('PUT /forge/projects/:project/pages/:page/access', {
			params: {page: page.id},
			body: {restricted: true, entries: [{kind: 'role', id: roleId(detail, 'Developer'), level: 'edit'}]},
		});
		expect((await call('GET /forge/projects/:project/files/:file', {as: VIEWER, params: {file: file.id}})).status).toBe(
			404,
		);
	});

	it('refuses what isn’t the image it says it is, and people who can’t edit', async () => {
		await team();
		const page = await newPage('Arte');
		const fake = `data:image/png;base64,${Buffer.from('<svg onload=x>').toString('base64')}`;
		const upload = (data: string, as = ADMIN) =>
			call('POST /forge/projects/:project/pages/:page/files', {as, params: {page: page.id}, body: {data}});
		expect((await upload(fake)).status).toBe(400);
		expect((await upload('data:image/svg+xml;base64,PHN2Zz4=')).status).toBe(400);
		expect((await upload(PNG, QA)).status).toBe(403);
	});
});

describe('cards on pages', () => {
	it('links cards to a page and shows the page on the card', async () => {
		await team();
		const card = await ok<Card>('POST /forge/projects/:project/cards', {body: {title: 'Caldeirão'}});
		const page = await newPage('Poções');
		const linked = await ok<{cards: Array<{ref: string}>}>('PUT /forge/projects/:project/pages/:page/cards/:number', {
			as: DEV,
			params: {page: page.id, number: '1'},
		});
		expect(linked.cards.map((entry) => entry.ref)).toEqual(['CRXBRA-1']);
		const shown = await ok<Card>('GET /forge/projects/:project/cards/:number', {as: QA, params: {number: '1'}});
		expect(shown.pages).toEqual([{id: page.id, title: 'Poções', icon: null}]);
		expect((await getPage(page.id)).cards[0]?.id).toBe(card.id);
		await ok('DELETE /forge/projects/:project/pages/:page/cards/:number', {params: {page: page.id, number: '1'}});
		expect((await getPage(page.id)).cards).toEqual([]);
	});
});

describe('search', () => {
	it('finds pages and cards, ignoring accents, and only what the person may see', async () => {
		const detail = await team();
		await ok('POST /forge/projects/:project/cards', {body: {title: 'Poção de cura', notes: 'Ingredientes raros'}});
		const page = await newPage('Aulas de poções');
		await save(page.id, [paragraph('O professor ensina a preparar uma poção')], 0);
		const secret = await newPage('Poções secretas');
		await ok('PUT /forge/projects/:project/pages/:page/access', {
			params: {page: secret.id},
			body: {restricted: true, entries: [{kind: 'role', id: roleId(detail, 'Lead'), level: 'read'}]},
		});
		const search = (q: string, as = ADMIN, project?: string) =>
			ok<SearchResponse>('GET /forge/search', {as, query: project ? {q, project} : {q}});
		const all = await search('pocao', QA);
		expect(all.results.map((result) => result.title).sort()).toEqual(['Aulas de poções', 'Poção de cura']);
		const forLead = await search('poçõe', LEAD);
		expect(forLead.results.map((result) => result.title)).toContain('Poções secretas');
		const snippet = (await search('preparar')).results[0];
		expect(snippet?.snippet).toContain('\u0002preparar\u0003');
		expect((await search('ingredientes')).results[0]).toMatchObject({kind: 'card', ref: 'CRXBRA-1'});
		expect((await search('pocao', STRANGER)).results).toEqual([]);
		expect((await call('GET /forge/search', {as: STRANGER, query: {q: 'x', project: 'chronix-br'}})).status).toBe(404);
		await ok('DELETE /forge/projects/:project/pages/:page', {params: {page: page.id}});
		expect((await search('preparar')).results).toEqual([]);
	});
});
