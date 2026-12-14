// SPDX-License-Identifier: AGPL-3.0-or-later

// Run with: pnpm --filter fluxer_app exec tsx --test src/features/forge/projects/ProjectPlace.test.ts

import assert from 'node:assert/strict';
import {describe, test} from 'node:test';
import {forgeViewOf} from '@app/features/forge/projects/ProjectHelpers';
import {
	FORGE_PLACE,
	guildProjectRouteOf,
	guildProjectShown,
	guildProjectsOf,
	isProjectsUnavailable,
	isSnowflake,
	linkableGuilds,
	type ProjectPlace,
	type ProjectSection,
	projectBasePath,
	projectPlaceOf,
	projectSectionPath,
} from '@app/features/forge/projects/ProjectPlace';
import {PERMISSIONS, type Permission, type ProjectSummary} from '@app/features/forge/projects/ProjectTypes';

const GUILD = '1234567890123456789';
const OTHER_GUILD = '987654321098765432';
const PAGE = '0b6a2c1e-5f1d-4c1a-9a62-6f3b2b1c9d10';
const inGuild: ProjectPlace = {kind: 'guild', guildId: GUILD};

const project = (overrides: Partial<ProjectSummary> = {}): ProjectSummary => ({
	id: 'p1',
	slug: 'chronix-br',
	name: 'Chronix BR',
	key: 'CHRBR',
	color: '#fc5d19',
	guild_id: GUILD,
	members: 3,
	my_permissions: ['project.view', 'cards.read', 'docs.read'],
	my_roles: ['r1'],
	...overrides,
});

describe('project addresses', () => {
	test('the base path in each place', () => {
		assert.equal(projectBasePath(FORGE_PLACE, 'chronix-br'), '/channels/@forge/p/chronix-br');
		assert.equal(projectBasePath(inGuild, 'chronix-br'), `/channels/${GUILD}/projects/chronix-br`);
		assert.equal(projectBasePath(inGuild, 'a b'), `/channels/${GUILD}/projects/a%20b`);
	});

	test('sections on the Forge tab are the Forge addresses', () => {
		assert.equal(projectSectionPath(FORGE_PLACE, 's', {kind: 'board'}), '/channels/@forge/p/s');
		assert.equal(projectSectionPath(FORGE_PLACE, 's', {kind: 'docs', page: null}), '/channels/@forge/p/s/docs');
		assert.equal(projectSectionPath(FORGE_PLACE, 's', {kind: 'docs', page: PAGE}), `/channels/@forge/p/s/docs/${PAGE}`);
		assert.equal(
			projectSectionPath(FORGE_PLACE, 's', {kind: 'settings', tab: 'roles'}),
			'/channels/@forge/p/s/settings/roles',
		);
	});

	test('sections in a server stay in the server, except settings', () => {
		assert.equal(projectSectionPath(inGuild, 's', {kind: 'board'}), `/channels/${GUILD}/projects/s`);
		assert.equal(projectSectionPath(inGuild, 's', {kind: 'docs', page: null}), `/channels/${GUILD}/projects/s/docs`);
		assert.equal(
			projectSectionPath(inGuild, 's', {kind: 'docs', page: PAGE}),
			`/channels/${GUILD}/projects/s/docs/${PAGE}`,
		);
		assert.equal(projectSectionPath(inGuild, 's', {kind: 'settings', tab: 'general'}), '/channels/@forge/p/s/settings');
	});

	test('every server address reads back as itself', () => {
		const sections: Array<Extract<ProjectSection, {kind: 'board' | 'docs'}>> = [
			{kind: 'board'},
			{kind: 'docs', page: null},
			{kind: 'docs', page: PAGE},
		];
		for (const section of sections) {
			const path = projectSectionPath(inGuild, 'chronix-br', section);
			assert.deepEqual(guildProjectRouteOf(path), {guildId: GUILD, slug: 'chronix-br', section});
			assert.deepEqual(projectPlaceOf(path), inGuild);
		}
	});

	test('Forge addresses keep reading as Forge views', () => {
		const path = projectSectionPath(FORGE_PLACE, 'chronix-br', {kind: 'docs', page: PAGE});
		assert.deepEqual(forgeViewOf(path), {kind: 'docs', slug: 'chronix-br', page: PAGE});
		assert.deepEqual(projectPlaceOf(path), FORGE_PLACE);
	});

	test('channel, member and other addresses are not project addresses', () => {
		for (const path of [
			`/channels/${GUILD}`,
			`/channels/${GUILD}/projects`,
			`/channels/${GUILD}/444555666777888999`,
			`/channels/${GUILD}/444555666777888999/111222333444555666`,
			`/channels/${GUILD}/members`,
			`/channels/${GUILD}/projects/s/settings`,
			`/channels/${GUILD}/projects/s/docs/a/b`,
			'/channels/@me/projects/s',
			'/channels/@favorites/projects/s',
			'/channels/@forge/projects/s',
			'/channels/@forge/p/s',
		]) {
			assert.equal(guildProjectRouteOf(path), null, path);
			assert.deepEqual(projectPlaceOf(path), FORGE_PLACE, path);
		}
	});

	test('snowflakes', () => {
		assert.ok(isSnowflake(GUILD));
		assert.ok(!isSnowflake('@me'));
		assert.ok(!isSnowflake('projects'));
		assert.ok(!isSnowflake(''));
		assert.ok(!isSnowflake('123456789012345678901'));
	});
});

describe('projects in a server', () => {
	test('linked projects the person can see, by name', () => {
		const projects = [
			project({id: 'p2', slug: 'zeta', name: 'Zeta'}),
			project({id: 'p1', slug: 'alpha', name: 'Alpha'}),
			project({id: 'p3', slug: 'other', name: 'Other', guild_id: OTHER_GUILD}),
			project({id: 'p4', slug: 'none', name: 'None', guild_id: null}),
		];
		assert.deepEqual(
			guildProjectsOf(projects, GUILD).map((entry) => entry.project.slug),
			['alpha', 'zeta'],
		);
		assert.deepEqual(guildProjectsOf(projects, '111'), []);
	});

	test('board and docs follow cards.read and docs.read', () => {
		const only = (permissions: Array<Permission>) =>
			guildProjectsOf([project({my_permissions: permissions})], GUILD).map(({board, docs}) => ({board, docs}));
		assert.deepEqual(only(['project.view', 'cards.read']), [{board: true, docs: false}]);
		assert.deepEqual(only(['project.view', 'docs.read']), [{board: false, docs: true}]);
		assert.deepEqual(only([...PERMISSIONS]), [{board: true, docs: true}]);
		// Nothing to open, or no project.view: not listed at all.
		assert.deepEqual(only(['project.view']), []);
		assert.deepEqual(only(['cards.read', 'docs.read']), []);
		assert.deepEqual(only([]), []);
	});

	test('a server address shows the project only where it is linked and readable', () => {
		const projects = [project({my_permissions: ['project.view', 'docs.read']})];
		assert.ok(guildProjectShown(projects, GUILD, 'chronix-br', {kind: 'docs', page: null}));
		assert.ok(!guildProjectShown(projects, GUILD, 'chronix-br', {kind: 'board'}));
		assert.ok(!guildProjectShown(projects, OTHER_GUILD, 'chronix-br', {kind: 'docs', page: null}));
		assert.ok(!guildProjectShown(projects, GUILD, 'unknown', {kind: 'docs', page: null}));
		assert.ok(!guildProjectShown([], GUILD, 'chronix-br', {kind: 'board'}));
	});
});

describe('servers a project can be linked to', () => {
	const guilds = [
		{id: '3', name: 'Charlie'},
		{id: '1', name: 'alpha'},
		{id: '2', name: 'Bravo'},
		{id: '4', name: 'Delta', unavailable: true},
		{id: '5', name: 'Echo', visiting: true},
		{id: '6', name: 'Foxtrot'},
	];
	const manages = new Set(['1', '2', '3', '4', '5']);

	test('managed, joined and available ones, by name', () => {
		const ids = linkableGuilds(guilds, (guild) => manages.has(guild.id), null).map((guild) => guild.id);
		assert.deepEqual(ids, ['1', '2', '3']);
	});

	test('less the one it is linked to', () => {
		const ids = linkableGuilds(guilds, (guild) => manages.has(guild.id), '2').map((guild) => guild.id);
		assert.deepEqual(ids, ['1', '3']);
	});

	test('none when the person manages none', () => {
		assert.deepEqual(
			linkableGuilds(guilds, () => false, null),
			[],
		);
	});
});

test('projects unavailable: the bridge says so, or the route is missing', () => {
	assert.ok(isProjectsUnavailable({status: 503, code: 'projects_unavailable'}));
	assert.ok(isProjectsUnavailable({status: 404, code: null}));
	assert.ok(!isProjectsUnavailable({status: 500, code: null}));
	assert.ok(!isProjectsUnavailable({status: null, code: null}));
	assert.ok(!isProjectsUnavailable(null));
});
