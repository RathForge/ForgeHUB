// SPDX-License-Identifier: AGPL-3.0-or-later

import {
	BOARD_LIMITS,
	type CardDetails,
	type CardFields,
	type CardSummary,
	IMAGE_FILE_TYPES,
	type Priority,
	type StageId,
} from '@app/features/forge/board/BoardTypes';

/** Pure helpers for the board: no DOM, no i18n, so they run under node:test. */

export interface CardFilter {
	/** '' for every area (Overview). */
	area: string;
	query: string;
	/** '' for every priority. */
	priority: Priority | '';
}

function fold(text: string): string {
	return text
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLocaleLowerCase();
}

/** Search matches title, owner, notes and tags, ignoring case and accents. */
export function cardMatches(card: CardSummary, filter: CardFilter): boolean {
	if (filter.area && card.area !== filter.area) return false;
	if (filter.priority && card.priority !== filter.priority) return false;
	const query = fold(filter.query.trim());
	if (!query) return true;
	return fold([card.title, card.owner, card.notes, ...card.tags].join('\n')).includes(query);
}

/** The cards of each stage that pass the filter, in board order. */
export function cardsByStage(
	cards: ReadonlyArray<CardSummary>,
	stages: ReadonlyArray<StageId>,
	filter: CardFilter,
): Map<StageId, Array<CardSummary>> {
	const lanes = new Map<StageId, Array<CardSummary>>(stages.map((stage) => [stage, []]));
	for (const card of cards) {
		if (!cardMatches(card, filter)) continue;
		lanes.get(card.stage)?.push(card);
	}
	return lanes;
}

/** 'YYYY-MM-DD' → 'dd/mm/yyyy'; anything else comes back as it was. */
export function formatDue(due: string): string {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(due);
	return match ? `${match[3]}/${match[2]}/${match[1]}` : due;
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
	return IMAGE_FILE_TYPES.includes(type) && size <= BOARD_LIMITS.imageFileBytes;
}

/** The first scale an attached image is drawn at, so its longest side is at most 1280 px. */
export function initialImageScale(width: number, height: number): number {
	return Math.min(1, BOARD_LIMITS.imageMaxSide / Math.max(width, height, 1));
}

export function scaledSize(width: number, height: number, scale: number): {width: number; height: number} {
	return {width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale))};
}

export function fitsImageTarget(dataUrl: string): boolean {
	return dataUrl.length <= BOARD_LIMITS.imageDataUrlTarget;
}

export function detailsByteSize(details: CardDetails): number {
	return new TextEncoder().encode(JSON.stringify(details)).length;
}

export function emptyDetails(): CardDetails {
	return {priority: 'normal', tags: [], links: [], checklist: [], images: []};
}

export function checklistProgress(done: number, total: number): number {
	return total > 0 ? Math.min(1, Math.max(0, done / total)) : 0;
}

/** Trims what people typed; drops link and image rows left completely empty. */
export function cleanFields(fields: CardFields): CardFields {
	const {details} = fields;
	return {
		title: fields.title.trim(),
		area: fields.area.trim(),
		stage: fields.stage,
		owner: fields.owner.trim(),
		due: fields.due.trim(),
		notes: fields.notes.trim(),
		details: {
			priority: details.priority,
			tags: details.tags.map((tag) => tag.trim()).filter(Boolean),
			links: details.links
				.map((link) => ({label: link.label.trim(), url: link.url.trim()}))
				.filter((link) => link.label || link.url),
			checklist: details.checklist.map((item) => ({text: item.text.trim(), done: item.done})),
			images: details.images
				.map((image) => ({caption: image.caption.trim(), src: image.src.trim()}))
				.filter((image) => image.src),
		},
	};
}

export type CardProblem =
	| {code: 'title_missing'}
	| {code: 'area_missing'}
	| {code: 'too_long'; field: 'title' | 'area' | 'owner' | 'notes'; max: number}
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
	| {code: 'details_too_big'};

/** The first thing the bridge would refuse, or null. Pass fields through cleanFields first. */
export function validateCard(fields: CardFields): CardProblem | null {
	const L = BOARD_LIMITS;
	const {details} = fields;
	if (!fields.title) return {code: 'title_missing'};
	if (!fields.area) return {code: 'area_missing'};
	for (const field of ['title', 'area', 'owner', 'notes'] as const) {
		if (fields[field].length > L[field]) return {code: 'too_long', field, max: L[field]};
	}
	if (fields.due && !/^\d{4}-\d{2}-\d{2}$/.test(fields.due)) return {code: 'due_invalid'};
	if (details.tags.length > L.tags) return {code: 'too_many_tags', max: L.tags};
	if (details.tags.some((tag) => tag.length > L.tag)) return {code: 'tag_too_long', max: L.tag};
	if (details.links.length > L.links) return {code: 'too_many_links', max: L.links};
	if (details.links.some((link) => link.label.length > L.linkLabel)) {
		return {code: 'link_label_too_long', max: L.linkLabel};
	}
	if (details.links.some((link) => link.url.length > L.linkUrl || !httpAddress(link.url)))
		return {code: 'link_invalid'};
	if (details.checklist.length > L.checklist) return {code: 'too_many_tasks', max: L.checklist};
	if (details.checklist.some((item) => !item.text)) return {code: 'task_empty'};
	if (details.checklist.some((item) => item.text.length > L.checklistText)) {
		return {code: 'task_too_long', max: L.checklistText};
	}
	if (details.images.length > L.images) return {code: 'too_many_images', max: L.images};
	if (details.images.some((image) => image.caption.length > L.imageCaption)) {
		return {code: 'caption_too_long', max: L.imageCaption};
	}
	for (const image of details.images) {
		if (isDataImage(image.src)) {
			if (image.src.length > L.imageDataUrl) return {code: 'image_too_big'};
		} else if (image.src.length > L.linkUrl || !httpAddress(image.src)) {
			return {code: 'image_invalid'};
		}
	}
	if (detailsByteSize(details) > L.detailsBytes) return {code: 'details_too_big'};
	return null;
}

export interface BoardErrorBody {
	code: string;
	message: string;
}

/** Reads the bridge's `{code, message}` error body. */
export function readErrorBody(body: unknown): BoardErrorBody | null {
	if (!body || typeof body !== 'object') return null;
	const {code, message} = body as Record<string, unknown>;
	if (typeof code !== 'string') return null;
	return {code, message: typeof message === 'string' ? message : ''};
}

const MCP_SERVER_NAME = 'forge-board';

/** The Claude Code command that adds the board's MCP server. */
export function claudeCodeCommand(endpoint: string, key: string): string {
	return `claude mcp add --transport http ${MCP_SERVER_NAME} ${endpoint} --header "X-Forge-Key: ${key}"`;
}

/** The block for Codex's ~/.codex/config.toml. */
export function codexConfig(endpoint: string, key: string): string {
	return `[mcp_servers.${MCP_SERVER_NAME}]\nurl = "${endpoint}"\nhttp_headers = { "X-Forge-Key" = "${key}" }`;
}
