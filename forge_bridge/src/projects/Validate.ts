// SPDX-License-Identifier: AGPL-3.0-or-later

// The checks every value from the app, MCP or Discord goes through before it is stored. A refusal's message is shown
// to the person as it is.

import {
	CARD_TYPES,
	type CardImage,
	type CardLink,
	type CardType,
	type ChecklistItem,
	type GameServer,
	PERMISSIONS,
	type Permission,
	PRIORITIES,
	type Priority,
} from './ProjectTypes';

export const LIMITS = {
	projectName: 80,
	roleName: 40,
	stageName: 40,
	stages: 12,
	areas: 40,
	servers: 20,
	serverName: 60,
	roles: 25,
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
	/** A data: image after the app has shrunk it (the app aims for 200,000 characters). */
	dataImage: 280_000,
	/** A card's images, links and checklist as JSON. A card travels over NATS, whose messages stop at 1 MiB. */
	cardBytes: 700_000,
	inviteUses: 1000,
	inviteDays: 365,
} as const;

export type RefusalStatus = 400 | 401 | 403 | 404 | 409 | 503;

/** A refused request: the message is shown to the person as it is. */
export class Refusal extends Error {
	constructor(
		readonly status: RefusalStatus,
		readonly code: string,
		message: string,
		/** More fields for the reply body, beside code and message. */
		readonly extra?: Record<string, unknown>,
	) {
		super(message);
	}
}

export function invalid(message: string): Refusal {
	return new Refusal(400, 'invalid', message);
}

export function notAllowed(message = 'Your roles in this project don’t allow that.'): Refusal {
	return new Refusal(403, 'not_allowed', message);
}

export function notFound(message: string): Refusal {
	return new Refusal(404, 'not_found', message);
}

export function need(condition: unknown, message: string): asserts condition {
	if (!condition) throw invalid(message);
}

/** A trimmed string of at most `max` characters; `undefined` and null read as ''. */
export function text(value: unknown, max: number, field: string): string {
	if (value === undefined || value === null) return '';
	need(typeof value === 'string', `${field} must be text.`);
	need(value.length <= max, `${field} is longer than ${max} characters.`);
	return value.trim();
}

export function requiredText(value: unknown, max: number, field: string): string {
	const result = text(value, max, field);
	need(result !== '', `${field} can’t be empty.`);
	return result;
}

export function record(value: unknown, field: string): Record<string, unknown> {
	need(value !== null && typeof value === 'object' && !Array.isArray(value), `${field} must be an object.`);
	return value as Record<string, unknown>;
}

export function list<T>(value: unknown, max: number, field: string, item: (value: unknown) => T): Array<T> {
	if (value === undefined || value === null) return [];
	need(Array.isArray(value), `${field} must be a list.`);
	need(value.length <= max, `${field} can have at most ${max} items.`);
	return value.map(item);
}

export function slug(value: unknown): string {
	const result = text(value, 40, 'The address name');
	need(
		/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/.test(result),
		'The address name takes lower case letters, digits and dashes (chronix-br).',
	);
	return result;
}

export function projectKey(value: unknown): string {
	const result = text(value, 8, 'The card key');
	need(
		/^[A-Z][A-Z0-9]{1,7}$/.test(result),
		'The card key is 2 to 8 capital letters or digits, starting with a letter (CRXBRA).',
	);
	return result;
}

export function color(value: unknown, fallback: string): string {
	if (value === undefined || value === null || value === '') return fallback;
	need(typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value), 'A colour is written #rrggbb.');
	return value.toLowerCase();
}

export function gameServers(value: unknown): Array<GameServer> {
	const servers = list(value, LIMITS.servers, 'Game servers', (entry) => {
		const server = record(entry, 'A game server');
		const code = text(server.code, 8, 'A game server code').toUpperCase();
		need(/^[A-Z0-9]{1,8}$/.test(code), 'A game server code is 1 to 8 capital letters or digits (BR).');
		return {code, name: text(server.name, LIMITS.serverName, 'A game server name') || code};
	});
	need(new Set(servers.map((server) => server.code)).size === servers.length, 'Two game servers have the same code.');
	return servers;
}

export function permissions(value: unknown): Array<Permission> {
	const result = list(value, PERMISSIONS.length, 'Permissions', (entry) => {
		need(
			typeof entry === 'string' && (PERMISSIONS as ReadonlyArray<string>).includes(entry),
			`${String(entry)} isn’t a permission.`,
		);
		return entry as Permission;
	});
	return PERMISSIONS.filter((permission) => result.includes(permission));
}

export function cardType(value: unknown): CardType {
	need(
		typeof value === 'string' && (CARD_TYPES as ReadonlyArray<string>).includes(value),
		`The type is one of ${CARD_TYPES.join(', ')}.`,
	);
	return value as CardType;
}

export function priority(value: unknown): Priority {
	need(
		typeof value === 'string' && (PRIORITIES as ReadonlyArray<string>).includes(value),
		`The priority is one of ${PRIORITIES.join(', ')}.`,
	);
	return value as Priority;
}

export function dueDate(value: unknown): string {
	const due = text(value, 10, 'The due date');
	if (due === '') return '';
	need(
		/^\d{4}-\d{2}-\d{2}$/.test(due) && !Number.isNaN(Date.parse(`${due}T00:00:00Z`)),
		'The due date is written YYYY-MM-DD.',
	);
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

export function tags(value: unknown): Array<string> {
	const result = list(value, LIMITS.tags, 'Tags', (tag) => text(tag, LIMITS.tag, 'A tag')).filter(Boolean);
	return [...new Set(result)];
}

export function links(value: unknown): Array<CardLink> {
	return list(value, LIMITS.links, 'Links', (entry) => {
		const link = record(entry, 'A link');
		return {label: text(link.label, LIMITS.linkLabel, 'A link name'), url: httpUrl(link.url, 'A link')};
	});
}

export function checklist(value: unknown): Array<ChecklistItem> {
	return list(value, LIMITS.checklist, 'The checklist', (entry) => {
		const item = record(entry, 'A checklist item');
		const itemText = text(item.text, LIMITS.checklistText, 'A checklist item');
		need(itemText !== '', 'Fill in or remove the empty checklist items.');
		need(item.done === undefined || typeof item.done === 'boolean', 'A checklist item is done or not.');
		return {text: itemText, done: item.done === true};
	});
}

const DATA_IMAGE = /^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;

export function images(value: unknown): Array<CardImage> {
	return list(value, LIMITS.images, 'Images', (entry) => {
		const image = record(entry, 'An image');
		const caption = text(image.caption, LIMITS.caption, 'An image caption');
		const src = image.src;
		if (typeof src === 'string' && src.startsWith('data:')) {
			need(
				src.length <= LIMITS.dataImage && DATA_IMAGE.test(src),
				'An image is not a PNG, JPEG or WebP, or is too big.',
			);
			return {caption, src};
		}
		return {caption, src: httpUrl(src, 'An image address')};
	});
}

export function pullRequests(value: unknown): Array<string> {
	return [...new Set(list(value, LIMITS.pullRequests, 'Pull requests', (url) => httpUrl(url, 'A pull request')))];
}

export function positiveInteger(value: unknown, field: string, max: number): number {
	need(
		Number.isInteger(value) && (value as number) > 0 && (value as number) <= max,
		`${field} must be a whole number from 1 to ${max}.`,
	);
	return value as number;
}
