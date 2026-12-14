// SPDX-License-Identifier: AGPL-3.0-or-later

import {
	type GameServer,
	type MyTasksResponse,
	PERMISSIONS,
	type Permission,
	type Person,
} from '@app/features/forge/projects/ProjectTypes';

/** Pure helpers for projects: no DOM, no i18n, so they run under node:test. */

export interface ErrorBody {
	code: string;
	message: string;
}

/** Reads the bridge's `{code, message}` error body. */
export function readErrorBody(body: unknown): ErrorBody | null {
	if (!body || typeof body !== 'object') return null;
	const {code, message} = body as Record<string, unknown>;
	if (typeof code !== 'string') return null;
	return {code, message: typeof message === 'string' ? message : ''};
}

/** How a person is called: their display name, username, Discord name, or `unknown`. */
export function personName(person: Person | null | undefined, unknown: string): string {
	if (!person) return unknown;
	return person.global_name || person.username || person.discord?.name || unknown;
}

export type PermissionSet = ReadonlyArray<Permission> | null | undefined;

export function can(permissions: PermissionSet, permission: Permission): boolean {
	return permissions?.includes(permission) ?? false;
}

/** cards.edit, or cards.edit_own on a card the person created or is assigned. */
export function canEditCard(
	permissions: PermissionSet,
	card: {created_by: Person | null; assignee: Person | null} | null,
	meId: string | null,
): boolean {
	if (can(permissions, 'cards.edit')) return true;
	if (!card || !meId || !can(permissions, 'cards.edit_own')) return false;
	return card.created_by?.id === meId || card.assignee?.id === meId;
}

/** A comment can go away by its author, or by someone who manages members. */
export function canDeleteComment(permissions: PermissionSet, authorId: string, meId: string | null): boolean {
	return authorId === meId || can(permissions, 'members.manage');
}

/** The permissions grouped as the role editor lists them. */
export const PERMISSION_GROUPS: ReadonlyArray<{
	area: 'project' | 'docs' | 'board' | 'tools';
	permissions: Array<Permission>;
}> = [
	{
		area: 'project',
		permissions: ['project.view', 'project.settings', 'members.invite', 'members.manage', 'roles.manage'],
	},
	{area: 'docs', permissions: ['docs.read', 'docs.create', 'docs.edit', 'docs.archive', 'docs.restrict']},
	{
		area: 'board',
		permissions: [
			'cards.read',
			'cards.create',
			'cards.edit',
			'cards.edit_own',
			'cards.move',
			'cards.archive',
			'cards.comment',
			'board.configure',
		],
	},
	{area: 'tools', permissions: ['mcp.use']},
];

/** Toggles one permission, keeping PERMISSIONS order. */
export function togglePermission(permissions: ReadonlyArray<Permission>, permission: Permission): Array<Permission> {
	const next = new Set(permissions);
	if (next.has(permission)) next.delete(permission);
	else next.add(permission);
	return PERMISSIONS.filter((candidate) => next.has(candidate));
}

const SLUG = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;
const KEY = /^[A-Z][A-Z0-9]{1,7}$/;
const SERVER_CODE = /^[A-Z0-9]{1,8}$/;
const COLOR = /^#[0-9a-f]{6}$/i;

export const PROJECT_LIMITS = {name: 80, slug: 40, key: 8, serverCode: 8, serverName: 60, servers: 20} as const;

/** Lower case letters, digits and dashes: chronix-br. */
export function isValidSlug(slug: string): boolean {
	return SLUG.test(slug);
}

/** 2 to 8 capital letters or digits, starting with a letter: CRXBRA. */
export function isValidKey(key: string): boolean {
	return KEY.test(key);
}

export function isValidServerCode(code: string): boolean {
	return SERVER_CODE.test(code);
}

export function isValidColor(color: string): boolean {
	return COLOR.test(color);
}

function plain(text: string): string {
	return text.normalize('NFD').replace(/\p{Diacritic}/gu, '');
}

/** The address a project name suggests: 'Chronix BR' → 'chronix-br'. */
export function slugFromName(name: string): string {
	return plain(name)
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+/, '')
		.slice(0, PROJECT_LIMITS.slug)
		.replace(/-+$/, '');
}

/**
 * The card key a project name suggests: one word gives its first six characters ('Incantum' → 'INCANT'), several
 * give the first three of the first word and the start of the rest ('Chronix BR' → 'CHRBR').
 */
export function keyFromName(name: string): string {
	const words = plain(name)
		.toUpperCase()
		.split(/[^A-Z0-9]+/)
		.filter(Boolean);
	if (words.length === 0) return '';
	let key = words.length === 1 ? words[0].slice(0, 6) : words[0].slice(0, 3) + words.slice(1).join('').slice(0, 5);
	key = key.replace(/^[0-9]+/, '');
	if (key.length === 1) key = `${key}X`;
	return key.slice(0, PROJECT_LIMITS.key);
}

export const DEFAULT_PROJECT_COLOR = '#fc5d19';

/** What the new project dialog and General settings edit. */
export interface ProjectFields {
	name: string;
	slug: string;
	key: string;
	color: string;
	servers: Array<GameServer>;
}

/** Trims what people typed, upper-cases the key and codes, and drops game server rows left empty. */
export function cleanProjectFields(fields: ProjectFields): ProjectFields {
	return {
		name: fields.name.trim(),
		slug: fields.slug.trim(),
		key: fields.key.trim().toUpperCase(),
		color: fields.color,
		servers: fields.servers
			.map((server) => ({code: server.code.trim().toUpperCase(), name: server.name.trim()}))
			.filter((server) => server.code || server.name)
			.map((server) => ({code: server.code, name: server.name || server.code})),
	};
}

export type ProjectProblem =
	| 'name_missing'
	| 'slug_invalid'
	| 'key_invalid'
	| 'server_code_invalid'
	| 'server_repeated';

/** The first thing the bridge would refuse, or null. Pass fields through cleanProjectFields first. */
export function validateProjectFields(fields: ProjectFields): ProjectProblem | null {
	if (!fields.name || fields.name.length > PROJECT_LIMITS.name) return 'name_missing';
	if (!isValidSlug(fields.slug)) return 'slug_invalid';
	if (!isValidKey(fields.key)) return 'key_invalid';
	if (fields.servers.some((server) => !isValidServerCode(server.code))) return 'server_code_invalid';
	if (new Set(fields.servers.map((server) => server.code)).size !== fields.servers.length) return 'server_repeated';
	return null;
}

/** An optional count typed by a person: '' is null (no limit), a whole number from 1 to `max`, otherwise undefined. */
export function parseOptionalCount(text: string, max: number): number | null | undefined {
	const trimmed = text.trim();
	if (!trimmed) return null;
	if (!/^\d+$/.test(trimmed)) return undefined;
	const value = Number(trimmed);
	return value >= 1 && value <= max ? value : undefined;
}

/** '#fc5d19' → 0xfc5d19, for the colour picker. */
export function colorToNumber(color: string): number {
	return isValidColor(color) ? Number.parseInt(color.slice(1), 16) : 0;
}

export function numberToColor(value: number): string {
	return `#${(value & 0xffffff).toString(16).padStart(6, '0')}`;
}

/** The address someone opens to accept an invite. */
export function inviteLink(origin: string, code: string): string {
	return `${origin.replace(/\/+$/, '')}/channels/@forge/join/${encodeURIComponent(code)}`;
}

/** Moves the item at `index` by `delta` places; the list comes back unchanged when it can't move. */
export function moveItem<T>(list: ReadonlyArray<T>, index: number, delta: number): Array<T> {
	const target = index + delta;
	const next = [...list];
	if (index < 0 || index >= list.length || target < 0 || target >= list.length) return next;
	const [item] = next.splice(index, 1);
	next.splice(target, 0, item);
	return next;
}

export type TaskCard = MyTasksResponse['cards'][number];

/** My tasks, one group per project in the order the projects first appear. */
export function groupTasksByProject(
	cards: ReadonlyArray<TaskCard>,
): Array<{project: TaskCard['project']; cards: Array<TaskCard>}> {
	const groups = new Map<string, {project: TaskCard['project']; cards: Array<TaskCard>}>();
	for (const card of cards) {
		let group = groups.get(card.project.slug);
		if (!group) {
			group = {project: card.project, cards: []};
			groups.set(card.project.slug, group);
		}
		group.cards.push(card);
	}
	return [...groups.values()];
}

/** The bridge sends the activity 50 entries at a time; a shorter page is the last. */
export const ACTIVITY_PAGE_SIZE = 50;

/** The newest-first activity's next page starts before the last entry shown. */
export function nextActivityCursor(entries: ReadonlyArray<{id: number}>): number | null {
	return entries.length ? entries[entries.length - 1].id : null;
}

export const SETTINGS_TABS = ['general', 'board', 'roles', 'members', 'invites', 'activity'] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

export const STAFF_SECTIONS = ['inbox', 'servers', 'players'] as const;
export type StaffSection = (typeof STAFF_SECTIONS)[number];

/** What the Forge page shows, read from the address under /channels/@forge. */
export type ForgeView =
	| {kind: 'home'}
	| {kind: 'staff'; section: StaffSection}
	| {kind: 'tasks'}
	| {kind: 'project'; slug: string}
	| {kind: 'docs'; slug: string; page: string | null}
	| {kind: 'settings'; slug: string; tab: SettingsTab}
	| {kind: 'join'; code: string};

const FORGE_ROOT = '/channels/@forge';

function decode(segment: string): string {
	try {
		return decodeURIComponent(segment);
	} catch {
		return segment;
	}
}

export function forgeViewOf(pathname: string): ForgeView {
	if (pathname !== FORGE_ROOT && !pathname.startsWith(`${FORGE_ROOT}/`)) return {kind: 'home'};
	const parts = pathname.slice(FORGE_ROOT.length).split('/').filter(Boolean).map(decode);
	const [first, second, third, fourth] = parts;
	if (first === 'tasks' && parts.length === 1) return {kind: 'tasks'};
	if (first === 'join' && second && parts.length === 2) return {kind: 'join', code: second};
	if (first === 'p' && second) {
		if (parts.length === 2) return {kind: 'project', slug: second};
		if (third === 'docs' && parts.length <= 4) return {kind: 'docs', slug: second, page: fourth ?? null};
		if (third === 'settings' && parts.length <= 4) {
			const tab = SETTINGS_TABS.find((candidate) => candidate === fourth) ?? 'general';
			return {kind: 'settings', slug: second, tab};
		}
	}
	const section = STAFF_SECTIONS.find((candidate) => candidate === first);
	if (section && parts.length === 1) return {kind: 'staff', section};
	return {kind: 'home'};
}

/** The part of the address after /channels/@forge/ for a view; undefined for the home page. */
export function forgeSubpath(view: ForgeView): string | undefined {
	switch (view.kind) {
		case 'home':
			return undefined;
		case 'staff':
			return view.section;
		case 'tasks':
			return 'tasks';
		case 'project':
			return `p/${encodeURIComponent(view.slug)}`;
		case 'docs':
			return `p/${encodeURIComponent(view.slug)}/docs${view.page ? `/${encodeURIComponent(view.page)}` : ''}`;
		case 'settings':
			return `p/${encodeURIComponent(view.slug)}/settings${view.tab === 'general' ? '' : `/${view.tab}`}`;
		case 'join':
			return `join/${encodeURIComponent(view.code)}`;
	}
}

const MCP_SERVER_NAME = 'forge-hub';

/** The Claude Code command that adds Forge HUB's MCP server. */
export function claudeCodeCommand(endpoint: string, key: string): string {
	return `claude mcp add --transport http ${MCP_SERVER_NAME} ${endpoint} --header "X-Forge-Key: ${key}"`;
}

/** The block for Codex's ~/.codex/config.toml. */
export function codexConfig(endpoint: string, key: string): string {
	return `[mcp_servers.${MCP_SERVER_NAME}]\nurl = "${endpoint}"\nhttp_headers = { "X-Forge-Key" = "${key}" }`;
}
