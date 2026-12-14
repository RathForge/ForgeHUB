// SPDX-License-Identifier: AGPL-3.0-or-later

// The staff board's cards and the checks every write goes through. Modelled on the Chronix team board ("Fluxer da
// Chronix"): areas, five stages, and cards with a priority, tags, links, a checklist and images.

export const STAGES = ['ideas', 'planned', 'in_progress', 'review', 'done'] as const;
export type StageId = (typeof STAGES)[number];

export const PRIORITIES = ['low', 'normal', 'high', 'urgent'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const DEFAULT_AREAS = ['Eventos', 'Desenvolvimento', 'Arte e Interface', 'Comunidade'];

export const LIMITS = {
	title: 160,
	area: 160,
	owner: 160,
	notes: 4000,
	tags: 20,
	tag: 48,
	links: 40,
	linkLabel: 120,
	url: 2048,
	checklist: 120,
	checklistText: 250,
	images: 8,
	caption: 160,
	/** A data: image after the app has shrunk it (the app aims for 200,000 characters). */
	dataImage: 280_000,
	/** All of a card's details as JSON. A card travels over NATS, whose messages stop at 1 MiB. */
	details: 700_000,
} as const;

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
	src: string;
}

export interface CardDetails {
	priority: Priority;
	tags: Array<string>;
	links: Array<CardLink>;
	checklist: Array<ChecklistItem>;
	images: Array<CardImage>;
}

export interface Card {
	id: string;
	title: string;
	area: string;
	stage: StageId;
	owner: string;
	/** YYYY-MM-DD, or '' for no date. */
	due: string;
	notes: string;
	details: CardDetails;
	revision: number;
	created_at: string;
	created_by: string;
	updated_at: string;
	updated_by: string;
}

export interface CardSummary {
	id: string;
	title: string;
	area: string;
	stage: StageId;
	owner: string;
	due: string;
	notes: string;
	revision: number;
	priority: Priority;
	tags: Array<string>;
	links: number;
	images: number;
	checklist_total: number;
	checklist_done: number;
	updated_at: string;
	updated_by: string;
}

export interface BoardView {
	stages: Array<StageId>;
	areas: Array<string>;
	cards: Array<CardSummary>;
}

/** A refused write: the message is shown to the person as it is. */
export class BoardError extends Error {
	constructor(
		readonly status: 400 | 403 | 404 | 409 | 503,
		readonly code: string,
		message: string,
	) {
		super(message);
	}
}

export function invalid(message: string): BoardError {
	return new BoardError(400, 'invalid', message);
}

function need(condition: unknown, message: string): asserts condition {
	if (!condition) throw invalid(message);
}

/** A trimmed string of at most `max` characters; `undefined` and null read as ''. */
export function text(value: unknown, max: number, field: string): string {
	if (value === undefined || value === null) return '';
	need(typeof value === 'string', `${field} must be text.`);
	need(value.length <= max, `${field} is longer than ${max} characters.`);
	return value.trim();
}

export function isStage(value: unknown): value is StageId {
	return typeof value === 'string' && (STAGES as ReadonlyArray<string>).includes(value);
}

export function stage(value: unknown): StageId {
	need(isStage(value), `Stage must be one of ${STAGES.join(', ')}.`);
	return value;
}

export function dueDate(value: unknown): string {
	const due = text(value, 10, 'Due date');
	if (due === '') return '';
	need(/^\d{4}-\d{2}-\d{2}$/.test(due) && !Number.isNaN(Date.parse(`${due}T00:00:00Z`)), 'Due date must be YYYY-MM-DD.');
	return due;
}

export function httpUrl(value: unknown, field: string): string {
	const raw = text(value, LIMITS.url, field);
	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		throw invalid(`${field} must be an http or https address.`);
	}
	need(url.protocol === 'https:' || url.protocol === 'http:', `${field} must be an http or https address.`);
	return url.href;
}

const DATA_IMAGE = /^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;

function list<T>(value: unknown, max: number, field: string, item: (value: unknown) => T): Array<T> {
	if (value === undefined || value === null) return [];
	need(Array.isArray(value), `${field} must be a list.`);
	need(value.length <= max, `${field} can have at most ${max} items.`);
	return value.map(item);
}

function record(value: unknown, field: string): Record<string, unknown> {
	need(value !== null && typeof value === 'object' && !Array.isArray(value), `${field} must be an object.`);
	return value as Record<string, unknown>;
}

export function normalizeDetails(value: unknown): CardDetails {
	const input = record(value ?? {}, 'Details');
	const priority = input.priority ?? 'normal';
	need(
		typeof priority === 'string' && (PRIORITIES as ReadonlyArray<string>).includes(priority),
		`Priority must be one of ${PRIORITIES.join(', ')}.`,
	);
	const details: CardDetails = {
		priority: priority as Priority,
		tags: list(input.tags, LIMITS.tags, 'Tags', (tag) => text(tag, LIMITS.tag, 'A tag')).filter(Boolean),
		links: list(input.links, LIMITS.links, 'Links', (entry) => {
			const link = record(entry, 'A link');
			return {label: text(link.label, LIMITS.linkLabel, 'A link name'), url: httpUrl(link.url, 'A link')};
		}),
		checklist: list(input.checklist, LIMITS.checklist, 'The checklist', (entry) => {
			const item = record(entry, 'A checklist item');
			const itemText = text(item.text, LIMITS.checklistText, 'A checklist item');
			need(itemText !== '', 'Fill in or remove the empty checklist items.');
			need(item.done === undefined || typeof item.done === 'boolean', 'A checklist item is done or not.');
			return {text: itemText, done: item.done === true};
		}),
		images: list(input.images, LIMITS.images, 'Images', (entry) => {
			const image = record(entry, 'An image');
			const caption = text(image.caption, LIMITS.caption, 'An image caption');
			const src = image.src;
			if (typeof src === 'string' && src.startsWith('data:')) {
				need(src.length <= LIMITS.dataImage && DATA_IMAGE.test(src), 'An image is not a PNG, JPEG or WebP, or is too big.');
				return {caption, src};
			}
			return {caption, src: httpUrl(src, 'An image address')};
		}),
	};
	need(
		Buffer.byteLength(JSON.stringify(details)) <= LIMITS.details,
		'The images are too big for one card. Remove one, or link it by address.',
	);
	return details;
}

const SUMMARY_NOTES = 500;

export function summarize(card: Card): CardSummary {
	const {details} = card;
	return {
		id: card.id,
		title: card.title,
		area: card.area,
		stage: card.stage,
		owner: card.owner,
		due: card.due,
		// The start only, for search: the whole board travels in one NATS message (1 MiB at most).
		notes: card.notes.slice(0, SUMMARY_NOTES),
		revision: card.revision,
		priority: details.priority,
		tags: details.tags,
		links: details.links.length,
		images: details.images.length,
		checklist_total: details.checklist.length,
		checklist_done: details.checklist.filter((item) => item.done).length,
		updated_at: card.updated_at,
		updated_by: card.updated_by,
	};
}
