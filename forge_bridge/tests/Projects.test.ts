// SPDX-License-Identifier: AGPL-3.0-or-later

import {generateKeyPairSync, sign} from 'node:crypto';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {loadConfig} from '../src/Config';
import type {PanelClient} from '../src/Panel';
import type {ForwardedGuild, ForwardedUser, HttpRequest, Reply} from '../src/Protocol';
import {DISCORD_COMMAND} from '../src/projects/Discord';
import {ForgeData} from '../src/projects/ForgeData';
import {hashMcpKey, newMcpKey} from '../src/projects/McpKeys';
import {checkWebhookUrl, NoticeSender} from '../src/projects/Notices';
import type {ProjectDeps} from '../src/projects/ProjectRoutes';
import type {
	BoardResponse,
	Card,
	Invite,
	InvitePreview,
	Member,
	ProjectDetail,
	ProjectsResponse,
	Role,
} from '../src/projects/ProjectTypes';
import {handleRequest, type RouterDeps} from '../src/Router';

const ADMIN = '1400000000000000001';
const LEAD = '1400000000000000002';
const DEV = '1400000000000000003';
const QA = '1400000000000000004';
const VIEWER = '1400000000000000005';
const STRANGER = '1400000000000000009';
const NAMES: Record<string, string> = {
	[ADMIN]: 'Kali',
	[LEAD]: 'Lia',
	[DEV]: 'Dan',
	[QA]: 'Quinn',
	[VIEWER]: 'Vic',
	[STRANGER]: 'Sam',
};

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
	as?: string | null;
	params?: Record<string, string>;
	query?: Record<string, string>;
	body?: unknown;
	user?: Partial<ForwardedUser>;
	headers?: Record<string, string>;
	raw_body?: string | null;
	guild?: ForwardedGuild;
}

function request(route: string, options: Options = {}): HttpRequest {
	const as = options.as === undefined ? ADMIN : options.as;
	return {
		v: 1,
		op: 'http',
		route,
		path: route.split(' ')[1]!,
		params: options.params ?? {},
		query: options.query ?? {},
		body: options.body ?? null,
		raw_body: options.raw_body ?? null,
		headers: options.headers ?? {},
		user:
			as === null
				? null
				: {
						id: as,
						username: NAMES[as]?.toLowerCase(),
						global_name: NAMES[as],
						avatar: null,
						flags: '0',
						locale: 'pt-BR',
						capabilities: [],
						connections: [{provider: 'discord', subject: `9${as.slice(1)}`, name: `${NAMES[as]?.toLowerCase()}#d`}],
						...options.user,
					},
		admin: null,
		...(options.guild ? {guild: options.guild} : {}),
		ctx: {request_id: 'req-1', locale: 'pt-BR'},
	};
}

let now: Date;
let data: ForgeData;
let projects: ProjectDeps;
let deps: RouterDeps;

beforeEach(() => {
	now = new Date('2026-12-14T12:00:00Z');
	data = new ForgeData(':memory:', {notices: true, now: () => now});
	projects = {data, admins: new Set([ADMIN]), mcpEndpoint: 'https://hub.example/api/v1/forge/mcp', discord: null};
	deps = {panel, discordProvider: 'discord', projects};
});

afterEach(() => data.close());

const call = (route: string, options?: Options): Promise<Reply> => handleRequest(request(route, options), deps);

async function ok<T>(route: string, options?: Options): Promise<T> {
	const reply = await call(route, options);
	if (reply.status >= 300) throw new Error(`${route} → ${reply.status} ${JSON.stringify(reply.body)}`);
	return reply.body as T;
}

const roleId = (detail: ProjectDetail, name: string) => (detail.roles.find((role) => role.name === name) as Role).id;

/** A project with a Lead, a Developer, a QA and a Viewer, who joined through invites. */
async function team(): Promise<ProjectDetail> {
	const detail = await ok<ProjectDetail>('POST /forge/projects', {
		body: {name: 'Chronix BR', slug: 'chronix-br', key: 'CRXBRA', servers: [{code: 'BR', name: 'Brasil'}]},
	});
	for (const [user, role] of [
		[LEAD, 'Lead'],
		[DEV, 'Developer'],
		[QA, 'QA'],
		[VIEWER, 'Viewer'],
	] as const) {
		const invite = await ok<Invite>('POST /forge/projects/:project/invites', {
			params: {project: 'chronix-br'},
			body: {roles: [roleId(detail, role)]},
		});
		await ok('POST /forge/invites/:code', {as: user, params: {code: invite.code}});
	}
	return ok<ProjectDetail>('GET /forge/projects/:project', {params: {project: 'chronix-br'}});
}

const P = {project: 'chronix-br'};

describe('moving the first board into projects', () => {
	it('turns a board that had cards into the project Chronix and keeps its tables', () => {
		const dir = mkdtempSync(path.join(tmpdir(), 'forge-'));
		try {
			const file = path.join(dir, 'board.sqlite');
			const old = new DatabaseSync(file);
			old.exec(`
				CREATE TABLE migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL);
				INSERT INTO migrations VALUES ('0001_board', '2026-12-14');
				CREATE TABLE areas (name TEXT PRIMARY KEY, position INTEGER NOT NULL);
				INSERT INTO areas VALUES ('Eventos', 0), ('Baile', 1);
				CREATE TABLE cards (id TEXT PRIMARY KEY, title TEXT NOT NULL, area TEXT NOT NULL, stage TEXT NOT NULL,
					owner TEXT NOT NULL DEFAULT '', due TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '',
					details TEXT NOT NULL DEFAULT '{}', revision INTEGER NOT NULL DEFAULT 0, position REAL NOT NULL,
					archived INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, created_by TEXT NOT NULL,
					updated_at TEXT NOT NULL, updated_by TEXT NOT NULL);
				INSERT INTO cards VALUES ('c1', 'Palco', 'Baile', 'planned', 'Sav', '2026-12-20', 'montar',
					'{"priority":"high","tags":["palco"],"checklist":[{"text":"luzes","done":true}]}', 3, 1, 0, '2026-12-01', 'Savanna', '2026-12-02', 'Kali');
				INSERT INTO cards VALUES ('c2', 'Teste', 'Eventos', 'ideas', '', '', '', '{}', 1, 2, 1, '2026-12-03', 'Kali', '2026-12-03', 'Kali');
				CREATE TABLE notices (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, card_id TEXT NOT NULL, title TEXT NOT NULL,
					area TEXT NOT NULL, stage TEXT NOT NULL, actor TEXT NOT NULL, created_at TEXT NOT NULL);
				CREATE TABLE mcp_keys (discord_id TEXT PRIMARY KEY, key_hash TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL);
				CREATE TABLE discord_commands (id TEXT PRIMARY KEY, reply TEXT NOT NULL, created_at TEXT NOT NULL);
			`);
			old.close();
			const moved = new ForgeData(file, {notices: false});
			const actor = {userId: ADMIN, admin: true};
			const access = moved.projects.access('chronix', actor);
			expect(access.project).toMatchObject({name: 'Chronix', key: 'CRX', next_number: 3});
			expect(moved.projects.areas(access.project.id)).toEqual(['Eventos', 'Baile']);
			const card = moved.cards.card(access, 1);
			expect(card).toMatchObject({
				ref: 'CRX-1',
				title: 'Palco',
				stage: 'todo',
				area: 'Baile',
				priority: 'high',
				due: '2026-12-20',
				notes: 'montar\n\nResponsável: Sav',
				tags: ['palco'],
				checklist: [{text: 'luzes', done: true}],
				created_by: {global_name: 'Savanna'},
			});
			expect(() => moved.cards.card(access, 2)).toThrow(/archived/);
			expect(moved.store.db.prepare('SELECT COUNT(*) AS n FROM legacy_cards').get()).toEqual({n: 2});
			moved.close();
		} finally {
			rmSync(dir, {recursive: true, force: true});
		}
	});

	it('starts a new file with no projects', async () => {
		expect((await ok<ProjectsResponse>('GET /forge/projects')).projects).toEqual([]);
	});
});

describe('projects', () => {
	it('lets only Forge admins create one, and makes its creator its Lead', async () => {
		expect((await call('POST /forge/projects', {as: LEAD, body: {name: 'X', slug: 'x', key: 'XX'}})).status).toBe(403);
		const detail = await ok<ProjectDetail>('POST /forge/projects', {
			body: {name: 'Incantum', slug: 'incantum', key: 'INC'},
		});
		expect(detail.roles.map((role) => role.name)).toEqual(['Lead', 'Developer', 'Designer', 'QA', 'Viewer']);
		expect(detail.stages.map((stage) => stage.id)).toEqual([
			'backlog',
			'todo',
			'in_progress',
			'review',
			'done',
			'live',
		]);
		expect(detail.project.my_roles).toEqual([roleId(detail, 'Lead')]);
		expect((await call('POST /forge/projects', {body: {name: 'Y', slug: 'incantum', key: 'YY'}})).status).toBe(409);
		expect((await call('POST /forge/projects', {body: {name: 'Y', slug: 'Bad Slug', key: 'YY'}})).status).toBe(400);
		const me = await ok<ProjectsResponse>('GET /forge/projects');
		expect(me).toMatchObject({forge_admin: true, me: {id: ADMIN, global_name: 'Kali', discord: {name: 'kali#d'}}});
	});

	it('hides a project from people who aren’t members', async () => {
		await team();
		expect((await ok<ProjectsResponse>('GET /forge/projects', {as: STRANGER})).projects).toEqual([]);
		expect((await call('GET /forge/projects/:project/board', {as: STRANGER, params: P})).status).toBe(404);
		expect((await ok<ProjectsResponse>('GET /forge/projects', {as: VIEWER})).projects[0]).toMatchObject({
			slug: 'chronix-br',
			my_permissions: ['project.view', 'docs.read', 'cards.read'],
		});
	});

	it('needs project.settings to change the project, and keeps game servers cards use', async () => {
		await team();
		expect((await call('PATCH /forge/projects/:project', {as: DEV, params: P, body: {name: 'Nope'}})).status).toBe(403);
		await ok('POST /forge/projects/:project/cards', {as: DEV, params: P, body: {title: 'A', servers: ['BR']}});
		const refused = await call('PATCH /forge/projects/:project', {as: LEAD, params: P, body: {servers: []}});
		expect(refused).toMatchObject({status: 400, body: {message: expect.stringMatching(/Cards still use BR/)}});
		const renamed = await ok<ProjectDetail>('PATCH /forge/projects/:project', {
			as: LEAD,
			params: P,
			body: {name: 'Chronix Brasil', key: 'CRXB'},
		});
		expect(renamed.project).toMatchObject({name: 'Chronix Brasil', key: 'CRXB'});
		expect((await ok<BoardResponse>('GET /forge/projects/:project/board', {params: P})).cards[0]?.ref).toBe('CRXB-1');
	});
});

describe('roles and members', () => {
	it('never lets anyone hand out permissions they don’t hold', async () => {
		const detail = await team();
		const devRole = roleId(detail, 'Developer');
		await ok('PATCH /forge/projects/:project/roles/:role', {
			as: LEAD,
			params: {...P, role: devRole},
			body: {
				permissions: [
					...detail.roles.find((role) => role.id === devRole)!.permissions,
					'members.invite',
					'roles.manage',
				],
			},
		});
		// Now a Developer can manage roles and invite, but only within what they hold.
		const tooMuch = await call('POST /forge/projects/:project/roles', {
			as: DEV,
			params: P,
			body: {name: 'Boss', permissions: ['members.manage']},
		});
		expect(tooMuch.status).toBe(403);
		await ok('POST /forge/projects/:project/roles', {
			as: DEV,
			params: P,
			body: {name: 'Helper', color: '#123456', permissions: ['project.view', 'cards.read']},
		});
		const leadInvite = await call('POST /forge/projects/:project/invites', {
			as: DEV,
			params: P,
			body: {roles: [roleId(detail, 'Lead')]},
		});
		expect(leadInvite.status).toBe(403);
		expect(
			(
				await call('PATCH /forge/projects/:project/roles/:role', {
					as: DEV,
					params: {...P, role: roleId(detail, 'Lead')},
					body: {name: 'X'},
				})
			).status,
		).toBe(403);
	});

	it('changes members’ roles, but not those of someone who holds more', async () => {
		const detail = await team();
		const member = await ok<Member>('PATCH /forge/projects/:project/members/:user', {
			as: LEAD,
			params: {...P, user: QA},
			body: {roles: [roleId(detail, 'Developer')]},
		});
		expect(member).toMatchObject({person: {global_name: 'Quinn'}, roles: [roleId(detail, 'Developer')]});
		expect(
			(await call('DELETE /forge/projects/:project/members/:user', {as: DEV, params: {...P, user: LEAD}})).status,
		).toBe(403);
		expect(
			(await call('DELETE /forge/projects/:project/members/:user', {as: DEV, params: {...P, user: DEV}})).status,
		).toBe(204);
		const members = await ok<{members: Array<Member>}>('GET /forge/projects/:project/members', {as: VIEWER, params: P});
		expect(members.members.map((entry) => entry.person.id)).toEqual([ADMIN, LEAD, QA, VIEWER]);
	});

	it('always keeps someone who can manage members and roles', async () => {
		const detail = await team();
		await ok('DELETE /forge/projects/:project/members/:user', {as: LEAD, params: {...P, user: ADMIN}});
		const lastLead = await call('DELETE /forge/projects/:project/members/:user', {
			as: LEAD,
			params: {...P, user: LEAD},
		});
		expect(lastLead).toMatchObject({status: 400, body: {message: expect.stringMatching(/must keep/)}});
		const strip = await call('PATCH /forge/projects/:project/roles/:role', {
			as: LEAD,
			params: {...P, role: roleId(detail, 'Lead')},
			body: {permissions: ['project.view']},
		});
		expect(strip.status).toBe(400);
		expect(
			(
				await call('DELETE /forge/projects/:project/roles/:role', {
					as: LEAD,
					params: {...P, role: roleId(detail, 'Lead')},
				})
			).status,
		).toBe(400);
	});

	it('takes invites that expire, run out, or are revoked', async () => {
		const detail = await team();
		const invite = await ok<Invite>('POST /forge/projects/:project/invites', {
			as: LEAD,
			params: P,
			body: {roles: [roleId(detail, 'Viewer')], max_uses: 1, expires_in_days: 2},
		});
		expect(invite).toMatchObject({
			uses: 0,
			max_uses: 1,
			expires_at: '2026-12-16T12:00:00.000Z',
			created_by: {global_name: 'Lia'},
		});
		expect(
			await ok<InvitePreview>('GET /forge/invites/:code', {as: STRANGER, params: {code: invite.code}}),
		).toMatchObject({
			project: {name: 'Chronix BR'},
			roles: [{name: 'Viewer'}],
			already_member: false,
		});
		await ok('POST /forge/invites/:code', {as: STRANGER, params: {code: invite.code}});
		expect((await call('POST /forge/invites/:code', {as: DEV, params: {code: invite.code}})).status).toBe(404);
		const later = await ok<Invite>('POST /forge/projects/:project/invites', {
			as: LEAD,
			params: P,
			body: {roles: [roleId(detail, 'Viewer')], expires_in_days: 1},
		});
		now = new Date('2026-12-16T12:00:00Z');
		expect((await call('GET /forge/invites/:code', {as: STRANGER, params: {code: later.code}})).status).toBe(404);
		const third = await ok<Invite>('POST /forge/projects/:project/invites', {
			as: LEAD,
			params: P,
			body: {roles: [roleId(detail, 'Viewer')]},
		});
		await ok('DELETE /forge/projects/:project/invites/:code', {as: LEAD, params: {...P, code: third.code}});
		expect((await call('POST /forge/invites/:code', {as: STRANGER, params: {code: third.code}})).status).toBe(404);
		expect((await call('GET /forge/projects/:project/invites', {as: VIEWER, params: P})).status).toBe(403);
	});
});

describe('stages and areas', () => {
	it('adds, renames and removes stages, but not one that holds cards', async () => {
		await team();
		const detail = await ok<ProjectDetail>('GET /forge/projects/:project', {params: P});
		await ok('POST /forge/projects/:project/cards', {as: DEV, params: P, body: {title: 'A', stage: 'review'}});
		const stages = detail.stages
			.filter((stage) => stage.id !== 'live')
			.map((stage) => (stage.id === 'todo' ? {...stage, name: 'A fazer'} : stage));
		const next = await ok<ProjectDetail>('PUT /forge/projects/:project/stages', {
			as: LEAD,
			params: P,
			body: {stages: [...stages, {name: 'Em teste no servidor', closes: true}]},
		});
		expect(next.stages.map((stage) => `${stage.id}:${stage.name}`)).toEqual([
			'backlog:Backlog',
			'todo:A fazer',
			'in_progress:In progress',
			'review:Review',
			'done:Done',
			'em_teste_no_servidor:Em teste no servidor',
		]);
		const withoutReview = next.stages.filter((stage) => stage.id !== 'review');
		expect(
			(await call('PUT /forge/projects/:project/stages', {as: LEAD, params: P, body: {stages: withoutReview}})).status,
		).toBe(400);
		expect(
			(await call('PUT /forge/projects/:project/stages', {as: DEV, params: P, body: {stages: next.stages}})).status,
		).toBe(403);
	});

	it('adds areas and refuses to remove one in use', async () => {
		await team();
		await ok('POST /forge/projects/:project/areas', {as: LEAD, params: P, body: {name: 'Eventos'}});
		await ok('POST /forge/projects/:project/cards', {as: DEV, params: P, body: {title: 'A', area: 'Eventos'}});
		expect(
			(await call('DELETE /forge/projects/:project/areas/:area', {as: LEAD, params: {...P, area: 'Eventos'}})).status,
		).toBe(400);
		expect(
			(await call('POST /forge/projects/:project/cards', {as: DEV, params: P, body: {title: 'B', area: 'Nope'}}))
				.status,
		).toBe(400);
	});
});

describe('cards', () => {
	it('numbers cards, and checks who may create, edit, move and archive', async () => {
		await team();
		expect(
			(await call('POST /forge/projects/:project/cards', {as: VIEWER, params: P, body: {title: 'x'}})).status,
		).toBe(403);
		const card = await ok<Card>('POST /forge/projects/:project/cards', {
			as: QA,
			params: P,
			body: {
				title: 'Bug no baile',
				type: 'bug',
				priority: 'urgent',
				servers: ['BR'],
				assignee: DEV,
				checklist: [{text: 'reproduzir'}],
			},
		});
		expect(card).toMatchObject({
			number: 1,
			ref: 'CRXBRA-1',
			stage: 'backlog',
			type: 'bug',
			assignee: {id: DEV, global_name: 'Dan'},
			created_by: {id: QA},
			checklist: [{text: 'reproduzir', done: false}],
		});
		const other = await ok<Card>('POST /forge/projects/:project/cards', {as: DEV, params: P, body: {title: 'Feature'}});
		expect(other.number).toBe(2);
		// QA edits their own card, not someone else's.
		await ok('PATCH /forge/projects/:project/cards/:number', {
			as: QA,
			params: {...P, number: '1'},
			body: {revision: 0, title: 'Bug no baile (BR)'},
		});
		expect(
			(
				await call('PATCH /forge/projects/:project/cards/:number', {
					as: QA,
					params: {...P, number: '2'},
					body: {revision: 0, title: 'x'},
				})
			).status,
		).toBe(403);
		// The viewer reads but can't move; a stale revision is refused.
		expect(
			(
				await call('POST /forge/projects/:project/cards/:number/move', {
					as: VIEWER,
					params: {...P, number: '1'},
					body: {stage: 'todo'},
				})
			).status,
		).toBe(403);
		expect(
			(
				await call('PATCH /forge/projects/:project/cards/:number', {
					as: DEV,
					params: {...P, number: '1'},
					body: {revision: 0, title: 'y'},
				})
			).status,
		).toBe(409);
		expect(
			(await call('DELETE /forge/projects/:project/cards/:number', {as: QA, params: {...P, number: '2'}})).status,
		).toBe(403);
		expect(
			(await call('DELETE /forge/projects/:project/cards/:number', {as: DEV, params: {...P, number: 'CRXBRA-2'}}))
				.status,
		).toBe(204);
		expect(
			(await ok<BoardResponse>('GET /forge/projects/:project/board', {as: VIEWER, params: P})).cards.map(
				(entry) => entry.ref,
			),
		).toEqual(['CRXBRA-1']);
	});

	it('places a moved card above another, or at the end', async () => {
		await team();
		for (const title of ['A', 'B', 'C'])
			await ok('POST /forge/projects/:project/cards', {as: DEV, params: P, body: {title, stage: 'todo'}});
		await ok('POST /forge/projects/:project/cards/:number/move', {
			as: DEV,
			params: {...P, number: '3'},
			body: {stage: 'todo', before: 1},
		});
		await ok('POST /forge/projects/:project/cards/:number/move', {
			as: DEV,
			params: {...P, number: '1'},
			body: {stage: 'todo', before: 2},
		});
		const board = await ok<BoardResponse>('GET /forge/projects/:project/board', {params: P});
		expect(board.cards.map((card) => card.title)).toEqual(['C', 'A', 'B']);
		expect(
			(
				await call('POST /forge/projects/:project/cards/:number/move', {
					as: DEV,
					params: {...P, number: '1'},
					body: {stage: 'review', before: 2},
				})
			).status,
		).toBe(400);
	});

	it('links parents without loops, and only assigns members', async () => {
		await team();
		await ok('POST /forge/projects/:project/cards', {as: DEV, params: P, body: {title: 'Epic'}});
		await ok('POST /forge/projects/:project/cards', {as: DEV, params: P, body: {title: 'Part', parent: 1}});
		const epic = await ok<Card>('GET /forge/projects/:project/cards/:number', {params: {...P, number: '1'}});
		expect(epic.children).toEqual([{number: 2, ref: 'CRXBRA-2', title: 'Part', stage: 'backlog'}]);
		const loop = await call('PATCH /forge/projects/:project/cards/:number', {
			as: DEV,
			params: {...P, number: '1'},
			body: {revision: 0, parent: 2},
		});
		expect(loop.status).toBe(400);
		const outsider = await call('PATCH /forge/projects/:project/cards/:number', {
			as: DEV,
			params: {...P, number: '1'},
			body: {revision: 0, assignee: STRANGER},
		});
		expect(outsider.status).toBe(400);
	});

	it('needs cards.move to change the stage while editing', async () => {
		const detail = await team();
		await ok('PATCH /forge/projects/:project/roles/:role', {
			as: LEAD,
			params: {...P, role: roleId(detail, 'QA')},
			body: {permissions: ['project.view', 'cards.read', 'cards.create', 'cards.edit_own']},
		});
		await ok('POST /forge/projects/:project/cards', {as: QA, params: P, body: {title: 'Mine'}});
		expect(
			(
				await call('PATCH /forge/projects/:project/cards/:number', {
					as: QA,
					params: {...P, number: '1'},
					body: {revision: 0, stage: 'done'},
				})
			).status,
		).toBe(403);
	});

	it('takes comments, which their author or a manager can delete', async () => {
		await team();
		await ok('POST /forge/projects/:project/cards', {as: DEV, params: P, body: {title: 'A'}});
		const comment = await ok<{id: string}>('POST /forge/projects/:project/cards/:number/comments', {
			as: QA,
			params: {...P, number: '1'},
			body: {body: 'Testado no BR'},
		});
		expect(
			(
				await call('POST /forge/projects/:project/cards/:number/comments', {
					as: VIEWER,
					params: {...P, number: '1'},
					body: {body: 'x'},
				})
			).status,
		).toBe(403);
		expect(
			(await call('DELETE /forge/projects/:project/comments/:id', {as: DEV, params: {...P, id: comment.id}})).status,
		).toBe(403);
		const card = await ok<Card>('GET /forge/projects/:project/cards/:number', {params: {...P, number: '1'}});
		expect(card.comments).toMatchObject([{body: 'Testado no BR', author: {global_name: 'Quinn'}}]);
		expect(
			(await call('DELETE /forge/projects/:project/comments/:id', {as: LEAD, params: {...P, id: comment.id}})).status,
		).toBe(204);
		expect((await ok<BoardResponse>('GET /forge/projects/:project/board', {params: P})).cards[0]?.comments).toBe(0);
	});

	it('lists a person’s open cards across projects', async () => {
		await team();
		await ok('POST /forge/projects/:project/cards', {as: DEV, params: P, body: {title: 'Open', assignee: DEV}});
		await ok('POST /forge/projects/:project/cards', {
			as: DEV,
			params: P,
			body: {title: 'Done', assignee: DEV, stage: 'done'},
		});
		await ok('POST /forge/projects/:project/cards', {as: DEV, params: P, body: {title: 'Not mine', assignee: QA}});
		const tasks = await ok<{cards: Array<{title: string; project: {slug: string}}>}>('GET /forge/my-tasks', {as: DEV});
		expect(tasks.cards).toMatchObject([{title: 'Open', stage_name: 'Backlog', project: {slug: 'chronix-br'}}]);
	});

	it('keeps an activity list for leads', async () => {
		await team();
		await ok('POST /forge/projects/:project/cards', {as: DEV, params: P, body: {title: 'A'}});
		await ok('POST /forge/projects/:project/cards/:number/move', {
			as: DEV,
			params: {...P, number: '1'},
			body: {stage: 'todo'},
		});
		const {entries} = await ok<{entries: Array<{action: string; target: string; actor: {global_name: string}}>}>(
			'GET /forge/projects/:project/activity',
			{as: LEAD, params: P},
		);
		expect(entries.slice(0, 2)).toMatchObject([
			{action: 'card.move', target: 'CRXBRA-1 A', actor: {global_name: 'Dan'}},
			{action: 'card.create', target: 'CRXBRA-1 A'},
		]);
		expect((await call('GET /forge/projects/:project/activity', {as: DEV, params: P})).status).toBe(403);
	});
});

describe('the routes', () => {
	it('need a signed-in user, and answer 503 when projects aren’t set up', async () => {
		expect((await call('GET /forge/projects', {as: null})).status).toBe(401);
		deps = {panel, discordProvider: 'discord', projects: null};
		expect((await call('GET /forge/projects')).status).toBe(503);
	});

	it('make, show and remove a person’s MCP key', async () => {
		expect(await ok('GET /forge/mcp-key', {as: DEV})).toEqual({
			exists: false,
			created_at: null,
			endpoint: 'https://hub.example/api/v1/forge/mcp',
		});
		const made = await ok<{key: string}>('POST /forge/mcp-key', {as: DEV});
		expect(data.mcpKeyOwner(hashMcpKey(made.key))).toBe(DEV);
		expect(await call('DELETE /forge/mcp-key', {as: DEV})).toEqual({status: 204});
		expect(data.mcpKeyOwner(hashMcpKey(made.key))).toBeNull();
	});
});

describe('the MCP endpoint', () => {
	const rpc = (body: unknown, key?: string) =>
		call('POST /forge/mcp', {as: null, body, headers: key ? {'x-forge-key': key} : {}});
	const tool = async (key: string, name: string, args: Record<string, unknown>) => {
		const reply = (await rpc({jsonrpc: '2.0', id: 9, method: 'tools/call', params: {name, arguments: args}}, key))
			.body as {
			result: {isError?: boolean; content: Array<{text: string}>};
		};
		return {
			error: reply.result.isError === true,
			value: reply.result.isError ? reply.result.content[0]!.text : JSON.parse(reply.result.content[0]!.text),
		};
	};

	it('refuses calls without a known key', async () => {
		expect(await rpc({jsonrpc: '2.0', id: 1, method: 'tools/list'})).toMatchObject({status: 403});
		expect(await rpc({jsonrpc: '2.0', id: 1, method: 'tools/list'}, newMcpKey())).toMatchObject({status: 403});
	});

	it('works in the projects where the key’s owner holds mcp.use', async () => {
		await team();
		const key = newMcpKey();
		data.setMcpKey(DEV, hashMcpKey(key));
		const init = await rpc({jsonrpc: '2.0', id: 1, method: 'initialize', params: {protocolVersion: '2025-03-26'}}, key);
		expect(init.body).toMatchObject({result: {protocolVersion: '2025-03-26', serverInfo: {name: 'forge'}}});
		expect(await rpc({jsonrpc: '2.0', method: 'notifications/initialized'}, key)).toEqual({status: 202});
		const tools = (await rpc({jsonrpc: '2.0', id: 2, method: 'tools/list'}, key)).body as {
			result: {tools: Array<{name: string}>};
		};
		expect(tools.result.tools.map((entry) => entry.name)).toEqual([
			'projects_list',
			'cards_list',
			'cards_read',
			'cards_create',
			'cards_update',
			'cards_move',
			'cards_comment',
			'cards_archive',
			'my_tasks',
		]);
		expect((await tool(key, 'projects_list', {})).value).toMatchObject([{slug: 'chronix-br', key: 'CRXBRA'}]);
		const created = await tool(key, 'cards_create', {project: 'chronix-br', title: 'Pela IA', tags: ['ia']});
		expect(created.value).toMatchObject({ref: 'CRXBRA-1', created_by: {id: DEV}});
		const updated = await tool(key, 'cards_update', {
			project: 'chronix-br',
			card: 'CRXBRA-1',
			revision: 0,
			priority: 'high',
		});
		expect(updated.value).toMatchObject({priority: 'high', tags: ['ia']});
		expect((await tool(key, 'cards_create', {project: 'nope', title: 'x'})).error).toBe(true);
		// A Viewer's role has no mcp.use.
		const viewerKey = newMcpKey();
		data.setMcpKey(VIEWER, hashMcpKey(viewerKey));
		const refused = await tool(viewerKey, 'cards_list', {project: 'chronix-br'});
		expect(refused).toMatchObject({error: true, value: expect.stringMatching(/Claude or Codex/)});
	});
});

describe('the Discord /card command', () => {
	const {publicKey, privateKey} = generateKeyPairSync('ed25519');
	const publicHex = (publicKey.export({format: 'der', type: 'spki'}) as Buffer).subarray(12).toString('hex');
	const APP = '1300000000000000001';
	const GUILD = '1300000000000000002';
	const discordOf = (user: string) => `9${user.slice(1)}`;

	function signed(payload: unknown, timestamp = String(Math.floor(Date.now() / 1000))) {
		const raw = Buffer.from(JSON.stringify(payload));
		const signature = sign(null, Buffer.concat([Buffer.from(timestamp), raw]), privateKey).toString('hex');
		return {
			as: null,
			raw_body: raw.toString('base64'),
			headers: {'x-signature-ed25519': signature, 'x-signature-timestamp': timestamp},
		};
	}

	beforeEach(() => {
		projects.discord = {config: {applicationId: APP, guildId: GUILD, publicKey: publicHex}, key: publicKey};
	});

	const command = (
		id: string,
		discordId: string,
		options: Array<{name: string; value: string; focused?: boolean}>,
		type = 2,
	) => ({
		id,
		type,
		application_id: APP,
		guild_id: GUILD,
		locale: 'pt-BR',
		member: {user: {id: discordId}},
		data: {name: DISCORD_COMMAND.name, options},
	});

	it('answers Discord’s ping and refuses a bad signature', async () => {
		expect((await call('POST /forge/discord/interactions', signed({type: 1}))).body).toEqual({type: 1});
		const forged = signed({type: 1});
		forged.headers['x-signature-ed25519'] = 'ab'.repeat(64);
		expect((await call('POST /forge/discord/interactions', forged)).status).toBe(401);
		expect((await call('POST /forge/discord/interactions', signed({type: 1}, '1000'))).status).toBe(401);
	});

	it('adds a card, once, as the Forge HUB user who linked that Discord account', async () => {
		await team();
		const options = [
			{name: 'project', value: 'chronix-br'},
			{name: 'title', value: 'Revisar evento'},
		];
		const first = await call('POST /forge/discord/interactions', signed(command('900', discordOf(DEV), options)));
		expect(first.body).toMatchObject({
			type: 4,
			data: {content: 'CRXBRA-1 criado em Chronix BR · Backlog: Revisar evento', flags: 64},
		});
		await call('POST /forge/discord/interactions', signed(command('900', discordOf(DEV), options)));
		expect((await ok<BoardResponse>('GET /forge/projects/:project/board', {params: P})).cards).toHaveLength(1);
		const viewer = await call('POST /forge/discord/interactions', signed(command('901', discordOf(VIEWER), options)));
		expect((viewer.body as {data: {content: string}}).data.content).toMatch(/don’t allow/);
		const unknown = await call(
			'POST /forge/discord/interactions',
			signed(command('902', '111111111111111111', options)),
		);
		expect((unknown.body as {data: {content: string}}).data.content).toMatch(/Vincule/);
	});

	it('autocompletes projects, then that project’s areas', async () => {
		await team();
		await ok('POST /forge/projects/:project/areas', {as: LEAD, params: P, body: {name: 'Desenvolvimento'}});
		const projectsReply = await call(
			'POST /forge/discord/interactions',
			signed(command('903', discordOf(DEV), [{name: 'project', value: 'chro', focused: true}], 4)),
		);
		expect(projectsReply.body).toEqual({type: 8, data: {choices: [{name: 'Chronix BR', value: 'chronix-br'}]}});
		const areas = await call(
			'POST /forge/discord/interactions',
			signed(
				command(
					'904',
					discordOf(DEV),
					[
						{name: 'project', value: 'chronix-br'},
						{name: 'area', value: 'dEs', focused: true},
					],
					4,
				),
			),
		);
		expect(areas.body).toEqual({type: 8, data: {choices: [{name: 'Desenvolvimento', value: 'Desenvolvimento'}]}});
	});
});

describe('channel notices', () => {
	it('posts the oldest notice, drops it, and waits longer after a failure', async () => {
		await team();
		await ok('POST /forge/projects/:project/areas', {as: LEAD, params: P, body: {name: 'Eventos'}});
		await ok('POST /forge/projects/:project/cards', {as: DEV, params: P, body: {title: 'A', area: 'Eventos'}});
		let clock = 0;
		const remote = vi
			.fn<typeof fetch>()
			.mockResolvedValueOnce(new Response('busy', {status: 503}))
			.mockResolvedValueOnce(new Response(null, {status: 204}));
		const sender = new NoticeSender({
			cards: data.cards,
			webhookUrl: 'https://hub.example/api/webhooks/1/abc',
			origin: 'https://hub.example',
			remote,
			now: () => clock,
		});
		await sender.tick();
		expect(data.cards.nextNotice()).not.toBeNull();
		await sender.tick();
		expect(remote).toHaveBeenCalledTimes(1);
		clock = 5000;
		await sender.tick();
		expect(data.cards.nextNotice()).toBeNull();
		const sent = JSON.parse(String(remote.mock.calls[1]![1]!.body)) as {content: string; allowed_mentions: unknown};
		expect(sent.content).toBe(
			'**Novo cartão** · CRXBRA-1 A\nChronix BR · Eventos · Backlog · Dan\nhttps://hub.example/channels/@forge/p/chronix-br',
		);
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

describe('settings', () => {
	it('turns projects on with FORGE_BOARD_DB, needs the public origin, and reads the Forge admins', () => {
		expect(loadConfig({}).board).toBeNull();
		expect(() => loadConfig({FORGE_BOARD_DB: '/var/lib/forge-bridge/board.sqlite'})).toThrow(/FORGE_PUBLIC_ORIGIN/);
		expect(
			loadConfig({
				FORGE_BOARD_DB: '/b.sqlite',
				FORGE_PUBLIC_ORIGIN: 'https://hub.example/',
				FORGE_ADMIN_USERS: ` ${ADMIN}, ${LEAD} `,
			}).board,
		).toEqual({
			database: '/b.sqlite',
			admins: [ADMIN, LEAD],
			publicOrigin: 'https://hub.example',
			webhookUrl: null,
			discord: null,
		});
		expect(() =>
			loadConfig({FORGE_BOARD_DB: '/b.sqlite', FORGE_PUBLIC_ORIGIN: 'https://hub.example', FORGE_ADMIN_USERS: 'kali'}),
		).toThrow(/user ids/);
		expect(() =>
			loadConfig({
				FORGE_BOARD_DB: '/b.sqlite',
				FORGE_PUBLIC_ORIGIN: 'https://hub.example',
				FORGE_DISCORD_GUILD_ID: '1',
			}),
		).toThrow(/all of/);
	});
});

describe('linking a project to a server', () => {
	const guild = (permissions: bigint, owner = '1500000000000000000'): ForwardedGuild => ({
		id: '1600000000000000001',
		name: 'Chronix BR',
		icon: null,
		owner_id: owner,
		permissions: permissions.toString(),
	});
	const link = (as: string, forwarded: ForwardedGuild | undefined) =>
		call('PUT /forge/projects/:project/server/:guild', {
			as,
			params: {...P, guild: '1600000000000000001'},
			guild: forwarded,
		});

	it('needs project.settings here and Manage Server, Administrator or ownership there', async () => {
		await team();
		expect((await link(LEAD, guild(0n))).status).toBe(403);
		expect((await link(DEV, guild(1n << 5n))).status).toBe(403);
		expect((await link(LEAD, undefined)).status).toBe(404);
		const linked = await link(LEAD, guild(1n << 5n));
		expect((linked.body as ProjectDetail).project.guild_id).toBe('1600000000000000001');
		expect((await link(LEAD, guild(1n << 3n))).status).toBe(200);
		expect((await link(LEAD, guild(0n, LEAD))).status).toBe(200);
		const seen = await ok<ProjectsResponse>('GET /forge/projects', {as: VIEWER});
		expect(seen.projects[0]?.guild_id).toBe('1600000000000000001');
	});

	it('unlinks, and logs both', async () => {
		await team();
		await link(LEAD, guild(1n << 5n));
		expect((await call('DELETE /forge/projects/:project/server', {as: DEV, params: P})).status).toBe(403);
		const unlinked = await ok<ProjectDetail>('DELETE /forge/projects/:project/server', {as: LEAD, params: P});
		expect(unlinked.project.guild_id).toBeNull();
		const activity = await ok<{entries: Array<{action: string}>}>('GET /forge/projects/:project/activity', {
			params: P,
		});
		expect(activity.entries.slice(0, 2).map((entry) => entry.action)).toEqual([
			'project.unlink_server',
			'project.link_server',
		]);
	});
});
