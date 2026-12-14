// SPDX-License-Identifier: AGPL-3.0-or-later

// Projects, their people, roles and invites, and who may do what. Every method that changes something takes the
// acting person's Access and checks it here, so the app, MCP and Discord all go through the same rules.

import {randomBytes, randomUUID} from 'node:crypto';
import type {ForwardedGuild} from '../Protocol';
import type {Database} from './Database';
import {seedProject} from './Database';
import {KEEPER, stageIdFrom, unionOf, within} from './Permissions';
import {
	type ActivityEntry,
	type GameServer,
	type Invite,
	type InvitePreview,
	type Member,
	PERMISSIONS,
	type Permission,
	type Person,
	type ProjectDetail,
	type ProjectSummary,
	type Role,
	type Stage,
} from './ProjectTypes';
import {
	color,
	gameServers,
	invalid,
	LIMITS,
	list,
	need,
	notAllowed,
	notFound,
	positiveInteger,
	projectKey,
	Refusal,
	permissions as readPermissions,
	slug as readSlug,
	record,
	requiredText,
	text,
} from './Validate';

/** Who is asking. */
export interface Actor {
	userId: string;
	/** A Forge admin (FORGE_ADMIN_USERS): creates projects, holds every permission everywhere. */
	admin: boolean;
}

export interface ProjectRow {
	id: string;
	slug: string;
	name: string;
	key: string;
	color: string;
	guild_id: string | null;
	next_number: number;
	created_at: string;
}

/** A person acting in one project, with what they may do there. */
export interface Access {
	project: ProjectRow;
	actor: Actor;
	permissions: Array<Permission>;
	member: boolean;
}

export interface SeenUser {
	id: string;
	username?: string | null;
	global_name?: string | null;
	avatar?: string | null;
	discord?: {id: string; name: string} | null;
}

interface PersonRow {
	id: string;
	username: string | null;
	global_name: string | null;
	avatar: string | null;
	discord_id: string | null;
	discord_name: string | null;
}

interface RoleRow {
	id: string;
	project_id: string;
	name: string;
	color: string;
	permissions: string;
	position: number;
}

const INVITE_CODE_BYTES = 9;

/** Fluxer's permission bits (packages/constants ChannelConstants Permissions). */
const ADMINISTRATOR = 1n << 3n;
const MANAGE_GUILD = 1n << 5n;

export class Projects {
	constructor(readonly store: Database) {}

	private get db() {
		return this.store.db;
	}

	// People ---------------------------------------------------------------------------------------------------------

	/** Keeps the person's name, avatar and Discord link as Fluxer last sent them. */
	see(user: SeenUser): void {
		const old = this.db.prepare('SELECT * FROM people WHERE id = ?').get(user.id) as PersonRow | undefined;
		const next = {
			username: user.username ?? old?.username ?? null,
			global_name: user.global_name === undefined ? (old?.global_name ?? null) : user.global_name,
			avatar: user.avatar === undefined ? (old?.avatar ?? null) : user.avatar,
			discord_id: user.discord === undefined ? (old?.discord_id ?? null) : (user.discord?.id ?? null),
			discord_name: user.discord === undefined ? (old?.discord_name ?? null) : (user.discord?.name ?? null),
		};
		if (
			old &&
			old.username === next.username &&
			old.global_name === next.global_name &&
			old.avatar === next.avatar &&
			old.discord_id === next.discord_id &&
			old.discord_name === next.discord_name
		) {
			return;
		}
		this.db
			.prepare(
				`INSERT INTO people (id, username, global_name, avatar, discord_id, discord_name, seen_at) VALUES (?, ?, ?, ?, ?, ?, ?)
					ON CONFLICT (id) DO UPDATE SET username = excluded.username, global_name = excluded.global_name,
					avatar = excluded.avatar, discord_id = excluded.discord_id, discord_name = excluded.discord_name,
					seen_at = excluded.seen_at`,
			)
			.run(
				user.id,
				next.username,
				next.global_name,
				next.avatar,
				next.discord_id,
				next.discord_name,
				this.store.stamp(),
			);
	}

	person(id: string): Person {
		if (id.startsWith('legacy:')) {
			return {id: '', username: null, global_name: id.slice('legacy:'.length) || null, avatar: null, discord: null};
		}
		const row = this.db.prepare('SELECT * FROM people WHERE id = ?').get(id) as PersonRow | undefined;
		return {
			id,
			username: row?.username ?? null,
			global_name: row?.global_name ?? null,
			avatar: row?.avatar ?? null,
			discord: row?.discord_id ? {id: row.discord_id, name: row.discord_name ?? ''} : null,
		};
	}

	/** A short name for notices and the activity list. */
	nameOf(id: string): string {
		const person = this.person(id);
		return person.global_name ?? person.username ?? person.discord?.name ?? 'Someone';
	}

	/** The Forge HUB user who linked this Discord account, if any. */
	userByDiscord(discordId: string): string | null {
		const row = this.db
			.prepare('SELECT id FROM people WHERE discord_id = ? ORDER BY seen_at DESC LIMIT 1')
			.get(discordId) as {id: string} | undefined;
		return row?.id ?? null;
	}

	// Access ---------------------------------------------------------------------------------------------------------

	private roleRows(projectId: string): Array<RoleRow> {
		return this.db
			.prepare('SELECT * FROM roles WHERE project_id = ? ORDER BY position, rowid')
			.all(projectId) as unknown as Array<RoleRow>;
	}

	private rolePermissions(row: RoleRow): Array<Permission> {
		try {
			const parsed = JSON.parse(row.permissions) as Array<string>;
			return PERMISSIONS.filter((permission) => parsed.includes(permission));
		} catch {
			return [];
		}
	}

	memberRoleIds(projectId: string, userId: string): Array<string> {
		return (
			this.db
				.prepare(
					`SELECT mr.role_id FROM member_roles mr JOIN roles r ON r.id = mr.role_id
						WHERE mr.project_id = ? AND mr.user_id = ? ORDER BY r.position`,
				)
				.all(projectId, userId) as Array<{role_id: string}>
		).map((row) => row.role_id);
	}

	isMember(projectId: string, userId: string): boolean {
		return (
			this.db.prepare('SELECT 1 FROM members WHERE project_id = ? AND user_id = ?').get(projectId, userId) !== undefined
		);
	}

	/** The permissions a member holds through these roles. */
	private permissionsOfRoles(projectId: string, roleIds: ReadonlyArray<string>): Array<Permission> {
		const rows = this.roleRows(projectId).filter((row) => roleIds.includes(row.id));
		return unionOf(rows.map((row) => this.rolePermissions(row)));
	}

	private memberPermissions(projectId: string, userId: string): Array<Permission> {
		return this.permissionsOfRoles(projectId, this.memberRoleIds(projectId, userId));
	}

	private projectRow(where: 'id' | 'slug', value: string): ProjectRow | null {
		return (
			(this.db.prepare(`SELECT * FROM projects WHERE ${where} = ? AND archived = 0`).get(value) as
				| ProjectRow
				| undefined) ?? null
		);
	}

	/** The project by slug as this person sees it; a project they can't see doesn't exist for them. */
	access(slug: string, actor: Actor): Access {
		const project = this.projectRow('slug', slug);
		if (project) {
			const access = this.accessTo(project, actor);
			if (access.permissions.includes('project.view')) return access;
		}
		throw notFound('This project doesn’t exist, or you aren’t a member.');
	}

	accessTo(project: ProjectRow, actor: Actor): Access {
		const member = this.isMember(project.id, actor.userId);
		const permissions = actor.admin ? [...PERMISSIONS] : member ? this.memberPermissions(project.id, actor.userId) : [];
		return {project, actor, permissions, member};
	}

	/** Refuses unless the person holds every one of these permissions here. */
	require(access: Access, ...wanted: Array<Permission>): void {
		if (!within(wanted, access.permissions)) throw notAllowed();
	}

	// Projects -------------------------------------------------------------------------------------------------------

	private summary(access: Access): ProjectSummary {
		const {project} = access;
		const members = this.db.prepare('SELECT COUNT(*) AS n FROM members WHERE project_id = ?').get(project.id) as {
			n: number;
		};
		return {
			id: project.id,
			slug: project.slug,
			name: project.name,
			key: project.key,
			color: project.color,
			guild_id: project.guild_id,
			members: members.n,
			my_permissions: access.permissions,
			my_roles: this.memberRoleIds(project.id, access.actor.userId),
		};
	}

	list(actor: Actor): Array<ProjectSummary> {
		return this.accessAll(actor).map((access) => this.summary(access));
	}

	/** Every project this person can see, as they see it. */
	accessAll(actor: Actor): Array<Access> {
		const rows = (actor.admin
			? this.db.prepare('SELECT * FROM projects WHERE archived = 0 ORDER BY name COLLATE NOCASE').all()
			: this.db
					.prepare(
						`SELECT p.* FROM projects p JOIN members m ON m.project_id = p.id
								WHERE m.user_id = ? AND p.archived = 0 ORDER BY p.name COLLATE NOCASE`,
					)
					.all(actor.userId)) as unknown as Array<ProjectRow>;
		return rows.map((row) => this.accessTo(row, actor)).filter((access) => access.permissions.includes('project.view'));
	}

	stages(projectId: string): Array<Stage> {
		return (
			this.db
				.prepare('SELECT id, name, closes FROM project_stages WHERE project_id = ? ORDER BY position')
				.all(projectId) as Array<{
				id: string;
				name: string;
				closes: number;
			}>
		).map((row) => ({id: row.id, name: row.name, closes: row.closes === 1}));
	}

	areas(projectId: string): Array<string> {
		return (
			this.db
				.prepare('SELECT name FROM project_areas WHERE project_id = ? ORDER BY position, rowid')
				.all(projectId) as Array<{
				name: string;
			}>
		).map((row) => row.name);
	}

	servers(projectId: string): Array<GameServer> {
		return this.db
			.prepare('SELECT code, name FROM project_servers WHERE project_id = ? ORDER BY position')
			.all(projectId) as unknown as Array<GameServer>;
	}

	roles(projectId: string): Array<Role> {
		const counts = new Map(
			(
				this.db
					.prepare('SELECT role_id, COUNT(*) AS n FROM member_roles WHERE project_id = ? GROUP BY role_id')
					.all(projectId) as Array<{
					role_id: string;
					n: number;
				}>
			).map((row) => [row.role_id, row.n]),
		);
		return this.roleRows(projectId).map((row) => ({
			id: row.id,
			name: row.name,
			color: row.color,
			permissions: this.rolePermissions(row),
			position: row.position,
			members: counts.get(row.id) ?? 0,
		}));
	}

	detail(access: Access): ProjectDetail {
		const fresh = this.projectRow('id', access.project.id) ?? access.project;
		const current = this.accessTo(fresh, access.actor);
		return {
			project: {...this.summary(current), created_at: fresh.created_at},
			stages: this.stages(fresh.id),
			areas: this.areas(fresh.id),
			servers: this.servers(fresh.id),
			roles: this.roles(fresh.id),
		};
	}

	private checkUnique(field: 'slug' | 'key', value: string, exceptId: string | null): void {
		const row = this.db.prepare(`SELECT id FROM projects WHERE ${field} = ?`).get(value) as {id: string} | undefined;
		if (row && row.id !== exceptId) {
			throw new Refusal(
				409,
				'conflict',
				field === 'slug' ? 'Another project uses that address name.' : 'Another project uses that card key.',
			);
		}
	}

	private writeServers(projectId: string, servers: Array<GameServer>): void {
		this.db.prepare('DELETE FROM project_servers WHERE project_id = ?').run(projectId);
		const insert = this.db.prepare(
			'INSERT INTO project_servers (project_id, code, name, position) VALUES (?, ?, ?, ?)',
		);
		servers.forEach((server, index) => insert.run(projectId, server.code, server.name, index));
	}

	create(input: Record<string, unknown>, actor: Actor): ProjectDetail {
		if (!actor.admin) throw notAllowed('Only Forge admins create projects.');
		const name = requiredText(input.name, LIMITS.projectName, 'The name');
		const slug = readSlug(input.slug);
		const key = projectKey(input.key);
		const projectColor = color(input.color, '#fc5d19');
		const servers = gameServers(input.servers);
		return this.store.transaction(() => {
			this.checkUnique('slug', slug, null);
			this.checkUnique('key', key, null);
			const id = randomUUID();
			const now = this.store.stamp();
			this.db
				.prepare(
					'INSERT INTO projects (id, slug, name, key, color, created_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
				)
				.run(id, slug, name, key, projectColor, now, actor.userId);
			const {leadRoleId} = seedProject(this.db, id);
			this.writeServers(id, servers);
			this.db
				.prepare('INSERT INTO members (project_id, user_id, joined_at) VALUES (?, ?, ?)')
				.run(id, actor.userId, now);
			this.db
				.prepare('INSERT INTO member_roles (project_id, user_id, role_id) VALUES (?, ?, ?)')
				.run(id, actor.userId, leadRoleId);
			this.log(id, actor.userId, 'project.create', name);
			const project = this.projectRow('id', id) as ProjectRow;
			return this.detail(this.accessTo(project, actor));
		});
	}

	update(access: Access, input: Record<string, unknown>): ProjectDetail {
		this.require(access, 'project.settings');
		const {project} = access;
		const name = input.name === undefined ? project.name : requiredText(input.name, LIMITS.projectName, 'The name');
		const slug = input.slug === undefined ? project.slug : readSlug(input.slug);
		const key = input.key === undefined ? project.key : projectKey(input.key);
		const projectColor = input.color === undefined ? project.color : color(input.color, project.color);
		const servers = input.servers === undefined ? null : gameServers(input.servers);
		return this.store.transaction(() => {
			this.checkUnique('slug', slug, project.id);
			this.checkUnique('key', key, project.id);
			if (servers) {
				const kept = new Set(servers.map((server) => server.code));
				const used = this.db
					.prepare(
						'SELECT DISTINCT j.value AS code FROM project_cards c, json_each(c.servers) j WHERE c.project_id = ? AND c.archived = 0',
					)
					.all(project.id) as Array<{code: string}>;
				const missing = used.map((row) => row.code).filter((code) => !kept.has(code));
				if (missing.length > 0) throw invalid(`Cards still use ${missing.join(', ')}. Take it off those cards first.`);
				this.writeServers(project.id, servers);
			}
			this.db
				.prepare('UPDATE projects SET name = ?, slug = ?, key = ?, color = ? WHERE id = ?')
				.run(name, slug, key, projectColor, project.id);
			this.log(project.id, access.actor.userId, 'project.update', name, {
				...(name !== project.name ? {name: [project.name, name]} : {}),
				...(slug !== project.slug ? {slug: [project.slug, slug]} : {}),
				...(key !== project.key ? {key: [project.key, key]} : {}),
				...(servers ? {servers: servers.map((server) => server.code)} : {}),
			});
			return this.detail(access);
		});
	}

	// Board layout ---------------------------------------------------------------------------------------------------

	setStages(access: Access, input: Record<string, unknown>): ProjectDetail {
		this.require(access, 'board.configure');
		const projectId = access.project.id;
		const old = this.stages(projectId);
		const oldIds = new Set(old.map((stage) => stage.id));
		const entries = list(input.stages, LIMITS.stages, 'Stages', (entry) => {
			const stage = record(entry, 'A stage');
			const id = stage.id === undefined || stage.id === null ? null : text(stage.id, 40, 'A stage id');
			if (id !== null) need(oldIds.has(id), 'A stage was changed by someone else. Reload and try again.');
			need(stage.closes === undefined || typeof stage.closes === 'boolean', 'A stage closes cards or not.');
			return {id, name: requiredText(stage.name, LIMITS.stageName, 'A stage name'), closes: stage.closes === true};
		});
		need(entries.length > 0, 'A board needs at least one stage.');
		const keptIds = entries.map((entry) => entry.id).filter((id): id is string => id !== null);
		need(new Set(keptIds).size === keptIds.length, 'A stage appears twice.');
		return this.store.transaction(() => {
			for (const stage of old) {
				if (keptIds.includes(stage.id)) continue;
				const used = this.db
					.prepare('SELECT COUNT(*) AS n FROM project_cards WHERE project_id = ? AND stage = ? AND archived = 0')
					.get(projectId, stage.id) as {n: number};
				if (used.n > 0) throw invalid(`“${stage.name}” still holds ${used.n} card(s). Move them before removing it.`);
			}
			const taken = new Set(keptIds);
			const final = entries.map((entry) => {
				const id = entry.id ?? stageIdFrom(entry.name, new Set([...taken, ...oldIds]));
				taken.add(id);
				return {...entry, id};
			});
			this.db.prepare('DELETE FROM project_stages WHERE project_id = ?').run(projectId);
			const insert = this.db.prepare(
				'INSERT INTO project_stages (project_id, id, name, closes, position) VALUES (?, ?, ?, ?, ?)',
			);
			final.forEach((stage, index) => insert.run(projectId, stage.id, stage.name, stage.closes ? 1 : 0, index));
			this.log(projectId, access.actor.userId, 'board.stages', final.map((stage) => stage.name).join(', '));
			return this.detail(access);
		});
	}

	addArea(access: Access, name: unknown): ProjectDetail {
		this.require(access, 'board.configure');
		const area = requiredText(name, LIMITS.area, 'The area name');
		return this.store.transaction(() => {
			const areas = this.areas(access.project.id);
			if (areas.includes(area)) throw invalid('That area already exists.');
			need(areas.length < LIMITS.areas, `A board can have at most ${LIMITS.areas} areas.`);
			this.db
				.prepare('INSERT INTO project_areas (project_id, name, position) VALUES (?, ?, ?)')
				.run(access.project.id, area, areas.length);
			this.log(access.project.id, access.actor.userId, 'board.area_add', area);
			return this.detail(access);
		});
	}

	deleteArea(access: Access, name: string): ProjectDetail {
		this.require(access, 'board.configure');
		return this.store.transaction(() => {
			if (!this.areas(access.project.id).includes(name)) throw notFound('That area doesn’t exist.');
			const used = this.db
				.prepare('SELECT COUNT(*) AS n FROM project_cards WHERE project_id = ? AND area = ? AND archived = 0')
				.get(access.project.id, name) as {n: number};
			if (used.n > 0) throw invalid(`${used.n} card(s) are in “${name}”. Change their area first.`);
			this.db.prepare('DELETE FROM project_areas WHERE project_id = ? AND name = ?').run(access.project.id, name);
			this.log(access.project.id, access.actor.userId, 'board.area_remove', name);
			return this.detail(access);
		});
	}

	// Roles ----------------------------------------------------------------------------------------------------------

	private role(projectId: string, roleId: string): RoleRow {
		const row = this.db.prepare('SELECT * FROM roles WHERE id = ? AND project_id = ?').get(roleId, projectId) as
			| RoleRow
			| undefined;
		if (!row) throw notFound('That role doesn’t exist.');
		return row;
	}

	/** You can only hand out, change or remove what you hold yourself. */
	private requireWithin(access: Access, wanted: ReadonlyArray<Permission>, what: string): void {
		if (!within(wanted, access.permissions)) throw notAllowed(`${what} has permissions you don’t hold.`);
	}

	/** A project must keep someone who can manage its members and roles. */
	private requireKeeper(projectId: string): void {
		const members = this.db.prepare('SELECT user_id FROM members WHERE project_id = ?').all(projectId) as Array<{
			user_id: string;
		}>;
		const kept = members.some((member) => within(KEEPER, this.memberPermissions(projectId, member.user_id)));
		if (!kept) throw invalid('Someone in the project must keep the permissions to manage members and roles.');
	}

	createRole(access: Access, input: Record<string, unknown>): ProjectDetail {
		this.require(access, 'roles.manage');
		const name = requiredText(input.name, LIMITS.roleName, 'The role name');
		const permissions = readPermissions(input.permissions);
		this.requireWithin(access, permissions, 'This role');
		return this.store.transaction(() => {
			const roles = this.roleRows(access.project.id);
			need(roles.length < LIMITS.roles, `A project can have at most ${LIMITS.roles} roles.`);
			need(!roles.some((role) => role.name.toLowerCase() === name.toLowerCase()), 'A role with that name exists.');
			this.db
				.prepare('INSERT INTO roles (id, project_id, name, color, permissions, position) VALUES (?, ?, ?, ?, ?, ?)')
				.run(
					randomUUID(),
					access.project.id,
					name,
					color(input.color, '#9ca3af'),
					JSON.stringify(permissions),
					roles.length,
				);
			this.log(access.project.id, access.actor.userId, 'role.create', name, {permissions});
			return this.detail(access);
		});
	}

	updateRole(access: Access, roleId: string, input: Record<string, unknown>): ProjectDetail {
		this.require(access, 'roles.manage');
		return this.store.transaction(() => {
			const row = this.role(access.project.id, roleId);
			const before = this.rolePermissions(row);
			this.requireWithin(access, before, 'This role');
			const name = input.name === undefined ? row.name : requiredText(input.name, LIMITS.roleName, 'The role name');
			const permissions = input.permissions === undefined ? before : readPermissions(input.permissions);
			this.requireWithin(access, permissions, 'This role');
			const roles = this.roleRows(access.project.id);
			need(
				!roles.some((role) => role.id !== roleId && role.name.toLowerCase() === name.toLowerCase()),
				'A role with that name exists.',
			);
			this.db
				.prepare('UPDATE roles SET name = ?, color = ?, permissions = ? WHERE id = ?')
				.run(
					name,
					input.color === undefined ? row.color : color(input.color, row.color),
					JSON.stringify(permissions),
					roleId,
				);
			if (input.position !== undefined) {
				const position = positiveInteger(Number(input.position) + 1, 'The position', roles.length) - 1;
				const order = roles.filter((role) => role.id !== roleId).map((role) => role.id);
				order.splice(position, 0, roleId);
				const move = this.db.prepare('UPDATE roles SET position = ? WHERE id = ?');
				order.forEach((id, index) => move.run(index, id));
			}
			this.requireKeeper(access.project.id);
			this.log(access.project.id, access.actor.userId, 'role.update', name, {
				...(name !== row.name ? {name: [row.name, name]} : {}),
				added: permissions.filter((permission) => !before.includes(permission)),
				removed: before.filter((permission) => !permissions.includes(permission)),
			});
			return this.detail(access);
		});
	}

	deleteRole(access: Access, roleId: string): ProjectDetail {
		this.require(access, 'roles.manage');
		return this.store.transaction(() => {
			const row = this.role(access.project.id, roleId);
			this.requireWithin(access, this.rolePermissions(row), 'This role');
			this.db.prepare('DELETE FROM roles WHERE id = ?').run(roleId);
			const order = this.roleRows(access.project.id);
			const move = this.db.prepare('UPDATE roles SET position = ? WHERE id = ?');
			order.forEach((role, index) => move.run(index, role.id));
			this.requireKeeper(access.project.id);
			this.log(access.project.id, access.actor.userId, 'role.delete', row.name);
			return this.detail(access);
		});
	}

	// Members --------------------------------------------------------------------------------------------------------

	private member(projectId: string, userId: string): Member {
		const row = this.db
			.prepare('SELECT joined_at FROM members WHERE project_id = ? AND user_id = ?')
			.get(projectId, userId) as {joined_at: string} | undefined;
		if (!row) throw notFound('That person isn’t a member of this project.');
		return {person: this.person(userId), roles: this.memberRoleIds(projectId, userId), joined_at: row.joined_at};
	}

	members(access: Access): Array<Member> {
		this.require(access, 'project.view');
		const rows = this.db
			.prepare('SELECT user_id FROM members WHERE project_id = ? ORDER BY joined_at')
			.all(access.project.id) as Array<{
			user_id: string;
		}>;
		return rows.map((row) => this.member(access.project.id, row.user_id));
	}

	memberIds(projectId: string): Array<string> {
		return (
			this.db.prepare('SELECT user_id FROM members WHERE project_id = ?').all(projectId) as Array<{user_id: string}>
		).map((row) => row.user_id);
	}

	isMemberOf(projectId: string, userId: string): boolean {
		return this.isMember(projectId, userId);
	}

	private roleIds(projectId: string, value: unknown): Array<string> {
		const known = new Set(this.roleRows(projectId).map((row) => row.id));
		const ids = list(value, LIMITS.roles, 'Roles', (entry) => {
			need(typeof entry === 'string' && known.has(entry), 'A role was removed. Reload and try again.');
			return entry;
		});
		return [...new Set(ids)];
	}

	private writeMemberRoles(projectId: string, userId: string, roleIds: ReadonlyArray<string>): void {
		this.db.prepare('DELETE FROM member_roles WHERE project_id = ? AND user_id = ?').run(projectId, userId);
		const insert = this.db.prepare('INSERT INTO member_roles (project_id, user_id, role_id) VALUES (?, ?, ?)');
		for (const roleId of roleIds) insert.run(projectId, userId, roleId);
	}

	setMemberRoles(access: Access, userId: string, input: Record<string, unknown>): Member {
		this.require(access, 'members.manage');
		const projectId = access.project.id;
		return this.store.transaction(() => {
			const before = this.member(projectId, userId);
			this.requireWithin(access, this.permissionsOfRoles(projectId, before.roles), 'This member');
			const roleIds = this.roleIds(projectId, input.roles);
			this.requireWithin(access, this.permissionsOfRoles(projectId, roleIds), 'A role you picked');
			this.writeMemberRoles(projectId, userId, roleIds);
			this.requireKeeper(projectId);
			const names = new Map(this.roleRows(projectId).map((row) => [row.id, row.name]));
			this.log(projectId, access.actor.userId, 'member.roles', this.nameOf(userId), {
				added: roleIds.filter((id) => !before.roles.includes(id)).map((id) => names.get(id)),
				removed: before.roles.filter((id) => !roleIds.includes(id)).map((id) => names.get(id)),
			});
			return this.member(projectId, userId);
		});
	}

	removeMember(access: Access, userId: string): void {
		const projectId = access.project.id;
		const leaving = userId === access.actor.userId;
		if (!leaving) this.require(access, 'members.manage');
		this.store.transaction(() => {
			const before = this.member(projectId, userId);
			if (!leaving) this.requireWithin(access, this.permissionsOfRoles(projectId, before.roles), 'This member');
			this.db.prepare('DELETE FROM members WHERE project_id = ? AND user_id = ?').run(projectId, userId);
			this.db
				.prepare('UPDATE project_cards SET assignee_id = NULL WHERE project_id = ? AND assignee_id = ?')
				.run(projectId, userId);
			this.requireKeeper(projectId);
			this.log(projectId, access.actor.userId, leaving ? 'member.leave' : 'member.remove', this.nameOf(userId));
		});
	}

	// Invites --------------------------------------------------------------------------------------------------------

	private inviteFrom(row: Record<string, unknown>): Invite {
		return {
			code: String(row.code),
			roles: JSON.parse(String(row.roles)) as Array<string>,
			created_by: this.person(String(row.created_by)),
			created_at: String(row.created_at),
			expires_at: (row.expires_at as string | null) ?? null,
			uses: Number(row.uses),
			max_uses: (row.max_uses as number | null) ?? null,
		};
	}

	invites(access: Access): Array<Invite> {
		this.require(access, 'members.invite');
		const rows = this.db
			.prepare('SELECT * FROM invites WHERE project_id = ? AND revoked = 0 ORDER BY created_at DESC')
			.all(access.project.id) as Array<Record<string, unknown>>;
		const now = this.store.stamp();
		return rows
			.map((row) => this.inviteFrom(row))
			.filter(
				(invite) =>
					(invite.expires_at === null || invite.expires_at > now) &&
					(invite.max_uses === null || invite.uses < invite.max_uses),
			);
	}

	createInvite(access: Access, input: Record<string, unknown>): Invite {
		this.require(access, 'members.invite');
		const projectId = access.project.id;
		const roleIds = this.roleIds(projectId, input.roles);
		need(roleIds.length > 0, 'Pick at least one role for the people who join.');
		this.requireWithin(access, this.permissionsOfRoles(projectId, roleIds), 'A role you picked');
		const maxUses =
			input.max_uses === undefined || input.max_uses === null
				? null
				: positiveInteger(input.max_uses, 'The number of uses', LIMITS.inviteUses);
		const days =
			input.expires_in_days === undefined || input.expires_in_days === null
				? null
				: positiveInteger(input.expires_in_days, 'The number of days', LIMITS.inviteDays);
		const now = this.store.now();
		const expiresAt = days === null ? null : new Date(now.getTime() + days * 86_400_000).toISOString();
		const code = randomBytes(INVITE_CODE_BYTES).toString('base64url');
		return this.store.transaction(() => {
			this.db
				.prepare(
					'INSERT INTO invites (code, project_id, roles, created_by, created_at, expires_at, max_uses) VALUES (?, ?, ?, ?, ?, ?, ?)',
				)
				.run(code, projectId, JSON.stringify(roleIds), access.actor.userId, now.toISOString(), expiresAt, maxUses);
			this.log(projectId, access.actor.userId, 'invite.create', code.slice(0, 4), {
				roles: roleIds.length,
				max_uses: maxUses,
				expires_at: expiresAt,
			});
			return this.inviteFrom(
				this.db.prepare('SELECT * FROM invites WHERE code = ?').get(code) as Record<string, unknown>,
			);
		});
	}

	revokeInvite(access: Access, code: string): void {
		this.require(access, 'members.invite');
		const result = this.db
			.prepare('UPDATE invites SET revoked = 1 WHERE code = ? AND project_id = ?')
			.run(code, access.project.id);
		if (Number(result.changes) === 0) throw notFound('That invite doesn’t exist.');
		this.log(access.project.id, access.actor.userId, 'invite.revoke', code.slice(0, 4));
	}

	private usableInvite(code: string): {row: Record<string, unknown>; project: ProjectRow; roles: Array<string>} {
		const row = this.db.prepare('SELECT * FROM invites WHERE code = ? AND revoked = 0').get(code) as
			| Record<string, unknown>
			| undefined;
		const project = row ? this.projectRow('id', String(row.project_id)) : null;
		const now = this.store.stamp();
		if (
			!row ||
			!project ||
			(row.expires_at !== null && String(row.expires_at) <= now) ||
			(row.max_uses !== null && Number(row.uses) >= Number(row.max_uses))
		) {
			throw notFound('This invite has expired or was revoked. Ask for a new one.');
		}
		const known = new Set(this.roleRows(project.id).map((role) => role.id));
		const roles = (JSON.parse(String(row.roles)) as Array<string>).filter((id) => known.has(id));
		return {row, project, roles};
	}

	previewInvite(code: string, actor: Actor): InvitePreview {
		const {project, roles} = this.usableInvite(code);
		const byId = new Map(this.roleRows(project.id).map((row) => [row.id, row]));
		return {
			project: {slug: project.slug, name: project.name, key: project.key, color: project.color},
			roles: roles
				.map((id) => byId.get(id) as RoleRow)
				.map((role) => ({id: role.id, name: role.name, color: role.color})),
			already_member: this.isMember(project.id, actor.userId),
		};
	}

	acceptInvite(code: string, actor: Actor): ProjectSummary {
		return this.store.transaction(() => {
			const {project, roles} = this.usableInvite(code);
			const now = this.store.stamp();
			const joined = !this.isMember(project.id, actor.userId);
			if (joined)
				this.db
					.prepare('INSERT INTO members (project_id, user_id, joined_at) VALUES (?, ?, ?)')
					.run(project.id, actor.userId, now);
			const held = this.memberRoleIds(project.id, actor.userId);
			this.writeMemberRoles(project.id, actor.userId, [...new Set([...held, ...roles])]);
			this.db.prepare('UPDATE invites SET uses = uses + 1 WHERE code = ?').run(code);
			this.log(project.id, actor.userId, joined ? 'member.join' : 'member.invite_roles', this.nameOf(actor.userId), {
				invite: code.slice(0, 4),
			});
			return this.summary(this.accessTo(project, actor));
		});
	}

	// Linked server -----------------------------------------------------------------------------------------------

	/**
	 * Links the project to a Forge HUB server, whose sidebar then shows its board and docs to its members. Needs
	 * project.settings here and Manage Server (or Administrator, or ownership) in that server, as Fluxer reported it.
	 * A server can show several projects; a project is linked to one server at most.
	 */
	linkGuild(access: Access, guild: ForwardedGuild | undefined): ProjectDetail {
		this.require(access, 'project.settings');
		if (!guild) throw notFound('That server doesn’t exist, or you aren’t in it.');
		const bits = BigInt(guild.permissions);
		const manages = guild.owner_id === access.actor.userId || (bits & (ADMINISTRATOR | MANAGE_GUILD)) !== 0n;
		if (!manages) throw notAllowed('You need Manage Server in that server to link a project to it.');
		return this.store.transaction(() => {
			this.db.prepare('UPDATE projects SET guild_id = ? WHERE id = ?').run(guild.id, access.project.id);
			this.log(access.project.id, access.actor.userId, 'project.link_server', guild.name, {guild: guild.id});
			return this.detail(access);
		});
	}

	unlinkGuild(access: Access): ProjectDetail {
		this.require(access, 'project.settings');
		return this.store.transaction(() => {
			if (access.project.guild_id !== null) {
				this.db.prepare('UPDATE projects SET guild_id = NULL WHERE id = ?').run(access.project.id);
				this.log(access.project.id, access.actor.userId, 'project.unlink_server', access.project.guild_id);
			}
			return this.detail(access);
		});
	}

	// Activity -------------------------------------------------------------------------------------------------------

	log(projectId: string, actorId: string, action: string, target: string, detail: Record<string, unknown> = {}): void {
		this.db
			.prepare('INSERT INTO activity (project_id, actor_id, action, target, detail, at) VALUES (?, ?, ?, ?, ?, ?)')
			.run(projectId, actorId, action, target, JSON.stringify(detail), this.store.stamp());
	}

	activity(access: Access, before: unknown): Array<ActivityEntry> {
		this.require(access, 'project.settings');
		const beforeId = before === undefined || before === '' ? Number.MAX_SAFE_INTEGER : Number(before);
		if (!Number.isInteger(beforeId)) throw invalid('before must be an entry id.');
		const rows = this.db
			.prepare('SELECT * FROM activity WHERE project_id = ? AND id < ? ORDER BY id DESC LIMIT 50')
			.all(access.project.id, beforeId) as Array<Record<string, unknown>>;
		return rows.map((row) => ({
			id: Number(row.id),
			actor: this.person(String(row.actor_id)),
			action: String(row.action),
			target: String(row.target),
			detail: JSON.parse(String(row.detail)) as Record<string, unknown>,
			at: String(row.at),
		}));
	}
}
