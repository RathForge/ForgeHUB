// SPDX-License-Identifier: AGPL-3.0-or-later

// Project roles: what a new project starts with, and the rules that stop anyone from handing out more than they hold.

import {PERMISSIONS, type Permission, type Stage} from './ProjectTypes';

const WORK: Array<Permission> = [
	'project.view',
	'docs.read',
	'docs.create',
	'docs.edit',
	'docs.archive',
	'cards.read',
	'cards.create',
	'cards.edit',
	'cards.move',
	'cards.archive',
	'cards.comment',
	'mcp.use',
];

export const DEFAULT_ROLES: Array<{name: string; color: string; permissions: Array<Permission>}> = [
	{name: 'Lead', color: '#fc5d19', permissions: [...PERMISSIONS]},
	{name: 'Developer', color: '#3b82f6', permissions: WORK},
	{name: 'Designer', color: '#a855f7', permissions: WORK},
	{
		name: 'QA',
		color: '#22c55e',
		permissions: [
			'project.view',
			'docs.read',
			'cards.read',
			'cards.create',
			'cards.edit_own',
			'cards.move',
			'cards.comment',
			'mcp.use',
		],
	},
	{name: 'Viewer', color: '#9ca3af', permissions: ['project.view', 'docs.read', 'cards.read']},
];

export const DEFAULT_STAGES: Array<Stage> = [
	{id: 'backlog', name: 'Backlog', closes: false},
	{id: 'todo', name: 'To do', closes: false},
	{id: 'in_progress', name: 'In progress', closes: false},
	{id: 'review', name: 'Review', closes: false},
	{id: 'done', name: 'Done', closes: true},
	{id: 'live', name: 'Live', closes: true},
];

/** The permissions of a set of roles together, in PERMISSIONS order. */
export function unionOf(roles: Iterable<ReadonlyArray<Permission>>): Array<Permission> {
	const held = new Set<Permission>();
	for (const permissions of roles) for (const permission of permissions) held.add(permission);
	return PERMISSIONS.filter((permission) => held.has(permission));
}

/** True when every one of `wanted` is in `held`. */
export function within(wanted: ReadonlyArray<Permission>, held: ReadonlyArray<Permission>): boolean {
	return wanted.every((permission) => held.includes(permission));
}

/** Members who can still manage the project's people and roles: a project must always keep one. */
export const KEEPER: Array<Permission> = ['members.manage', 'roles.manage'];

/** A stage id from a name: lower case, digits and underscores. */
export function stageIdFrom(name: string, taken: ReadonlySet<string>): string {
	const base =
		name
			.normalize('NFD')
			.replace(/[̀-ͯ]/g, '')
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '_')
			.replace(/^_+|_+$/g, '')
			.slice(0, 30) || 'stage';
	let id = base;
	for (let n = 2; taken.has(id); n++) id = `${base}_${n}`;
	return id;
}
