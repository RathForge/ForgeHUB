// SPDX-License-Identifier: AGPL-3.0-or-later

import {
	FILE_URL_PREFIX,
	type PageAccessEntry,
	type PageCard,
	type PageLevel,
	type PageNode,
	type PageRef,
} from '@app/features/forge/docs/DocTypes';
import type {CardSummary, Stage} from '@app/features/forge/projects/ProjectTypes';

/** Pure helpers for Docs: no DOM, no i18n, no editor, so they run under node:test. */

export const PAGE_LIMITS = {
	/** The bridge's checkTitle. */
	title: 500,
	/** POST .../files refuses a data: URL longer than this. */
	fileDataUrl: 700_000,
	/** What the app aims for when it shrinks an image, well under the cap. */
	fileDataUrlTarget: 500_000,
	/** An image is drawn at most this many pixels on its longest side. */
	imageMaxSide: 1920,
	/** How many pages or cards the mention menus list. */
	picker: 8,
	/** The search box asks once something this long is typed. */
	searchMinLength: 2,
} as const;

// --- links: the bridge's rule (forge_bridge/src/projects/Blocks.ts, isAllowedLink) --------------------------------

/** The web or a mail address. */
const WEB_LINK = /^(https?:\/\/|mailto:)/i;
/** A dot, a slash or a backslash written as a percent escape: a path that hides where it goes. */
const ESCAPED_PATH_CHARACTER = /%(2e|2f|5c)/i;
/** Never asked for anything: only something to resolve a path against. */
const NOWHERE = 'https://forge.invalid';

/** A path of the app itself, which a browser will not resolve to anywhere outside /channels. */
function isAppPath(href: string): boolean {
	if (!href.startsWith('/channels/')) return false;
	// A backslash is a slash to a browser, "//" starts a host name or folds away, and an escaped dot is a dot.
	if (href.includes('\\') || href.includes('//', 1) || ESCAPED_PATH_CHARACTER.test(href)) return false;
	let resolved: URL;
	try {
		// As a browser resolves it: "." and ".." applied, tabs and line breaks dropped.
		resolved = new URL(href, NOWHERE);
	} catch {
		return false;
	}
	return resolved.origin === NOWHERE && resolved.pathname.startsWith('/channels/');
}

/**
 * Where a link in a page may point: the web (https://, http://), a mail address (mailto:), or a page of the app
 * itself under /channels/. The bridge refuses a page with any other link, so the editor never makes one.
 */
export function isAllowedLink(href: unknown): boolean {
	return typeof href === 'string' && (WEB_LINK.test(href) || isAppPath(href));
}

// --- the tree ------------------------------------------------------------------------------------------------------

export interface TreeNode extends PageNode {
	children: Array<TreeNode>;
}

const byPosition = (a: PageNode, b: PageNode) =>
	a.position - b.position || a.title.localeCompare(b.title, 'en') || a.id.localeCompare(b.id);

/** The pages as a tree, siblings in order. A page whose parent isn't in the list (hidden from this person) sits at the top. */
export function buildTree(pages: ReadonlyArray<PageNode>): Array<TreeNode> {
	const nodes = new Map<string, TreeNode>();
	for (const page of pages) nodes.set(page.id, {...page, children: []});
	const top: Array<TreeNode> = [];
	for (const node of nodes.values()) {
		const parent = node.parent_id === null ? undefined : nodes.get(node.parent_id);
		if (parent && parent !== node && !isAncestor(nodes, node.id, parent.id)) parent.children.push(node);
		else top.push(node);
	}
	for (const node of nodes.values()) node.children.sort(byPosition);
	return top.sort(byPosition);
}

/** Whether `ancestor` sits above `id` (guards against a cycle in what was sent). */
function isAncestor(nodes: Map<string, PageNode>, ancestor: string, id: string): boolean {
	const seen = new Set<string>();
	let current = nodes.get(id);
	while (current && !seen.has(current.id)) {
		if (current.id === ancestor) return true;
		seen.add(current.id);
		current = current.parent_id === null ? undefined : nodes.get(current.parent_id);
	}
	return false;
}

/** Every page below `id`, at any depth, without `id` itself. */
export function descendantIds(pages: ReadonlyArray<PageNode>, id: string): Set<string> {
	const childrenOf = new Map<string, Array<string>>();
	for (const page of pages) {
		if (page.parent_id === null) continue;
		const list = childrenOf.get(page.parent_id);
		if (list) list.push(page.id);
		else childrenOf.set(page.parent_id, [page.id]);
	}
	const found = new Set<string>();
	const queue = [id];
	while (queue.length > 0) {
		for (const child of childrenOf.get(queue.pop() as string) ?? []) {
			if (child === id || found.has(child)) continue;
			found.add(child);
			queue.push(child);
		}
	}
	return found;
}

/** The page's ancestors and the page, top level first; empty when the page isn't in the list. */
export function pathTo(pages: ReadonlyArray<PageNode>, id: string): Array<PageNode> {
	const byId = new Map(pages.map((page) => [page.id, page]));
	const path: Array<PageNode> = [];
	const seen = new Set<string>();
	let current = byId.get(id);
	while (current && !seen.has(current.id)) {
		seen.add(current.id);
		path.unshift(current);
		current = current.parent_id === null ? undefined : byId.get(current.parent_id);
	}
	return path;
}

/** One row of the tree as it shows: a closed row hides everything below it. */
export interface TreeRow {
	node: TreeNode;
	depth: number;
	parentId: string | null;
	/** 1-based place among its siblings, and how many siblings there are (for aria-posinset / aria-setsize). */
	position: number;
	setSize: number;
}

export function visibleRows(
	nodes: ReadonlyArray<TreeNode>,
	closed: ReadonlySet<string>,
	depth = 0,
	parentId: string | null = null,
): Array<TreeRow> {
	return nodes.flatMap((node, index) => [
		{node, depth, parentId, position: index + 1, setSize: nodes.length},
		...(closed.has(node.id) ? [] : visibleRows(node.children, closed, depth + 1, node.id)),
	]);
}

/** Where on a row a dragged page is let go: above it, below it, or on it (as its last sub-page). */
export type DropZone = 'before' | 'after' | 'inside';

/** Which part of a row the pointer is on, from 0 (its top) to 1 (its bottom). An open row's lower edge is "inside". */
export function dropZoneAt(share: number, open: boolean): DropZone {
	if (share < 0.3) return 'before';
	return share > 0.7 && !open ? 'after' : 'inside';
}

export interface PagePlace {
	parent_id: string | null;
	/** Among the new siblings, the moved page not counted, from 0. */
	position: number;
}

/**
 * What a drop asks the bridge for (POST .../move), or null when it isn't a move: onto the page itself or below it,
 * onto a page that isn't there, or to where it already is.
 */
export function dropPlace(
	pages: ReadonlyArray<PageNode>,
	draggedId: string,
	targetId: string,
	zone: DropZone,
): PagePlace | null {
	const dragged = pages.find((page) => page.id === draggedId);
	const target = pages.find((page) => page.id === targetId);
	if (!dragged || !target || targetId === draggedId || descendantIds(pages, draggedId).has(targetId)) return null;
	const parentId = zone === 'inside' ? target.id : target.parent_id;
	const siblings = pages.filter((page) => page.parent_id === parentId).sort(byPosition);
	const others = siblings.filter((page) => page.id !== draggedId);
	const position =
		zone === 'inside' ? others.length : others.findIndex((page) => page.id === targetId) + (zone === 'after' ? 1 : 0);
	if (dragged.parent_id === parentId && siblings.findIndex((page) => page.id === draggedId) === position) return null;
	return {parent_id: parentId, position};
}

/** The pages after a move, as the bridge will order them: shown at once, replaced by its answer. */
export function movePage(pages: ReadonlyArray<PageNode>, id: string, place: PagePlace): Array<PageNode> {
	const moving = pages.find((page) => page.id === id);
	if (!moving) return [...pages];
	if (place.parent_id === id || (place.parent_id && descendantIds(pages, id).has(place.parent_id))) return [...pages];
	const oldSiblings = pages
		.filter((page) => page.parent_id === moving.parent_id && page.id !== id)
		.sort(byPosition)
		.map((page) => page.id);
	const newSiblings = pages
		.filter((page) => page.parent_id === place.parent_id && page.id !== id)
		.sort(byPosition)
		.map((page) => page.id);
	const at = Math.max(0, Math.min(place.position, newSiblings.length));
	newSiblings.splice(at, 0, id);
	const positions = new Map<string, number>();
	oldSiblings.forEach((sibling, index) => positions.set(sibling, index));
	newSiblings.forEach((sibling, index) => positions.set(sibling, index));
	return pages.map((page) => {
		const position = positions.get(page.id);
		if (page.id === id) return {...page, parent_id: place.parent_id, position: position ?? 0};
		return position === undefined || position === page.position ? page : {...page, position};
	});
}

/** The pages without `id` and everything below it (after it was archived). */
export function withoutSubtree(pages: ReadonlyArray<PageNode>, id: string): Array<PageNode> {
	const gone = descendantIds(pages, id);
	gone.add(id);
	return pages.filter((page) => !gone.has(page.id));
}

/** Where a page can be moved to: every page but itself and those below it, as indented rows. */
export function movePlaces(
	pages: ReadonlyArray<PageNode>,
	id: string,
): Array<{node: TreeNode; depth: number; allowed: boolean}> {
	const blocked = descendantIds(pages, id);
	blocked.add(id);
	const flatten = (
		nodes: ReadonlyArray<TreeNode>,
		depth: number,
	): Array<{node: TreeNode; depth: number; allowed: boolean}> =>
		nodes.flatMap((node) => [{node, depth, allowed: !blocked.has(node.id)}, ...flatten(node.children, depth + 1)]);
	return flatten(buildTree(pages), 0);
}

// --- search --------------------------------------------------------------------------------------------------------

const MARK_START = '\u0002';
const MARK_END = '\u0003';

/** A search snippet in pieces: the words around a match, and the matches (between \u0002 and \u0003). */
export function snippetParts(snippet: string): Array<{text: string; match: boolean}> {
	const parts: Array<{text: string; match: boolean}> = [];
	let match = false;
	let text = '';
	const push = () => {
		if (text) parts.push({text, match});
		text = '';
	};
	for (const character of snippet) {
		if (character === MARK_START || character === MARK_END) {
			push();
			match = character === MARK_START;
			continue;
		}
		text += character;
	}
	push();
	return parts;
}

function plain(text: string): string {
	return text
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLowerCase();
}

/** Pages whose title has every word typed, for the [[ menu; the open page left out. */
export function matchPages(
	pages: ReadonlyArray<PageNode>,
	query: string,
	excludeId: string | null,
	limit: number = PAGE_LIMITS.picker,
): Array<PageNode> {
	const words = plain(query).split(/\s+/).filter(Boolean);
	return pages
		.filter((page) => page.id !== excludeId)
		.filter((page) => {
			const title = plain(page.title);
			return words.every((word) => title.includes(word));
		})
		.sort((a, b) => {
			// What starts with the first word typed comes first.
			const first = words[0] ?? '';
			const rank = (page: PageNode) => (first && plain(page.title).startsWith(first) ? 0 : 1);
			return rank(a) - rank(b) || a.title.localeCompare(b.title);
		})
		.slice(0, limit);
}

/** Cards whose ref or title has every word typed, for the @ menu: the last changed first. */
export function matchCards<C extends Pick<CardSummary, 'ref' | 'title' | 'number' | 'updated_at'>>(
	cards: ReadonlyArray<C>,
	query: string,
	limit: number = PAGE_LIMITS.picker,
): Array<C> {
	const words = plain(query).split(/\s+/).filter(Boolean);
	const asNumber = /^#?(\d+)$/.exec(query.trim());
	return cards
		.filter((card) => {
			if (asNumber && card.number === Number(asNumber[1])) return true;
			const text = plain(`${card.ref} ${card.title}`);
			return words.every((word) => text.includes(word));
		})
		.sort((a, b) => b.updated_at.localeCompare(a.updated_at))
		.slice(0, limit);
}

/** A card number typed into "Link a card": 12, #12 or KEY-12. */
export function parseCardNumber(text: string, key: string): number | null {
	const trimmed = text.trim();
	const match = /^(?:#|([A-Za-z][A-Za-z0-9]*)-)?(\d{1,9})$/.exec(trimmed);
	if (!match) return null;
	if (match[1] && match[1].toUpperCase() !== key.toUpperCase()) return null;
	const value = Number(match[2]);
	return value > 0 ? value : null;
}

// --- files ---------------------------------------------------------------------------------------------------------

const FILE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The file id of an image address the bridge gave out (/forge/files/<id>), or null. */
export function fileIdOf(url: string): string | null {
	if (!url.startsWith(FILE_URL_PREFIX)) return null;
	const id = url.slice(FILE_URL_PREFIX.length);
	return FILE_ID.test(id) ? id : null;
}

// --- references ----------------------------------------------------------------------------------------------------

export type PageMentionView =
	| {kind: 'page'; id: string; title: string; icon: string | null}
	| {kind: 'missing'; reason: 'deleted' | 'no_access'};

/**
 * What a page reference shows: the page as the tree has it now (so a rename shows at once), else as the bridge
 * resolved it when the page was opened. Absent from both, it is gone or hidden; a docs.restrict holder sees every
 * page, so for them it can only be gone.
 */
export function pageMentionView(
	id: string,
	tree: ReadonlyMap<string, PageNode>,
	resolved: Readonly<Record<string, PageRef>>,
	seesEveryPage: boolean,
): PageMentionView {
	const live = tree.get(id) ?? (Object.hasOwn(resolved, id) ? resolved[id] : undefined);
	if (live) return {kind: 'page', id, title: live.title, icon: live.icon};
	return {kind: 'missing', reason: seesEveryPage ? 'deleted' : 'no_access'};
}

export type CardMentionView =
	| {kind: 'card'; id: string; number: number; ref: string; title: string; stageName: string; blocked: boolean}
	| {kind: 'missing'};

/** What a card reference shows: as the bridge resolved it, else as the board has it (a card just mentioned). */
export function cardMentionView(
	id: string,
	resolved: Readonly<Record<string, PageCard>>,
	boardCards: ReadonlyArray<CardSummary>,
	stages: ReadonlyArray<Stage>,
): CardMentionView {
	const known = Object.hasOwn(resolved, id) ? resolved[id] : undefined;
	if (known) {
		return {
			kind: 'card',
			id,
			number: known.number,
			ref: known.ref,
			title: known.title,
			stageName: known.stage_name,
			blocked: known.blocked,
		};
	}
	const card = boardCards.find((candidate) => candidate.id === id);
	if (!card) return {kind: 'missing'};
	const stage = stages.find((candidate) => candidate.id === card.stage);
	return {
		kind: 'card',
		id,
		number: card.number,
		ref: card.ref,
		title: card.title,
		stageName: stage?.name ?? card.stage,
		blocked: card.blocked,
	};
}

// --- access --------------------------------------------------------------------------------------------------------

/** Adds a role or person to a restriction (once), or changes the level they already have. */
export function withAccessEntry<E extends PageAccessEntry>(entries: ReadonlyArray<E>, entry: E): Array<E> {
	const index = entries.findIndex((candidate) => candidate.kind === entry.kind && candidate.id === entry.id);
	if (index < 0) return [...entries, entry];
	return entries.map((candidate, at) => (at === index ? {...candidate, level: entry.level} : candidate));
}

export function withoutAccessEntry<E extends PageAccessEntry>(
	entries: ReadonlyArray<E>,
	kind: PageAccessEntry['kind'],
	id: string,
): Array<E> {
	return entries.filter((entry) => entry.kind !== kind || entry.id !== id);
}

export const PAGE_LEVELS: ReadonlyArray<PageLevel> = ['read', 'edit'];

// --- content -------------------------------------------------------------------------------------------------------

/** The sections of a feature page, as the bridge's template writes them (forge_bridge/src/projects/Docs.ts). */
export const FEATURE_SECTIONS = [
	'Objective',
	'Scope',
	'Behavior',
	'Acceptance criteria',
	'Open questions',
	'Linked work',
] as const;

const text = (value: string) => (value === '' ? [] : [{type: 'text', text: value, styles: {}}]);

/** The feature template's blocks, for the "/" menu: the same headings the bridge starts a feature page with. */
export function featureSectionBlocks(): Array<Record<string, unknown>> {
	return FEATURE_SECTIONS.flatMap((section) => [
		{type: 'heading', props: {level: 2}, content: text(section)},
		section === 'Acceptance criteria'
			? {type: 'checkListItem', props: {checked: false}, content: text('')}
			: {type: 'paragraph', content: text('')},
	]);
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json =>
	typeof value === 'object' && value !== null && !Array.isArray(value);
const isReference = (value: unknown) =>
	isObject(value) && (value.type === 'pageMention' || value.type === 'cardMention');

function inlineText(value: unknown, depth: number): string {
	if (typeof value === 'string') return value;
	if (depth > 8 || typeof value !== 'object' || value === null) return '';
	if (Array.isArray(value)) {
		let result = '';
		let gap = false;
		for (const item of value) {
			if (isReference(item)) {
				gap = true;
				continue;
			}
			let piece = inlineText(item, depth + 1);
			if (gap && piece !== '') {
				if (/\s$/.test(result)) piece = piece.replace(/^[ \t]+/, '');
				else if (result !== '' && !/^\s/.test(piece)) result += ' ';
				gap = false;
			}
			result += piece;
		}
		return gap ? result.replace(/[ \t]+$/, '') : result;
	}
	const item = value as Json;
	if (typeof item.text === 'string') return item.text;
	return 'content' in item ? inlineText(item.content, depth + 1) : '';
}

/**
 * A document's text, one line per block (the bridge's blocksToText): shown read only when the editor can't open a
 * page the bridge let through.
 */
export function blocksToText(blocks: ReadonlyArray<unknown>): string {
	const lines: Array<string> = [];
	const seen = new WeakSet<object>();
	const add = (line: string) => {
		const clean = line.trim();
		if (clean !== '') lines.push(clean);
	};
	const walk = (list: unknown, depth: number) => {
		if (!Array.isArray(list) || depth > 64) return;
		for (const block of list) {
			if (!isObject(block) || seen.has(block)) continue;
			seen.add(block);
			const content = block.content;
			if (isObject(content) && Array.isArray(content.rows)) {
				for (const row of content.rows) {
					if (isObject(row) && Array.isArray(row.cells)) add(row.cells.map((cell) => inlineText(cell, 0)).join('\t'));
				}
			} else {
				add(inlineText(content, 0));
			}
			if (isObject(block.props) && typeof block.props.caption === 'string') add(block.props.caption);
			walk(block.children, depth + 1);
		}
	};
	walk(blocks, 0);
	return lines.join('\n');
}
