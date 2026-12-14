// SPDX-License-Identifier: AGPL-3.0-or-later

// Run with: pnpm --filter fluxer_app exec tsx --test src/features/forge/board/BoardHelpers.test.ts

import assert from 'node:assert/strict';
import {describe, test} from 'node:test';
import {
	applyMove,
	CARD_LIMITS,
	type CardFields,
	type CardFilter,
	cardByteSize,
	cardChanges,
	cardMatches,
	cardsByStage,
	checklistProgress,
	cleanFields,
	dropBefore,
	EMPTY_FILTER,
	fieldsOfCard,
	fitsImageTarget,
	formatDue,
	httpAddress,
	imageDisplaySrc,
	initialImageScale,
	isAcceptedImageFile,
	isDataImage,
	isOverdue,
	moveRequest,
	newCardFields,
	parentChoices,
	parseTags,
	scaledSize,
	validateCard,
} from '@app/features/forge/board/BoardHelpers';
import type {Card, CardSummary, Person} from '@app/features/forge/projects/ProjectTypes';

const ANA: Person = {id: 'u1', username: 'ana', global_name: 'Ana Souza', avatar: null, discord: null};
const CAIO: Person = {id: 'u2', username: 'caio', global_name: null, avatar: null, discord: null};

function summary(overrides: Partial<CardSummary>): CardSummary {
	return {
		id: `c${overrides.number ?? 1}`,
		number: 1,
		ref: `CHX-${overrides.number ?? 1}`,
		title: 'Card',
		type: 'task',
		stage: 'backlog',
		area: '',
		priority: 'normal',
		assignee: null,
		due: '',
		tags: [],
		servers: [],
		blocked: false,
		parent: null,
		notes: '',
		links: 0,
		images: 0,
		checklist_total: 0,
		checklist_done: 0,
		comments: 0,
		pull_requests: 0,
		revision: 1,
		updated_at: '',
		...overrides,
	};
}

function card(overrides: Partial<Card> = {}): Card {
	return {
		id: 'c1',
		number: 1,
		ref: 'CHX-1',
		title: 'Festa de lançamento',
		type: 'feature',
		stage: 'todo',
		area: 'Eventos',
		priority: 'high',
		assignee: ANA,
		due: '2026-12-31',
		tags: ['evento'],
		servers: ['BR'],
		parent: null,
		notes: 'Detalhes',
		revision: 4,
		updated_at: '',
		project: {slug: 'chronix', key: 'CHX'},
		blocked_reason: null,
		links: [{label: 'Doc', url: 'https://example.com/doc'}],
		checklist: [{text: 'Passo', done: false}],
		images: [],
		pull_requests: [],
		children: [],
		comments: [],
		pages: [],
		created_at: '',
		created_by: ANA,
		updated_by: ANA,
		checklist_total: 1,
		checklist_done: 0,
		...overrides,
	};
}

function fields(overrides: Partial<CardFields> = {}): CardFields {
	return {...fieldsOfCard(card()), ...overrides};
}

describe('filtering', () => {
	const cards = [
		summary({number: 1, title: 'Revisão do mapa', assignee: ANA, stage: 'review', type: 'bug', servers: ['BR']}),
		summary({number: 2, title: 'Trailer', area: 'Arte', notes: 'versão curta', tags: ['vídeo']}),
		summary({number: 3, title: 'Torneio', assignee: CAIO, stage: 'done', tags: ['pvp'], servers: ['ESP']}),
	];
	const numbers = (filter: Partial<CardFilter>, meId: string | null = 'u1') =>
		cards.filter((c) => cardMatches(c, {...EMPTY_FILTER, ...filter}, meId)).map((c) => c.number);

	test('search matches ref, title, assignee, notes and tags, ignoring case and accents', () => {
		assert.deepEqual(numbers({query: 'revisao'}), [1]);
		assert.deepEqual(numbers({query: 'ana souza'}), [1]);
		assert.deepEqual(numbers({query: 'caio'}), [3]);
		assert.deepEqual(numbers({query: 'versao'}), [2]);
		assert.deepEqual(numbers({query: 'VIDEO'}), [2]);
		assert.deepEqual(numbers({query: 'chx-3'}), [3]);
		assert.deepEqual(numbers({query: '  '}), [1, 2, 3]);
	});

	test('filters by area, type and game server', () => {
		assert.deepEqual(numbers({area: 'Arte'}), [2]);
		assert.deepEqual(numbers({type: 'bug'}), [1]);
		assert.deepEqual(numbers({server: 'ESP'}), [3]);
	});

	test('filters by assignee: me, nobody or one member', () => {
		assert.deepEqual(numbers({assignee: ':me'}), [1]);
		assert.deepEqual(numbers({assignee: ':me'}, null), []);
		assert.deepEqual(numbers({assignee: ':nobody'}), [2]);
		assert.deepEqual(numbers({assignee: 'u2'}), [3]);
	});

	test('groups cards into every stage, keeping board order and dropping unknown stages', () => {
		const lanes = cardsByStage(
			[summary({number: 1, stage: 'todo'}), summary({number: 2, stage: 'gone'}), summary({number: 3, stage: 'todo'})],
			['backlog', 'todo'],
			EMPTY_FILTER,
			null,
		);
		assert.deepEqual([...lanes.keys()], ['backlog', 'todo']);
		assert.deepEqual(lanes.get('backlog'), []);
		assert.deepEqual(
			lanes.get('todo')?.map((c) => c.number),
			[1, 3],
		);
	});
});

describe('moving cards', () => {
	const board = [
		summary({number: 1, stage: 'todo'}),
		summary({number: 2, stage: 'todo'}),
		summary({number: 3, stage: 'todo'}),
		summary({number: 4, stage: 'done'}),
	];
	const todo = board.filter((c) => c.stage === 'todo');

	test('a drop lands above the card in its top half, below it otherwise', () => {
		assert.equal(dropBefore(todo, 2, true), 2);
		assert.equal(dropBefore(todo, 2, false), 3);
		assert.equal(dropBefore(todo, 3, false), null);
		assert.equal(dropBefore(todo, 99, false), null);
	});

	test('a move to the same place is no move', () => {
		assert.equal(moveRequest(board, 2, 'todo', 3), null);
		assert.equal(moveRequest(board, 2, 'todo', 2), null);
		assert.equal(moveRequest(board, 3, 'todo', null), null);
		assert.equal(moveRequest(board, 99, 'todo', null), null);
		assert.deepEqual(moveRequest(board, 3, 'todo', 1), {stage: 'todo', before: 1});
		assert.deepEqual(moveRequest(board, 1, 'done', null), {stage: 'done', before: null});
	});

	test('applyMove puts the card above `before`, or at the end of its stage', () => {
		const order = (cards: Array<CardSummary>) => cards.map((c) => `${c.number}${c.stage[0]}`);
		assert.deepEqual(order(applyMove(board, 3, 'todo', 1)), ['3t', '1t', '2t', '4d']);
		assert.deepEqual(order(applyMove(board, 1, 'done', null)), ['2t', '3t', '4d', '1d']);
		assert.deepEqual(order(applyMove(board, 4, 'todo', null)), ['1t', '2t', '3t', '4t']);
		assert.deepEqual(order(applyMove(board, 2, 'backlog', null)), ['1t', '3t', '4d', '2b']);
	});
});

describe('formatting', () => {
	test('formats due dates as dd/mm/yyyy', () => {
		assert.equal(formatDue('2026-03-09'), '09/03/2026');
		assert.equal(formatDue(''), '');
		assert.equal(formatDue('soon'), 'soon');
	});

	test('a due date before today is overdue', () => {
		assert.ok(isOverdue('2026-01-01', '2026-01-02'));
		assert.ok(!isOverdue('2026-01-02', '2026-01-02'));
		assert.ok(!isOverdue('', '2026-01-02'));
	});

	test('parses comma separated tags', () => {
		assert.deepEqual(parseTags(' a, #b ,, a , c '), ['a', 'b', 'c']);
		assert.deepEqual(parseTags(''), []);
	});

	test('checklist progress stays between 0 and 1', () => {
		assert.equal(checklistProgress(1, 4), 0.25);
		assert.equal(checklistProgress(0, 0), 0);
		assert.equal(checklistProgress(5, 4), 1);
	});
});

describe('addresses and images', () => {
	test('accepts only http and https addresses', () => {
		assert.equal(httpAddress('https://example.com/a'), 'https://example.com/a');
		assert.equal(httpAddress(' http://example.com '), 'http://example.com/');
		assert.equal(httpAddress('javascript:alert(1)'), '');
		assert.equal(httpAddress('ftp://example.com'), '');
		assert.equal(httpAddress('not a url'), '');
	});

	test('recognises data images and refuses other data URLs', () => {
		assert.ok(isDataImage('data:image/webp;base64,AAAA'));
		assert.ok(isDataImage('data:image/png;base64,iVBO+/='));
		assert.ok(!isDataImage('data:image/svg+xml;base64,AAAA'));
		assert.ok(!isDataImage('data:text/html;base64,AAAA'));
		assert.equal(imageDisplaySrc('data:image/svg+xml;base64,AAAA'), '');
		assert.equal(imageDisplaySrc('https://cdn.example/x.png'), 'https://cdn.example/x.png');
	});

	test('accepts PNG, JPEG and WebP files up to 12 MB', () => {
		assert.ok(isAcceptedImageFile('image/png', 1000));
		assert.ok(isAcceptedImageFile('image/jpeg', CARD_LIMITS.imageFileBytes));
		assert.ok(!isAcceptedImageFile('image/webp', CARD_LIMITS.imageFileBytes + 1));
		assert.ok(!isAcceptedImageFile('image/gif', 1000));
	});

	test('scales images down to 1280 px on the longest side, never up', () => {
		assert.equal(initialImageScale(2560, 1000), 0.5);
		assert.equal(initialImageScale(1000, 3840), 1 / 3);
		assert.equal(initialImageScale(800, 600), 1);
		assert.deepEqual(scaledSize(2560, 1000, 0.5), {width: 1280, height: 500});
		assert.deepEqual(scaledSize(3, 1, 0.01), {width: 1, height: 1});
	});

	test('the re-encode target is 200,000 characters', () => {
		assert.ok(fitsImageTarget('x'.repeat(200_000)));
		assert.ok(!fitsImageTarget('x'.repeat(200_001)));
	});
});

describe('validation', () => {
	test('a normal card and a new empty-area card pass', () => {
		assert.equal(validateCard(cleanFields(fields())), null);
		assert.equal(validateCard(cleanFields({...newCardFields('backlog', ''), title: 'Novo'})), null);
	});

	test('needs a title', () => {
		assert.deepEqual(validateCard(cleanFields(fields({title: '   '}))), {code: 'title_missing'});
	});

	test('checks text lengths', () => {
		assert.deepEqual(validateCard(fields({title: 'x'.repeat(161)})), {code: 'too_long', field: 'title', max: 160});
		assert.deepEqual(validateCard(fields({notes: 'x'.repeat(20_001)})), {
			code: 'too_long',
			field: 'notes',
			max: 20_000,
		});
		assert.equal(validateCard(fields({notes: 'x'.repeat(20_000)})), null);
		assert.equal(validateCard(fields({blocked_reason: 'x'.repeat(501)}))?.code, 'too_long');
		assert.equal(validateCard(fields({due: '31/12/2026'}))?.code, 'due_invalid');
	});

	test('checks tags, links, tasks, images and pull requests', () => {
		const check = (change: Partial<CardFields>) => validateCard(fields(change))?.code;
		assert.equal(check({tags: Array.from({length: 21}, (_, i) => `t${i}`)}), 'too_many_tags');
		assert.equal(check({tags: ['x'.repeat(49)]}), 'tag_too_long');
		assert.equal(check({links: [{label: 'Doc', url: 'javascript:alert(1)'}]}), 'link_invalid');
		assert.equal(check({links: [{label: 'Doc', url: 'https://example.com'}]}), undefined);
		assert.equal(check({checklist: [{text: '', done: false}]}), 'task_empty');
		assert.equal(check({checklist: [{text: 'x'.repeat(251), done: false}]}), 'task_too_long');
		assert.equal(check({images: [{caption: '', src: 'ftp://x'}]}), 'image_invalid');
		assert.equal(
			check({images: [{caption: '', src: `data:image/webp;base64,${'A'.repeat(CARD_LIMITS.imageDataUrl)}`}]}),
			'image_too_big',
		);
		assert.equal(
			check({images: Array.from({length: 9}, () => ({caption: '', src: 'https://example.com/a.png'}))}),
			'too_many_images',
		);
		assert.equal(check({pull_requests: ['not a link']}), 'pull_request_invalid');
		assert.equal(check({pull_requests: ['https://github.com/o/r/pull/1']}), undefined);
	});

	test('limits images, links and checklist together to 700,000 bytes', () => {
		const image = {caption: '', src: `data:image/webp;base64,${'A'.repeat(199_000)}`};
		const big = fields({images: [image, image, image, image]});
		assert.ok(cardByteSize(big) > CARD_LIMITS.cardBytes);
		assert.equal(validateCard(big)?.code, 'card_too_big');
	});

	test('cleanFields trims and drops empty link, image and pull request rows', () => {
		const cleaned = cleanFields(
			fields({
				title: '  Título  ',
				tags: [' a ', ''],
				links: [
					{label: ' ', url: ' '},
					{label: ' Doc ', url: ' https://x.example '},
				],
				images: [{caption: 'only a caption', src: ''}],
				checklist: [{text: ' passo ', done: true}],
				pull_requests: [' ', ' https://github.com/o/r/pull/2 '],
				blocked_reason: '  waiting  ',
			}),
		);
		assert.equal(cleaned.title, 'Título');
		assert.deepEqual(cleaned.tags, ['a']);
		assert.deepEqual(cleaned.links, [{label: 'Doc', url: 'https://x.example'}]);
		assert.deepEqual(cleaned.images, []);
		assert.deepEqual(cleaned.checklist, [{text: 'passo', done: true}]);
		assert.deepEqual(cleaned.pull_requests, ['https://github.com/o/r/pull/2']);
		assert.equal(cleaned.blocked_reason, 'waiting');
	});
});

describe('saving', () => {
	test('cardChanges sends only what changed', () => {
		const loaded = card();
		assert.deepEqual(cardChanges(loaded, fieldsOfCard(loaded)), {});
		assert.deepEqual(cardChanges(loaded, {...fieldsOfCard(loaded), title: 'Outro', assignee: null}), {
			title: 'Outro',
			assignee: null,
		});
		assert.deepEqual(cardChanges(loaded, {...fieldsOfCard(loaded), checklist: [{text: 'Passo', done: true}]}), {
			checklist: [{text: 'Passo', done: true}],
		});
	});

	test('a card cannot take itself or one of its sub-cards as parent', () => {
		const ref = (number: number) => ({number, ref: `CHX-${number}`, title: ''});
		const cards = [
			summary({number: 1}),
			summary({number: 2, parent: ref(1)}),
			summary({number: 3, parent: ref(2)}),
			summary({number: 4}),
		];
		assert.deepEqual(
			parentChoices(cards, 1).map((c) => c.number),
			[4],
		);
		assert.deepEqual(
			parentChoices(cards, 3).map((c) => c.number),
			[1, 2, 4],
		);
		assert.deepEqual(
			parentChoices(cards, null).map((c) => c.number),
			[1, 2, 3, 4],
		);
	});
});
