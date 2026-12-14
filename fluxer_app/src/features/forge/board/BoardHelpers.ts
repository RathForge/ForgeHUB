// SPDX-License-Identifier: AGPL-3.0-or-later

import {personName} from '@app/features/forge/projects/ProjectHelpers';
import type {
	Card,
	CardImage,
	CardInput,
	CardLink,
	CardSummary,
	CardType,
	ChecklistItem,
	Priority,
} from '@app/features/forge/projects/ProjectTypes';

/** Pure helpers for a project's board: no DOM, no i18n, so they run under node:test. */

/** Limits the bridge enforces; the app checks them first so people see the problem before saving. */
export const CARD_LIMITS = {
	title: 160,
	area: 160,
	notes: 20_000,
	comment: 4000,
	tags: 20,
	tag: 48,
	links: 40,
	linkLabel: 120,
	url: 2048,
	checklist: 120,
	checklistText: 250,
	images: 8,
	caption: 160,
	pullRequests: 20,
	blockedReason: 500,
	imageDataUrl: 280_000,
	/** What the browser aims for when it re-encodes an attached file. */
	imageDataUrlTarget: 200_000,
	imageMaxSide: 1280,
	imageFileBytes: 12 * 1024 * 1024,
	/** A card's images, links and checklist as JSON. */
	cardBytes: 700_000,
} as const;

export const IMAGE_FILE_TYPES: ReadonlyArray<string> = ['image/png', 'image/jpeg', 'image/webp'];

/** The assignee filter: everyone, the person, nobody, or one member's id. */
export type AssigneeFilter = '' | ':me' | ':nobody' | string;

export interface CardFilter {
	query: string;
	/** '' for every area. */
	area: string;
	type: CardType | '';
	assignee: AssigneeFilter;
	/** '' for every game server. */
	server: string;
}

export const EMPTY_FILTER: CardFilter = {query: '', area: '', type: '', assignee: '', server: ''};

function fold(text: string): string {
	return text
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLocaleLowerCase();
}

/** Search matches the ref, title, assignee, notes and tags, ignoring case and accents. */
export function cardMatches(card: CardSummary, filter: CardFilter, meId: string | null): boolean {
	if (filter.area && card.area !== filter.area) return false;
	if (filter.type && card.type !== filter.type) return false;
	if (filter.server && !card.servers.includes(filter.server)) return false;
	if (filter.assignee === ':nobody' && card.assignee) return false;
	if (filter.assignee === ':me' && (!meId || card.assignee?.id !== meId)) return false;
	if (filter.assignee && !filter.assignee.startsWith(':') && card.assignee?.id !== filter.assignee) return false;
	const query = fold(filter.query.trim());
	if (!query) return true;
	const assignee = card.assignee ? personName(card.assignee, '') : '';
	return fold([card.ref, card.title, assignee, card.notes, ...card.tags].join('\n')).includes(query);
}

/** The cards of each stage that pass the filter, in board order. */
export function cardsByStage(
	cards: ReadonlyArray<CardSummary>,
	stages: ReadonlyArray<string>,
	filter: CardFilter,
	meId: string | null,
): Map<string, Array<CardSummary>> {
	const lanes = new Map<string, Array<CardSummary>>(stages.map((stage) => [stage, []]));
	for (const card of cards) {
		if (!cardMatches(card, filter, meId)) continue;
		lanes.get(card.stage)?.push(card);
	}
	return lanes;
}

const LANE_COLORS = ['#9e8fb2', '#84a1bd', '#c9a16e', '#baa1cd', '#7fa6a3', '#b78f8f'];
const CLOSING_COLOR = '#85b29e';

/** A lane's top-border colour: closing stages are green, the others take the team's original lane colours. */
export function stageColor(index: number, closes: boolean): string {
	return closes ? CLOSING_COLOR : LANE_COLORS[index % LANE_COLORS.length];
}

/**
 * Where a drop over `over` lands, as the card it goes above: `over` itself in the top half, otherwise the card after it
 * in the lane (null at the end).
 */
export function dropBefore(
	lane: ReadonlyArray<Pick<CardSummary, 'number'>>,
	over: number,
	upperHalf: boolean,
): number | null {
	if (upperHalf) return over;
	const index = lane.findIndex((card) => card.number === over);
	return index >= 0 ? (lane[index + 1]?.number ?? null) : null;
}

/** A move that changes nothing (same stage, same place) is null; otherwise what /move takes. */
export function moveRequest(
	cards: ReadonlyArray<Pick<CardSummary, 'number' | 'stage'>>,
	number: number,
	stage: string,
	before: number | null,
): {stage: string; before: number | null} | null {
	const card = cards.find((candidate) => candidate.number === number);
	if (!card || before === number) return null;
	if (card.stage === stage) {
		const lane = cards.filter((candidate) => candidate.stage === stage);
		const index = lane.findIndex((candidate) => candidate.number === number);
		if ((lane[index + 1]?.number ?? null) === before) return null;
	}
	return {stage, before};
}

/** The board after a move, in board order: the card goes above `before`, or to the end of its new stage. */
export function applyMove<T extends Pick<CardSummary, 'number' | 'stage'>>(
	cards: ReadonlyArray<T>,
	number: number,
	stage: string,
	before: number | null,
): Array<T> {
	const card = cards.find((candidate) => candidate.number === number);
	if (!card) return [...cards];
	const moved = {...card, stage};
	const rest = cards.filter((candidate) => candidate.number !== number);
	let index = before == null ? -1 : rest.findIndex((candidate) => candidate.number === before);
	if (index < 0) {
		let last = -1;
		rest.forEach((candidate, i) => {
			if (candidate.stage === stage) last = i;
		});
		index = last + 1;
		if (last < 0) index = rest.length;
	}
	rest.splice(index, 0, moved);
	return rest;
}

/** 'YYYY-MM-DD' → 'dd/mm/yyyy'; anything else comes back as it was. */
export function formatDue(due: string): string {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(due);
	return match ? `${match[3]}/${match[2]}/${match[1]}` : due;
}

/** True when `due` (YYYY-MM-DD) is before `today` (YYYY-MM-DD). */
export function isOverdue(due: string, today: string): boolean {
	return /^\d{4}-\d{2}-\d{2}$/.test(due) && due < today;
}

/** 'a, b ,, c' → ['a', 'b', 'c'], without repeats. */
export function parseTags(text: string): Array<string> {
	const tags: Array<string> = [];
	for (const part of text.split(',')) {
		const tag = part.trim().replace(/^#+/, '');
		if (tag && !tags.includes(tag)) tags.push(tag);
	}
	return tags;
}

/** The address when it's a valid http or https URL, otherwise ''. */
export function httpAddress(value: string): string {
	try {
		const url = new URL(value.trim());
		if (url.protocol === 'http:' || url.protocol === 'https:') return url.href;
	} catch {
		// Not a URL.
	}
	return '';
}

const DATA_IMAGE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

export function isDataImage(src: string): boolean {
	return DATA_IMAGE.test(src);
}

/** What an <img> may show for a card image: a data image or an http(s) address. */
export function imageDisplaySrc(src: string): string {
	return isDataImage(src) ? src : httpAddress(src);
}

export function isAcceptedImageFile(type: string, size: number): boolean {
	return IMAGE_FILE_TYPES.includes(type) && size <= CARD_LIMITS.imageFileBytes;
}

/** The first scale an attached image is drawn at, so its longest side is at most `maxSide` (1280 px for a card). */
export function initialImageScale(width: number, height: number, maxSide: number = CARD_LIMITS.imageMaxSide): number {
	return Math.min(1, maxSide / Math.max(width, height, 1));
}

export function scaledSize(width: number, height: number, scale: number): {width: number; height: number} {
	return {width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale))};
}

export function fitsImageTarget(dataUrl: string, target: number = CARD_LIMITS.imageDataUrlTarget): boolean {
	return dataUrl.length <= target;
}

export function checklistProgress(done: number, total: number): number {
	return total > 0 ? Math.min(1, Math.max(0, done / total)) : 0;
}

/** Every field of a card the editor sends. */
export interface CardFields {
	title: string;
	type: CardType;
	stage: string;
	area: string;
	priority: Priority;
	assignee: string | null;
	due: string;
	notes: string;
	tags: Array<string>;
	servers: Array<string>;
	parent: number | null;
	blocked_reason: string | null;
	links: Array<CardLink>;
	checklist: Array<ChecklistItem>;
	images: Array<CardImage>;
	pull_requests: Array<string>;
}

export function newCardFields(stage: string, area: string): CardFields {
	return {
		title: '',
		type: 'task',
		stage,
		area,
		priority: 'normal',
		assignee: null,
		due: '',
		notes: '',
		tags: [],
		servers: [],
		parent: null,
		blocked_reason: null,
		links: [],
		checklist: [],
		images: [],
		pull_requests: [],
	};
}

export function fieldsOfCard(card: Card): CardFields {
	return {
		title: card.title,
		type: card.type,
		stage: card.stage,
		area: card.area,
		priority: card.priority,
		assignee: card.assignee?.id ?? null,
		due: card.due,
		notes: card.notes,
		tags: [...card.tags],
		servers: [...card.servers],
		parent: card.parent?.number ?? null,
		blocked_reason: card.blocked_reason,
		links: card.links.map((link) => ({...link})),
		checklist: card.checklist.map((item) => ({...item})),
		images: card.images.map((image) => ({...image})),
		pull_requests: [...card.pull_requests],
	};
}

/** Trims what people typed; drops link, image and pull request rows left completely empty. */
export function cleanFields(fields: CardFields): CardFields {
	return {
		...fields,
		title: fields.title.trim(),
		area: fields.area.trim(),
		due: fields.due.trim(),
		notes: fields.notes.trim(),
		tags: fields.tags.map((tag) => tag.trim()).filter(Boolean),
		blocked_reason: fields.blocked_reason == null ? null : fields.blocked_reason.trim(),
		links: fields.links
			.map((link) => ({label: link.label.trim(), url: link.url.trim()}))
			.filter((link) => link.label || link.url),
		checklist: fields.checklist.map((item) => ({text: item.text.trim(), done: item.done})),
		images: fields.images
			.map((image) => ({caption: image.caption.trim(), src: image.src.trim()}))
			.filter((image) => image.src),
		pull_requests: fields.pull_requests.map((url) => url.trim()).filter(Boolean),
	};
}

export function cardByteSize(fields: Pick<CardFields, 'links' | 'checklist' | 'images'>): number {
	return new TextEncoder().encode(
		JSON.stringify({links: fields.links, checklist: fields.checklist, images: fields.images}),
	).length;
}

export type CardProblem =
	| {code: 'title_missing'}
	| {code: 'too_long'; field: 'title' | 'area' | 'notes' | 'blocked_reason'; max: number}
	| {code: 'due_invalid'}
	| {code: 'too_many_tags'; max: number}
	| {code: 'tag_too_long'; max: number}
	| {code: 'too_many_links'; max: number}
	| {code: 'link_label_too_long'; max: number}
	| {code: 'link_invalid'}
	| {code: 'too_many_tasks'; max: number}
	| {code: 'task_empty'}
	| {code: 'task_too_long'; max: number}
	| {code: 'too_many_images'; max: number}
	| {code: 'caption_too_long'; max: number}
	| {code: 'image_invalid'}
	| {code: 'image_too_big'}
	| {code: 'too_many_pull_requests'; max: number}
	| {code: 'pull_request_invalid'}
	| {code: 'card_too_big'};

/** The first thing the bridge would refuse, or null. Pass fields through cleanFields first. */
export function validateCard(fields: CardFields): CardProblem | null {
	const L = CARD_LIMITS;
	if (!fields.title) return {code: 'title_missing'};
	for (const field of ['title', 'area', 'notes'] as const) {
		if (fields[field].length > L[field]) return {code: 'too_long', field, max: L[field]};
	}
	if ((fields.blocked_reason ?? '').length > L.blockedReason) {
		return {code: 'too_long', field: 'blocked_reason', max: L.blockedReason};
	}
	if (fields.due && !/^\d{4}-\d{2}-\d{2}$/.test(fields.due)) return {code: 'due_invalid'};
	if (fields.tags.length > L.tags) return {code: 'too_many_tags', max: L.tags};
	if (fields.tags.some((tag) => tag.length > L.tag)) return {code: 'tag_too_long', max: L.tag};
	if (fields.links.length > L.links) return {code: 'too_many_links', max: L.links};
	if (fields.links.some((link) => link.label.length > L.linkLabel)) {
		return {code: 'link_label_too_long', max: L.linkLabel};
	}
	if (fields.links.some((link) => link.url.length > L.url || !httpAddress(link.url))) return {code: 'link_invalid'};
	if (fields.checklist.length > L.checklist) return {code: 'too_many_tasks', max: L.checklist};
	if (fields.checklist.some((item) => !item.text)) return {code: 'task_empty'};
	if (fields.checklist.some((item) => item.text.length > L.checklistText)) {
		return {code: 'task_too_long', max: L.checklistText};
	}
	if (fields.images.length > L.images) return {code: 'too_many_images', max: L.images};
	if (fields.images.some((image) => image.caption.length > L.caption)) {
		return {code: 'caption_too_long', max: L.caption};
	}
	for (const image of fields.images) {
		if (isDataImage(image.src)) {
			if (image.src.length > L.imageDataUrl) return {code: 'image_too_big'};
		} else if (image.src.length > L.url || !httpAddress(image.src)) {
			return {code: 'image_invalid'};
		}
	}
	if (fields.pull_requests.length > L.pullRequests) return {code: 'too_many_pull_requests', max: L.pullRequests};
	if (fields.pull_requests.some((url) => url.length > L.url || !httpAddress(url))) {
		return {code: 'pull_request_invalid'};
	}
	if (cardByteSize(fields) > L.cardBytes) return {code: 'card_too_big'};
	return null;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Only what changed since the card was loaded, so a save never touches (or needs permission for) the rest. */
export function cardChanges(card: Card, fields: CardFields): CardInput {
	const before = fieldsOfCard(card);
	const changes: CardInput = {};
	for (const key of Object.keys(fields) as Array<keyof CardFields>) {
		if (!same(before[key], fields[key])) (changes as Record<string, unknown>)[key] = fields[key];
	}
	return changes;
}

/** The cards a card can take as its parent: any other card of the board that isn't one of its own sub-cards. */
export function parentChoices<T extends Pick<CardSummary, 'number' | 'parent'>>(
	cards: ReadonlyArray<T>,
	number: number | null,
): Array<T> {
	if (number == null) return [...cards];
	const below = new Set<number>([number]);
	let grew = true;
	while (grew) {
		grew = false;
		for (const card of cards) {
			if (card.parent && below.has(card.parent.number) && !below.has(card.number)) {
				below.add(card.number);
				grew = true;
			}
		}
	}
	return cards.filter((card) => !below.has(card.number));
}
