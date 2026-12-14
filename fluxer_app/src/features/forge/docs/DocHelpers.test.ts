// SPDX-License-Identifier: AGPL-3.0-or-later

// Run with: pnpm --filter fluxer_app exec tsx --test src/features/forge/docs/DocHelpers.test.ts

import assert from 'node:assert/strict';
import {describe, test} from 'node:test';
import {
	blocksToText,
	buildTree,
	cardMentionView,
	descendantIds,
	dropPlace,
	dropZoneAt,
	featureSectionBlocks,
	fileIdOf,
	isAllowedLink,
	matchCards,
	matchPages,
	movePage,
	movePlaces,
	pageMentionView,
	parseCardNumber,
	pathTo,
	snippetParts,
	visibleRows,
	withAccessEntry,
	withoutAccessEntry,
	withoutSubtree,
} from '@app/features/forge/docs/DocHelpers';
import type {PageAccessEntry, PageCard, PageNode} from '@app/features/forge/docs/DocTypes';
import type {CardSummary, Stage} from '@app/features/forge/projects/ProjectTypes';

function page(id: string, parent: string | null, position: number, title = id): PageNode {
	return {id, parent_id: parent, position, title, icon: null, restricted: false};
}

// a
// ├── a1
// │   └── a1x
// └── a2
// b
const PAGES: Array<PageNode> = [
	page('b', null, 1),
	page('a2', 'a', 1),
	page('a', null, 0),
	page('a1x', 'a1', 0),
	page('a1', 'a', 0),
];

/** Each parent's children in order, for comparing trees. */
function shape(pages: ReadonlyArray<PageNode>): Record<string, Array<string>> {
	const result: Record<string, Array<string>> = {};
	for (const node of [...pages].sort((x, y) => x.position - y.position)) {
		const key = node.parent_id ?? 'top';
		result[key] = [...(result[key] ?? []), node.id];
	}
	return result;
}

describe('isAllowedLink', () => {
	test('allows the web, mail and the app under /channels/', () => {
		assert.equal(isAllowedLink('https://example.com/x'), true);
		assert.equal(isAllowedLink('HTTP://example.com'), true);
		assert.equal(isAllowedLink('mailto:someone@example.com'), true);
		assert.equal(isAllowedLink('/channels/@forge/p/demo/docs/123'), true);
	});
	test('refuses everything else', () => {
		for (const href of [
			'javascript:alert(1)',
			'data:text/html,hi',
			'ftp://example.com',
			'//evil.example',
			'/other/place',
			'/channels/../admin',
			'/channels/%2e%2e/admin',
			'/channels/%2F%2Fevil',
			'/channels//evil.example',
			'/channels\\..\\x',
			'channels/x',
			'',
			42,
			null,
		]) {
			assert.equal(isAllowedLink(href), false, String(href));
		}
	});
});

describe('tree', () => {
	test('buildTree orders siblings by position and nests children', () => {
		const tree = buildTree(PAGES);
		assert.deepEqual(
			tree.map((node) => node.id),
			['a', 'b'],
		);
		assert.deepEqual(
			tree[0].children.map((node) => node.id),
			['a1', 'a2'],
		);
		assert.deepEqual(
			tree[0].children[0].children.map((node) => node.id),
			['a1x'],
		);
	});

	test('buildTree survives a cycle and a missing parent', () => {
		const tree = buildTree([page('x', 'y', 0), page('y', 'x', 0), page('z', 'gone', 0)]);
		// Nothing is lost and nothing loops: pages whose parent can't be reached show at the top.
		const ids = new Set<string>();
		const walk = (nodes: typeof tree) => {
			for (const node of nodes) {
				assert.equal(ids.has(node.id), false);
				ids.add(node.id);
				walk(node.children);
			}
		};
		walk(tree);
		assert.ok(ids.has('z'));
	});

	test('descendantIds and pathTo', () => {
		assert.deepEqual([...descendantIds(PAGES, 'a')].sort(), ['a1', 'a1x', 'a2']);
		assert.deepEqual(
			pathTo(PAGES, 'a1x').map((node) => node.id),
			['a', 'a1', 'a1x'],
		);
		assert.deepEqual(pathTo(PAGES, 'nope'), []);
	});

	test('visibleRows hides what is below a closed row', () => {
		const rows = visibleRows(buildTree(PAGES), new Set(['a1']));
		assert.deepEqual(
			rows.map((row) => `${row.node.id}:${row.depth}:${row.position}/${row.setSize}`),
			['a:0:1/2', 'a1:1:1/2', 'a2:1:2/2', 'b:0:2/2'],
		);
	});

	test('dropZoneAt', () => {
		assert.equal(dropZoneAt(0.1, false), 'before');
		assert.equal(dropZoneAt(0.5, false), 'inside');
		assert.equal(dropZoneAt(0.9, false), 'after');
		// An open row's lower edge leads to its first sub-page, so it is "inside".
		assert.equal(dropZoneAt(0.9, true), 'inside');
	});

	test('dropPlace', () => {
		assert.deepEqual(dropPlace(PAGES, 'b', 'a', 'before'), {parent_id: null, position: 0});
		assert.deepEqual(dropPlace(PAGES, 'b', 'a', 'inside'), {parent_id: 'a', position: 2});
		assert.deepEqual(dropPlace(PAGES, 'a2', 'a1', 'before'), {parent_id: 'a', position: 0});
		assert.deepEqual(dropPlace(PAGES, 'a1x', 'b', 'after'), {parent_id: null, position: 2});
		// Where it already is, onto itself, or below itself: not a move.
		assert.equal(dropPlace(PAGES, 'a1', 'a2', 'before'), null);
		assert.equal(dropPlace(PAGES, 'a', 'a', 'inside'), null);
		assert.equal(dropPlace(PAGES, 'a', 'a1x', 'inside'), null);
		assert.equal(dropPlace(PAGES, 'a', 'gone', 'inside'), null);
	});

	test('movePage renumbers the old and the new siblings', () => {
		const moved = movePage(PAGES, 'a1', {parent_id: null, position: 1});
		assert.deepEqual(shape(moved), {top: ['a', 'a1', 'b'], a: ['a2'], a1: ['a1x']});
		const reordered = movePage(PAGES, 'a2', {parent_id: 'a', position: 0});
		assert.deepEqual(shape(reordered), {top: ['a', 'b'], a: ['a2', 'a1'], a1: ['a1x']});
		// Under itself: nothing changes.
		assert.deepEqual(shape(movePage(PAGES, 'a', {parent_id: 'a1x', position: 0})), shape(PAGES));
		// Past the end: last.
		assert.deepEqual(shape(movePage(PAGES, 'b', {parent_id: 'a', position: 99})).a, ['a1', 'a2', 'b']);
	});

	test('withoutSubtree and movePlaces', () => {
		assert.deepEqual(
			withoutSubtree(PAGES, 'a1')
				.map((node) => node.id)
				.sort(),
			['a', 'a2', 'b'],
		);
		const places = movePlaces(PAGES, 'a1');
		assert.deepEqual(
			places.map((place) => `${place.node.id}:${place.depth}:${place.allowed}`),
			['a:0:true', 'a1:1:false', 'a1x:2:false', 'a2:1:true', 'b:0:true'],
		);
	});
});

describe('search snippets', () => {
	test('snippetParts splits on the markers', () => {
		assert.deepEqual(snippetParts('the \u0002potion\u0003 system and \u0002potions\u0003'), [
			{text: 'the ', match: false},
			{text: 'potion', match: true},
			{text: ' system and ', match: false},
			{text: 'potions', match: true},
		]);
		assert.deepEqual(snippetParts(''), []);
		assert.deepEqual(snippetParts('plain'), [{text: 'plain', match: false}]);
		// An unclosed marker still shows its words.
		assert.deepEqual(snippetParts('a \u0002b'), [
			{text: 'a ', match: false},
			{text: 'b', match: true},
		]);
	});
});

describe('mention menus', () => {
	const pages = [page('1', null, 0, 'Potion System'), page('2', null, 1, 'Poções'), page('3', null, 2, 'Spells')];

	test('matchPages ignores case and accents, and leaves out the open page', () => {
		assert.deepEqual(
			matchPages(pages, 'po', null).map((node) => node.id),
			['2', '1'],
		);
		assert.deepEqual(
			matchPages(pages, 'pocoes', null).map((node) => node.id),
			['2'],
		);
		assert.deepEqual(
			matchPages(pages, '', '3').map((node) => node.id),
			['2', '1'],
		);
		assert.equal(matchPages(pages, '', null, 1).length, 1);
	});

	test('matchCards by number, ref or title, last changed first', () => {
		const card = (number: number, title: string, updated: string) =>
			({number, ref: `CRX-${number}`, title, updated_at: updated}) as Pick<
				CardSummary,
				'ref' | 'title' | 'number' | 'updated_at'
			>;
		const cards = [card(1, 'Brew the draught', '2026-01-01'), card(12, 'Fix the cauldron', '2026-02-01')];
		assert.deepEqual(
			matchCards(cards, '').map((c) => c.number),
			[12, 1],
		);
		assert.deepEqual(
			matchCards(cards, '#1').map((c) => c.number),
			[1],
		);
		assert.deepEqual(
			matchCards(cards, 'crx-12').map((c) => c.number),
			[12],
		);
		assert.deepEqual(
			matchCards(cards, 'draught').map((c) => c.number),
			[1],
		);
	});

	test('parseCardNumber', () => {
		assert.equal(parseCardNumber('12', 'CRX'), 12);
		assert.equal(parseCardNumber(' #12 ', 'CRX'), 12);
		assert.equal(parseCardNumber('crx-12', 'CRX'), 12);
		assert.equal(parseCardNumber('ABC-12', 'CRX'), null);
		assert.equal(parseCardNumber('0', 'CRX'), null);
		assert.equal(parseCardNumber('twelve', 'CRX'), null);
	});
});

describe('references', () => {
	const tree = new Map([['p1', page('p1', null, 0, 'Live title')]]);

	test('pageMentionView prefers the tree, then the resolved reference', () => {
		assert.deepEqual(pageMentionView('p1', tree, {p1: {id: 'p1', title: 'Old', icon: null}}, false), {
			kind: 'page',
			id: 'p1',
			title: 'Live title',
			icon: null,
		});
		assert.deepEqual(pageMentionView('p2', tree, {p2: {id: 'p2', title: 'Other project', icon: '📘'}}, false), {
			kind: 'page',
			id: 'p2',
			title: 'Other project',
			icon: '📘',
		});
		assert.deepEqual(pageMentionView('p3', tree, {}, false), {kind: 'missing', reason: 'no_access'});
		assert.deepEqual(pageMentionView('p3', tree, {}, true), {kind: 'missing', reason: 'deleted'});
		// Inherited object keys are not references.
		assert.equal(pageMentionView('constructor', new Map(), {}, false).kind, 'missing');
	});

	test('cardMentionView prefers the resolved card, then the board', () => {
		const resolved: Record<string, PageCard> = {
			c1: {
				id: 'c1',
				number: 1,
				ref: 'CRX-1',
				title: 'Resolved',
				type: 'feature',
				stage: 'doing',
				stage_name: 'Doing',
				assignee: null,
				blocked: true,
				servers: [],
			} as PageCard,
		};
		const stages = [{id: 'todo', name: 'To do'}] as Array<Stage>;
		const board = [
			{id: 'c2', number: 2, ref: 'CRX-2', title: 'On the board', stage: 'todo', blocked: false},
		] as Array<CardSummary>;
		assert.deepEqual(cardMentionView('c1', resolved, board, stages), {
			kind: 'card',
			id: 'c1',
			number: 1,
			ref: 'CRX-1',
			title: 'Resolved',
			stageName: 'Doing',
			blocked: true,
		});
		assert.equal(cardMentionView('c2', resolved, board, stages).kind, 'card');
		assert.deepEqual(cardMentionView('c3', resolved, board, stages), {kind: 'missing'});
	});
});

describe('files, access and content', () => {
	test('fileIdOf', () => {
		const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
		assert.equal(fileIdOf(`/forge/files/${id}`), id);
		assert.equal(fileIdOf(`/forge/files/${id}/x`), null);
		assert.equal(fileIdOf('/forge/files/../secret'), null);
		assert.equal(fileIdOf(`https://evil.example/forge/files/${id}`), null);
	});

	test('withAccessEntry adds once and changes the level', () => {
		const one = withAccessEntry<PageAccessEntry>([], {kind: 'role', id: 'r1', level: 'read'});
		assert.deepEqual(one, [{kind: 'role', id: 'r1', level: 'read'}]);
		const two = withAccessEntry(one, {kind: 'user', id: 'r1', level: 'edit'});
		assert.equal(two.length, 2);
		assert.deepEqual(withAccessEntry(two, {kind: 'role', id: 'r1', level: 'edit'})[0], {
			kind: 'role',
			id: 'r1',
			level: 'edit',
		});
		assert.deepEqual(withoutAccessEntry(two, 'role', 'r1'), [{kind: 'user', id: 'r1', level: 'edit'}]);
	});

	test('featureSectionBlocks and blocksToText', () => {
		const blocks = featureSectionBlocks();
		assert.equal(blocks.filter((block) => block.type === 'heading').length, 6);
		assert.equal(blocksToText(blocks), 'Objective\nScope\nBehavior\nAcceptance criteria\nOpen questions\nLinked work');
		assert.equal(
			blocksToText([
				{
					type: 'paragraph',
					content: [
						{type: 'text', text: 'See'},
						{type: 'pageMention', props: {pageId: 'x'}},
						{type: 'text', text: 'for more'},
					],
				},
			]),
			'See for more',
		);
	});
});
