// SPDX-License-Identifier: AGPL-3.0-or-later

// Run with: pnpm --filter fluxer_app exec tsx --test src/features/forge/projects/ProjectHelpers.test.ts

import assert from 'node:assert/strict';
import {describe, test} from 'node:test';
import {
	can,
	canDeleteComment,
	canEditCard,
	claudeCodeCommand,
	cleanProjectFields,
	codexConfig,
	colorToNumber,
	forgeSubpath,
	forgeViewOf,
	groupTasksByProject,
	inviteLink,
	keyFromName,
	moveItem,
	nextActivityCursor,
	numberToColor,
	PERMISSION_GROUPS,
	type ProjectFields,
	parseOptionalCount,
	personName,
	readErrorBody,
	slugFromName,
	type TaskCard,
	togglePermission,
	validateProjectFields,
} from '@app/features/forge/projects/ProjectHelpers';
import {PERMISSIONS, type Person} from '@app/features/forge/projects/ProjectTypes';

const person = (overrides: Partial<Person> = {}): Person => ({
	id: 'u1',
	username: null,
	global_name: null,
	avatar: null,
	discord: null,
	...overrides,
});

describe('people and permissions', () => {
	test('a person is called by display name, then username, then Discord name', () => {
		assert.equal(personName(person({global_name: 'Ana', username: 'ana'}), '?'), 'Ana');
		assert.equal(personName(person({username: 'ana', discord: {id: 'd', name: 'ana#1'}}), '?'), 'ana');
		assert.equal(personName(person({discord: {id: 'd', name: 'ana_d'}}), '?'), 'ana_d');
		assert.equal(personName(person(), 'Unknown'), 'Unknown');
		assert.equal(personName(null, 'Unknown'), 'Unknown');
	});

	test('can checks one permission and tolerates a missing set', () => {
		assert.ok(can(['cards.read'], 'cards.read'));
		assert.ok(!can(['cards.read'], 'cards.edit'));
		assert.ok(!can(null, 'cards.read'));
	});

	test('cards.edit edits any card; cards.edit_own only cards one created or is assigned', () => {
		const me = person({id: 'me'});
		const other = person({id: 'other'});
		const mine = {created_by: me, assignee: null};
		const assigned = {created_by: other, assignee: me};
		const theirs = {created_by: other, assignee: other};
		assert.ok(canEditCard(['cards.edit'], theirs, 'me'));
		assert.ok(canEditCard(['cards.edit_own'], mine, 'me'));
		assert.ok(canEditCard(['cards.edit_own'], assigned, 'me'));
		assert.ok(!canEditCard(['cards.edit_own'], theirs, 'me'));
		assert.ok(!canEditCard(['cards.edit_own'], mine, null));
		assert.ok(!canEditCard(['cards.read'], mine, 'me'));
	});

	test('comments go away by their author or a member manager', () => {
		assert.ok(canDeleteComment([], 'me', 'me'));
		assert.ok(!canDeleteComment(['cards.comment'], 'other', 'me'));
		assert.ok(canDeleteComment(['members.manage'], 'other', 'me'));
	});

	test('the role editor lists every permission exactly once', () => {
		const listed = PERMISSION_GROUPS.flatMap((group) => group.permissions);
		assert.deepEqual([...listed].sort(), [...PERMISSIONS].sort());
	});

	test('togglePermission adds and removes, keeping the contract order', () => {
		assert.deepEqual(togglePermission(['cards.move', 'project.view'], 'cards.read'), [
			'project.view',
			'cards.read',
			'cards.move',
		]);
		assert.deepEqual(togglePermission(['project.view', 'cards.read'], 'project.view'), ['cards.read']);
	});
});

describe('project fields', () => {
	test('derives an address name from the project name', () => {
		assert.equal(slugFromName('Chronix BR'), 'chronix-br');
		assert.equal(slugFromName('  Ação & Reação!  '), 'acao-reacao');
		assert.equal(slugFromName(`${'x'.repeat(39)} y`), 'x'.repeat(39));
		assert.equal(slugFromName('***'), '');
	});

	test('derives a card key from the project name', () => {
		assert.equal(keyFromName('Incantum'), 'INCANT');
		assert.equal(keyFromName('Chronix BR'), 'CHRBR');
		assert.equal(keyFromName('Chronix Battle Royale'), 'CHRBATTL');
		assert.equal(keyFromName('7 Days'), 'DAYS');
		assert.equal(keyFromName('A'), 'AX');
		assert.equal(keyFromName(''), '');
	});

	const fields = (overrides: Partial<ProjectFields> = {}): ProjectFields => ({
		name: 'Chronix BR',
		slug: 'chronix-br',
		key: 'CHRBR',
		color: '#fc5d19',
		servers: [{code: 'BR', name: 'Brasil'}],
		...overrides,
	});

	test('cleans what people typed', () => {
		const cleaned = cleanProjectFields(
			fields({
				name: ' Chronix ',
				key: ' chr ',
				servers: [
					{code: ' br ', name: ''},
					{code: '', name: ' '},
				],
			}),
		);
		assert.equal(cleaned.name, 'Chronix');
		assert.equal(cleaned.key, 'CHR');
		assert.deepEqual(cleaned.servers, [{code: 'BR', name: 'BR'}]);
	});

	test('validates the way the bridge does', () => {
		assert.equal(validateProjectFields(fields()), null);
		assert.equal(validateProjectFields(fields({name: ''})), 'name_missing');
		assert.equal(validateProjectFields(fields({slug: 'Chronix'})), 'slug_invalid');
		assert.equal(validateProjectFields(fields({slug: '-chronix'})), 'slug_invalid');
		assert.equal(validateProjectFields(fields({key: '1CHR'})), 'key_invalid');
		assert.equal(validateProjectFields(fields({key: 'C'})), 'key_invalid');
		assert.equal(validateProjectFields(fields({key: 'CHRONIXBR'})), 'key_invalid');
		assert.equal(validateProjectFields(fields({servers: [{code: 'BR-1', name: 'x'}]})), 'server_code_invalid');
		assert.equal(
			validateProjectFields(
				fields({
					servers: [
						{code: 'BR', name: 'a'},
						{code: 'BR', name: 'b'},
					],
				}),
			),
			'server_repeated',
		);
	});

	test('reads optional counts', () => {
		assert.equal(parseOptionalCount(' ', 10), null);
		assert.equal(parseOptionalCount('7', 10), 7);
		assert.equal(parseOptionalCount('0', 10), undefined);
		assert.equal(parseOptionalCount('11', 10), undefined);
		assert.equal(parseOptionalCount('2.5', 10), undefined);
		assert.equal(parseOptionalCount('-1', 10), undefined);
	});

	test('converts colours for the picker', () => {
		assert.equal(colorToNumber('#fc5d19'), 0xfc5d19);
		assert.equal(colorToNumber('nope'), 0);
		assert.equal(numberToColor(0xfc5d19), '#fc5d19');
		assert.equal(numberToColor(0x00000f), '#00000f');
	});

	test('moves rows up and down', () => {
		assert.deepEqual(moveItem(['a', 'b', 'c'], 2, -1), ['a', 'c', 'b']);
		assert.deepEqual(moveItem(['a', 'b', 'c'], 0, 1), ['b', 'a', 'c']);
		assert.deepEqual(moveItem(['a', 'b', 'c'], 0, -1), ['a', 'b', 'c']);
		assert.deepEqual(moveItem(['a', 'b', 'c'], 2, 1), ['a', 'b', 'c']);
	});
});

describe('addresses', () => {
	test('reads the Forge view from the address', () => {
		assert.deepEqual(forgeViewOf('/channels/@forge'), {kind: 'home'});
		assert.deepEqual(forgeViewOf('/channels/@forge/'), {kind: 'home'});
		assert.deepEqual(forgeViewOf('/channels/@forge/tasks'), {kind: 'tasks'});
		assert.deepEqual(forgeViewOf('/channels/@forge/inbox'), {kind: 'staff', section: 'inbox'});
		assert.deepEqual(forgeViewOf('/channels/@forge/p/chronix-br'), {kind: 'project', slug: 'chronix-br'});
		assert.deepEqual(forgeViewOf('/channels/@forge/p/chronix-br/settings'), {
			kind: 'settings',
			slug: 'chronix-br',
			tab: 'general',
		});
		assert.deepEqual(forgeViewOf('/channels/@forge/p/chronix-br/settings/roles'), {
			kind: 'settings',
			slug: 'chronix-br',
			tab: 'roles',
		});
		assert.deepEqual(forgeViewOf('/channels/@forge/p/x/settings/nope'), {kind: 'settings', slug: 'x', tab: 'general'});
		assert.deepEqual(forgeViewOf('/channels/@forge/p/chronix-br/docs'), {kind: 'docs', slug: 'chronix-br', page: null});
		assert.deepEqual(forgeViewOf('/channels/@forge/p/chronix-br/docs/0b6a2c1e-5f1d-4c1a-9a62-6f3b2b1c9d10'), {
			kind: 'docs',
			slug: 'chronix-br',
			page: '0b6a2c1e-5f1d-4c1a-9a62-6f3b2b1c9d10',
		});
		assert.deepEqual(forgeViewOf('/channels/@forge/p/chronix-br/docs/a/b'), {kind: 'home'});
		assert.deepEqual(forgeViewOf('/channels/@forge/join/Ab_9-x'), {kind: 'join', code: 'Ab_9-x'});
		assert.deepEqual(forgeViewOf('/channels/@forge/board'), {kind: 'home'});
		assert.deepEqual(forgeViewOf('/channels/@forge/p'), {kind: 'home'});
		assert.deepEqual(forgeViewOf('/channels/@me'), {kind: 'home'});
	});

	test('builds the address of every view, and reads it back', () => {
		const views = [
			{kind: 'tasks'},
			{kind: 'staff', section: 'players'},
			{kind: 'project', slug: 'chronix-br'},
			{kind: 'settings', slug: 'chronix-br', tab: 'general'},
			{kind: 'settings', slug: 'chronix-br', tab: 'invites'},
			{kind: 'docs', slug: 'chronix-br', page: null},
			{kind: 'docs', slug: 'chronix-br', page: 'a1b2'},
			{kind: 'join', code: 'abc'},
		] as const;
		for (const view of views) assert.deepEqual(forgeViewOf(`/channels/@forge/${forgeSubpath(view)}`), view);
		assert.equal(forgeSubpath({kind: 'home'}), undefined);
		assert.equal(forgeSubpath({kind: 'settings', slug: 's', tab: 'general'}), 'p/s/settings');
		assert.equal(forgeSubpath({kind: 'docs', slug: 's', page: null}), 'p/s/docs');
		assert.equal(forgeSubpath({kind: 'docs', slug: 's', page: 'x'}), 'p/s/docs/x');
	});

	test('builds invite links', () => {
		assert.equal(inviteLink('https://hub.example/', 'aB_1'), 'https://hub.example/channels/@forge/join/aB_1');
	});

	test('builds the MCP config snippets', () => {
		assert.equal(
			claudeCodeCommand('https://hub.example/mcp', 'k1'),
			'claude mcp add --transport http forge-hub https://hub.example/mcp --header "X-Forge-Key: k1"',
		);
		assert.equal(
			codexConfig('https://hub.example/mcp', 'k1'),
			'[mcp_servers.forge-hub]\nurl = "https://hub.example/mcp"\nhttp_headers = { "X-Forge-Key" = "k1" }',
		);
	});
});

describe('lists', () => {
	test('groups My tasks by project, in first-seen order', () => {
		const project = (slug: string) => ({slug, name: slug, key: slug.toUpperCase(), color: '#000000'});
		const task = (id: string, slug: string) => ({id, project: project(slug)}) as unknown as TaskCard;
		const groups = groupTasksByProject([task('1', 'b'), task('2', 'a'), task('3', 'b')]);
		assert.deepEqual(
			groups.map((group) => [group.project.slug, group.cards.map((card) => card.id)]),
			[
				['b', ['1', '3']],
				['a', ['2']],
			],
		);
	});

	test('the next activity page starts before the last entry', () => {
		assert.equal(nextActivityCursor([{id: 90}, {id: 41}]), 41);
		assert.equal(nextActivityCursor([]), null);
	});

	test('reads the bridge error body', () => {
		assert.deepEqual(readErrorBody({code: 'conflict', message: 'Changed.'}), {code: 'conflict', message: 'Changed.'});
		assert.deepEqual(readErrorBody({code: 'invalid'}), {code: 'invalid', message: ''});
		assert.equal(readErrorBody('oops'), null);
		assert.equal(readErrorBody(null), null);
		assert.equal(readErrorBody({message: 'no code'}), null);
	});
});
