// SPDX-License-Identifier: AGPL-3.0-or-later

// What forge-bridge's project routes send and take: the contract between the bridge and the app
// (fluxer_app/src/features/forge/projects/ProjectTypes.ts is a copy of this file; keep them the same).
// The design: docs/forge/PROJECTS_DESIGN.md.

/** Every permission a project role can hold. The bridge checks them on every request. */
export const PERMISSIONS = [
	'project.view',
	'project.settings',
	'members.invite',
	'members.manage',
	'roles.manage',
	'docs.read',
	'docs.create',
	'docs.edit',
	'docs.archive',
	'docs.restrict',
	'cards.read',
	'cards.create',
	'cards.edit',
	'cards.edit_own',
	'cards.move',
	'cards.archive',
	'cards.comment',
	'board.configure',
	'mcp.use',
] as const;
export type Permission = (typeof PERMISSIONS)[number];

export const CARD_TYPES = ['feature', 'task', 'bug'] as const;
export type CardType = (typeof CARD_TYPES)[number];

export const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export type Priority = (typeof PRIORITIES)[number];

/** A Forge HUB user, as the bridge last saw them. `avatar` is their Fluxer avatar hash. */
export interface Person {
	id: string;
	username: string | null;
	global_name: string | null;
	avatar: string | null;
	/** The Discord account they linked, if any (name as Discord gives it). */
	discord: {id: string; name: string} | null;
}

export interface GameServer {
	/** Upper case letters and digits, 1 to 8: BR, ESP, INC. */
	code: string;
	name: string;
}

export interface Stage {
	/** Lower case, digits and underscores; stays the same when the stage is renamed. */
	id: string;
	name: string;
	/** Cards here count as finished (My tasks leaves them out). */
	closes: boolean;
}

export interface Role {
	id: string;
	name: string;
	/** #rrggbb */
	color: string;
	permissions: Array<Permission>;
	position: number;
	members: number;
}

export interface ProjectSummary {
	id: string;
	/** Lower case letters, digits and dashes: chronix-br. */
	slug: string;
	name: string;
	/** Upper case letters and digits, 2 to 8, the prefix of its cards: CRXBRA-12. */
	key: string;
	/** #rrggbb */
	color: string;
	/** The Forge HUB server (guild id) whose sidebar shows its board and docs, or null. */
	guild_id: string | null;
	members: number;
	/** What the person asking may do here. A Forge admin holds every permission. */
	my_permissions: Array<Permission>;
	/** Their role ids here; empty for a Forge admin who isn't a member. */
	my_roles: Array<string>;
}

/** GET /forge/projects */
export interface ProjectsResponse {
	me: Person;
	/** Forge admins create projects and may act in every project. */
	forge_admin: boolean;
	projects: Array<ProjectSummary>;
}

/** GET /forge/projects/:project */
export interface ProjectDetail {
	project: ProjectSummary & {created_at: string};
	stages: Array<Stage>;
	areas: Array<string>;
	servers: Array<GameServer>;
	roles: Array<Role>;
}

export interface Member {
	person: Person;
	roles: Array<string>;
	joined_at: string;
}

export interface Invite {
	code: string;
	roles: Array<string>;
	created_by: Person;
	created_at: string;
	/** null: never expires. */
	expires_at: string | null;
	uses: number;
	/** null: no limit. */
	max_uses: number | null;
}

/** GET /forge/invites/:code: what accepting would do. */
export interface InvitePreview {
	project: {slug: string; name: string; key: string; color: string};
	roles: Array<{id: string; name: string; color: string}>;
	already_member: boolean;
}

export interface CardLink {
	label: string;
	url: string;
}

export interface ChecklistItem {
	text: string;
	done: boolean;
}

export interface CardImage {
	caption: string;
	/** A data: URL (PNG, JPEG or WebP the app shrank) or an http(s) address. */
	src: string;
}

export interface CardRef {
	number: number;
	/** KEY-number */
	ref: string;
	title: string;
}

export interface CardSummary {
	id: string;
	number: number;
	ref: string;
	title: string;
	type: CardType;
	stage: string;
	/** '' for no area. */
	area: string;
	priority: Priority;
	assignee: Person | null;
	/** YYYY-MM-DD or '' */
	due: string;
	tags: Array<string>;
	/** Game server codes. */
	servers: Array<string>;
	blocked: boolean;
	parent: CardRef | null;
	/** The start of the description, for search. */
	notes: string;
	links: number;
	images: number;
	checklist_total: number;
	checklist_done: number;
	comments: number;
	pull_requests: number;
	revision: number;
	updated_at: string;
}

export interface Card extends Omit<CardSummary, 'links' | 'images' | 'comments' | 'pull_requests' | 'blocked'> {
	project: {slug: string; key: string};
	/** Markdown. */
	notes: string;
	/** null: not blocked; otherwise why ('' when no reason was given). */
	blocked_reason: string | null;
	links: Array<CardLink>;
	checklist: Array<ChecklistItem>;
	images: Array<CardImage>;
	pull_requests: Array<string>;
	children: Array<CardRef & {stage: string}>;
	/** Pages linked to the card that this person may read. */
	pages: Array<{id: string; title: string; icon: string | null}>;
	comments: Array<Comment>;
	created_at: string;
	created_by: Person;
	updated_by: Person;
}

export interface Comment {
	id: string;
	author: Person;
	/** Markdown. */
	body: string;
	created_at: string;
	edited_at: string | null;
}

/** GET /forge/projects/:project/board */
export interface BoardResponse {
	stages: Array<Stage>;
	areas: Array<string>;
	servers: Array<GameServer>;
	cards: Array<CardSummary>;
	/** Members, for the assignee picker and filters. */
	people: Array<Person>;
}

/**
 * POST /forge/projects/:project/cards and PATCH .../cards/:number. Every field is optional on PATCH, which also needs
 * `revision` (the card's current one: a 409 `conflict` means someone else saved first).
 */
export interface CardInput {
	title?: string;
	type?: CardType;
	stage?: string;
	area?: string;
	priority?: Priority;
	/** A member's user id, or null. */
	assignee?: string | null;
	due?: string;
	notes?: string;
	tags?: Array<string>;
	servers?: Array<string>;
	/** The parent card's number in this project, or null. */
	parent?: number | null;
	blocked_reason?: string | null;
	links?: Array<CardLink>;
	checklist?: Array<ChecklistItem>;
	images?: Array<CardImage>;
	pull_requests?: Array<string>;
	revision?: number;
}

/** GET /forge/my-tasks: open cards assigned to the person, in projects where they hold cards.read. */
export interface MyTasksResponse {
	cards: Array<CardSummary & {project: {slug: string; name: string; key: string; color: string}; stage_name: string}>;
}

export interface ActivityEntry {
	id: number;
	actor: Person;
	/** For example card.create, card.move, role.update, member.remove. */
	action: string;
	/** What it was done to: a card ref, a role name, a person's name... */
	target: string;
	detail: Record<string, unknown>;
	at: string;
}

/** Every refusal: {code, message}, the message shown to the person as it is. */
export type RefusalCode =
	| 'unauthorized'
	| 'not_found'
	| 'not_allowed'
	| 'invalid'
	| 'conflict'
	| 'projects_unavailable';
