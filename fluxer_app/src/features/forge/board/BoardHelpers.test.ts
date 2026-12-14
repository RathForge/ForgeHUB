// SPDX-License-Identifier: AGPL-3.0-or-later

// Run with: pnpm --filter fluxer_app exec tsx --test src/features/forge/board/BoardHelpers.test.ts

import assert from 'node:assert/strict';
import {describe, test} from 'node:test';
import {
	type CardFilter,
	cardMatches,
	cardsByStage,
	checklistProgress,
	claudeCodeCommand,
	cleanFields,
	codexConfig,
	detailsByteSize,
	emptyDetails,
	fitsImageTarget,
	formatDue,
	httpAddress,
	imageDisplaySrc,
	initialImageScale,
	isAcceptedImageFile,
	isDataImage,
	parseTags,
	readErrorBody,
	scaledSize,
	validateCard,
} from '@app/features/forge/board/BoardHelpers';
import {BOARD_LIMITS, type CardFields, type CardSummary, STAGES} from '@app/features/forge/board/BoardTypes';

function summary(overrides: Partial<CardSummary>): CardSummary {
	return {
		id: 'c1',
		title: 'Card',
		area: 'Eventos',
		stage: 'ideas',
		owner: '',
		due: '',
		notes: '',
		revision: 1,
		priority: 'normal',
		tags: [],
		links: 0,
		images: 0,
		checklist_total: 0,
		checklist_done: 0,
		updated_at: '',
		updated_by: '',
		...overrides,
	};
}

function fields(overrides: Partial<CardFields> = {}): CardFields {
	return {
		title: 'Festa de lançamento',
		area: 'Eventos',
		stage: 'planned',
		owner: 'Ana',
		due: '2026-12-31',
		notes: '',
		details: emptyDetails(),
		...overrides,
	};
}

const ALL: CardFilter = {area: '', query: '', priority: ''};

describe('filtering', () => {
	const cards = [
		summary({id: 'a', title: 'Revisão do mapa', owner: 'Bruna', stage: 'review', priority: 'urgent'}),
		summary({id: 'b', title: 'Trailer', area: 'Arte', notes: 'versão curta', tags: ['vídeo']}),
		summary({id: 'c', title: 'Torneio', owner: 'Caio', stage: 'done', tags: ['pvp']}),
	];

	test('matches title, owner, notes and tags, ignoring case and accents', () => {
		const ids = (query: string) => cards.filter((c) => cardMatches(c, {...ALL, query})).map((c) => c.id);
		assert.deepEqual(ids('revisao'), ['a']);
		assert.deepEqual(ids('BRUNA'), ['a']);
		assert.deepEqual(ids('versao'), ['b']);
		assert.deepEqual(ids('video'), ['b']);
		assert.deepEqual(ids('pvp'), ['c']);
		assert.deepEqual(ids('  '), ['a', 'b', 'c']);
		assert.deepEqual(ids('nada'), []);
	});

	test('filters by area and priority', () => {
		assert.deepEqual(
			cards.filter((c) => cardMatches(c, {...ALL, area: 'Arte'})).map((c) => c.id),
			['b'],
		);
		assert.deepEqual(
			cards.filter((c) => cardMatches(c, {...ALL, priority: 'urgent'})).map((c) => c.id),
			['a'],
		);
	});

	test('groups cards into every stage, keeping board order', () => {
		const lanes = cardsByStage([...cards, summary({id: 'd', stage: 'review'})], STAGES, ALL);
		assert.deepEqual([...lanes.keys()], [...STAGES]);
		assert.deepEqual(
			lanes.get('review')?.map((c) => c.id),
			['a', 'd'],
		);
		assert.deepEqual(lanes.get('planned'), []);
	});
});

describe('formatting', () => {
	test('formats due dates as dd/mm/yyyy', () => {
		assert.equal(formatDue('2026-03-09'), '09/03/2026');
		assert.equal(formatDue(''), '');
		assert.equal(formatDue('soon'), 'soon');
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

	test('builds the MCP config snippets', () => {
		assert.equal(
			claudeCodeCommand('https://hub.example/mcp', 'k1'),
			'claude mcp add --transport http forge-board https://hub.example/mcp --header "X-Forge-Key: k1"',
		);
		assert.equal(
			codexConfig('https://hub.example/mcp', 'k1'),
			'[mcp_servers.forge-board]\nurl = "https://hub.example/mcp"\nhttp_headers = { "X-Forge-Key" = "k1" }',
		);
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
		assert.ok(isAcceptedImageFile('image/jpeg', BOARD_LIMITS.imageFileBytes));
		assert.ok(!isAcceptedImageFile('image/webp', BOARD_LIMITS.imageFileBytes + 1));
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
	test('a normal card passes', () => {
		assert.equal(validateCard(cleanFields(fields())), null);
	});

	test('needs a title and an area', () => {
		assert.deepEqual(validateCard(cleanFields(fields({title: '   '}))), {code: 'title_missing'});
		assert.deepEqual(validateCard(cleanFields(fields({area: ''}))), {code: 'area_missing'});
	});

	test('checks text lengths', () => {
		assert.deepEqual(validateCard(fields({title: 'x'.repeat(161)})), {code: 'too_long', field: 'title', max: 160});
		assert.deepEqual(validateCard(fields({notes: 'x'.repeat(4001)})), {code: 'too_long', field: 'notes', max: 4000});
		assert.equal(validateCard(fields({notes: 'x'.repeat(4000)})), null);
	});

	test('checks tags, links, tasks and images', () => {
		const details = emptyDetails();
		const check = (change: Partial<typeof details>) => validateCard(fields({details: {...details, ...change}}))?.code;
		assert.equal(check({tags: Array.from({length: 21}, (_, i) => `t${i}`)}), 'too_many_tags');
		assert.equal(check({tags: ['x'.repeat(49)]}), 'tag_too_long');
		assert.equal(check({links: [{label: 'Doc', url: 'javascript:alert(1)'}]}), 'link_invalid');
		assert.equal(check({links: [{label: 'Doc', url: 'https://example.com'}]}), undefined);
		assert.equal(check({checklist: [{text: '', done: false}]}), 'task_empty');
		assert.equal(check({checklist: [{text: 'x'.repeat(251), done: false}]}), 'task_too_long');
		assert.equal(check({images: [{caption: '', src: 'ftp://x'}]}), 'image_invalid');
		assert.equal(
			check({images: [{caption: '', src: `data:image/webp;base64,${'A'.repeat(BOARD_LIMITS.imageDataUrl)}`}]}),
			'image_too_big',
		);
		assert.equal(
			check({images: Array.from({length: 9}, () => ({caption: '', src: 'https://example.com/a.png'}))}),
			'too_many_images',
		);
	});

	test('limits the whole details object to 700,000 bytes', () => {
		const image = {caption: '', src: `data:image/webp;base64,${'A'.repeat(199_000)}`};
		const details = {...emptyDetails(), images: [image, image, image, image]};
		assert.ok(detailsByteSize(details) > BOARD_LIMITS.detailsBytes);
		assert.equal(validateCard(fields({details}))?.code, 'details_too_big');
	});

	test('cleanFields trims and drops empty link and image rows', () => {
		const cleaned = cleanFields(
			fields({
				title: '  Título  ',
				details: {
					...emptyDetails(),
					tags: [' a ', ''],
					links: [
						{label: ' ', url: ' '},
						{label: ' Doc ', url: ' https://x.example '},
					],
					images: [{caption: 'only a caption', src: ''}],
					checklist: [{text: ' passo ', done: true}],
				},
			}),
		);
		assert.equal(cleaned.title, 'Título');
		assert.deepEqual(cleaned.details.tags, ['a']);
		assert.deepEqual(cleaned.details.links, [{label: 'Doc', url: 'https://x.example'}]);
		assert.deepEqual(cleaned.details.images, []);
		assert.deepEqual(cleaned.details.checklist, [{text: 'passo', done: true}]);
	});
});

describe('errors', () => {
	test('reads the bridge error body', () => {
		assert.deepEqual(readErrorBody({code: 'conflict', message: 'Changed.'}), {code: 'conflict', message: 'Changed.'});
		assert.deepEqual(readErrorBody({code: 'invalid'}), {code: 'invalid', message: ''});
		assert.equal(readErrorBody('oops'), null);
		assert.equal(readErrorBody(null), null);
		assert.equal(readErrorBody({message: 'no code'}), null);
	});
});
