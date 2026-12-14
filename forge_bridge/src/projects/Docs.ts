// SPDX-License-Identifier: AGPL-3.0-or-later

// A project's docs: nested pages, their content, links, images, linked cards and who may see them. Ported from the
// Rath Forge Hub website (lib/hub/pages.ts), with Notion-like page restrictions on top of the project's roles.
//
// Who may do what with a page:
//   * the project's permissions first (docs.read, docs.create, docs.edit, docs.archive, docs.restrict);
//   * then the page's restriction, and every restriction above it: a restricted page lists roles and people, each
//     with read or edit, and only they get in. A restriction only ever narrows what the roles allow, and it covers the
//     page's sub-pages. docs.restrict holders (and Forge admins) are never kept out, so nothing is ever lost.
// A page someone may not read is answered as missing, the same as one that doesn't exist.

import {randomUUID} from 'node:crypto';
import type {Reply} from '../Protocol';
import {blocksToText, checkBlocks, checkTitle, referencesOf} from './Blocks';
import type {Database} from './Database';
import {
	type ArchivedPage,
	FILE_URL_PREFIX,
	PAGE_TEMPLATES,
	type PageAccess,
	type PageAccessEntry,
	type PageCard,
	type PageDetail,
	type PageFile,
	type PageLevel,
	type PageNode,
	type PageRef,
	type PageSaved,
	type PagesResponse,
	type PageTemplate,
	type SearchResponse,
	type SearchResult,
} from './DocTypes';
import type {Access, Actor, Projects} from './Projects';
import type {CardType, Person} from './ProjectTypes';
import type {SearchIndex} from './SearchIndex';
import {invalid, notAllowed, notFound, Refusal} from './Validate';

/** A page's row, without its content (enough for the tree and for access). */
interface TreeRow {
	id: string;
	parent_id: string | null;
	position: number;
	title: string;
	icon: string | null;
	restricted: number;
	archived_at: string | null;
	archived_by: string | null;
}

interface PageRow extends TreeRow {
	project_id: string;
	content: string;
	content_text: string;
	revision: number;
	created_at: string;
	created_by: string;
	updated_at: string;
	updated_by: string;
}

interface AccessRow {
	page_id: string;
	kind: 'role' | 'user';
	subject_id: string;
	level: PageLevel;
}

interface CardRow {
	id: string;
	number: number;
	title: string;
	type: CardType;
	stage: string;
	assignee_id: string | null;
	blocked_reason: string | null;
	servers: string;
}

type Level = 'none' | PageLevel;
const RANK: Record<Level, number> = {none: 0, read: 1, edit: 2};
const lower = (a: Level, b: Level): Level => (RANK[a] <= RANK[b] ? a : b);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DATA_IMAGE = /^data:image\/(webp|png|jpeg|gif);base64,([A-Za-z0-9+/]+={0,2})$/;

export const DOC_LIMITS = {
	/** Entries in one page restriction. */
	accessEntries: 100,
	/** An uploaded image as a data: URL. A request travels over NATS, whose messages stop at 1 MiB. */
	fileData: 700_000,
	filesPerPage: 300,
	/** Search results sent back. */
	searchResults: 30,
	/** Edits by one person to one page within this many minutes are one entry in the activity list. */
	editLogMinutes: 10,
} as const;

const MISSING = 'This page doesn’t exist, or you can’t see it.';
const READ_ONLY = 'This page is restricted: you can read it, but not change it.';

const text = (value: string) => (value === '' ? [] : [{type: 'text', text: value, styles: {}}]);

/** The sections of a feature page, in order (the website's template). */
export const FEATURE_SECTIONS = [
	'Objective',
	'Scope',
	'Behavior',
	'Acceptance criteria',
	'Open questions',
	'Linked work',
] as const;

/** What a new page starts with. */
export function templateBlocks(template: PageTemplate): Array<unknown> {
	if (template === 'blank') return [];
	return FEATURE_SECTIONS.flatMap((section) => [
		{type: 'heading', props: {level: 2}, content: text(section)},
		section === 'Acceptance criteria'
			? {type: 'checkListItem', props: {checked: false}, content: text('')}
			: {type: 'paragraph', content: text('')},
	]);
}

const segmenter = new Intl.Segmenter(undefined, {granularity: 'grapheme'});

/** A page icon: one emoji, or null to clear it. */
export function pageIcon(value: unknown): string | null {
	if (value === null || value === '') return null;
	if (typeof value !== 'string' || value.length > 32) throw invalid('An icon is one emoji.');
	const graphemes = [...segmenter.segment(value)];
	if (graphemes.length !== 1 || !/\p{Extended_Pictographic}|\p{Regional_Indicator}|⃣/u.test(value)) {
		throw invalid('An icon is one emoji.');
	}
	return value;
}

function pageTitle(value: unknown): string {
	const checked = checkTitle(typeof value === 'string' ? value : '');
	if (!checked.ok) throw invalid(checked.error);
	return checked.title;
}

function pageId(value: unknown, field = 'The page'): string {
	if (typeof value !== 'string' || !UUID.test(value)) throw invalid(`${field} must be a page id.`);
	return value;
}

/** The magic bytes of each image type we accept: what was sent must be what it says it is. */
function looksLike(type: string, bytes: Buffer): boolean {
	const starts = (...values: Array<number>) => values.every((value, index) => bytes[index] === value);
	switch (type) {
		case 'png':
			return starts(0x89, 0x50, 0x4e, 0x47);
		case 'jpeg':
			return starts(0xff, 0xd8, 0xff);
		case 'gif':
			return starts(0x47, 0x49, 0x46, 0x38);
		case 'webp':
			return starts(0x52, 0x49, 0x46, 0x46) && bytes.subarray(8, 12).toString('latin1') === 'WEBP';
		default:
			return false;
	}
}

/** Pages in tree order: each page, then its sub-pages, siblings by position. A page whose parent isn't there comes last. */
export function treeOrder<T extends {id: string; parent_id: string | null; position: number; title: string}>(
	rows: ReadonlyArray<T>,
): Array<T> {
	const ids = new Set(rows.map((row) => row.id));
	const children = new Map<string | null, Array<T>>();
	for (const row of rows) {
		const parent = row.parent_id !== null && ids.has(row.parent_id) ? row.parent_id : null;
		const list = children.get(parent) ?? [];
		list.push(row);
		children.set(parent, list);
	}
	for (const list of children.values()) {
		list.sort((a, b) => a.position - b.position || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
	}
	const ordered: Array<T> = [];
	const seen = new Set<string>();
	const walk = (parent: string | null) => {
		for (const row of children.get(parent) ?? []) {
			if (seen.has(row.id)) continue;
			seen.add(row.id);
			ordered.push(row);
			walk(row.id);
		}
	};
	walk(null);
	return ordered;
}

/** The pages of one project as one person sees them: what level each page lets them in at. */
export class PageView {
	readonly rows: Map<string, TreeRow>;
	private readonly levels = new Map<string, Level>();
	private readonly entries = new Map<string, Array<AccessRow>>();
	private readonly bypass: boolean;
	private readonly reads: boolean;

	constructor(
		rows: Array<TreeRow>,
		entries: Array<AccessRow>,
		private readonly roleIds: ReadonlySet<string>,
		private readonly userId: string,
		readonly access: Access,
	) {
		this.rows = new Map(rows.map((row) => [row.id, row]));
		for (const entry of entries) {
			const list = this.entries.get(entry.page_id) ?? [];
			list.push(entry);
			this.entries.set(entry.page_id, list);
		}
		this.bypass = access.permissions.includes('docs.restrict');
		this.reads = access.permissions.includes('docs.read');
	}

	/** What the page's own restriction gives this person (only asked of a restricted page). */
	private own(pageId: string): Level {
		let level: Level = 'none';
		for (const entry of this.entries.get(pageId) ?? []) {
			const matches =
				(entry.kind === 'role' && this.roleIds.has(entry.subject_id)) ||
				(entry.kind === 'user' && entry.subject_id === this.userId);
			if (matches && RANK[entry.level] > RANK[level]) level = entry.level;
		}
		return level;
	}

	/** How far the restrictions on this page and above it let this person in ('edit' when nothing restricts it). */
	level(id: string): Level {
		const known = this.levels.get(id);
		if (known) return known;
		if (!this.reads) return 'none';
		const chain: Array<TreeRow> = [];
		let current = this.rows.get(id);
		while (current && !this.levels.has(current.id)) {
			if (chain.length > this.rows.size) return 'none';
			chain.push(current);
			current = current.parent_id ? this.rows.get(current.parent_id) : undefined;
		}
		let level: Level = current ? (this.levels.get(current.id) ?? 'none') : 'edit';
		for (let index = chain.length - 1; index >= 0; index--) {
			const row = chain[index];
			if (row.restricted && !this.bypass) level = lower(level, this.own(row.id));
			this.levels.set(row.id, level);
		}
		return this.levels.get(id) ?? 'none';
	}

	canRead(id: string): boolean {
		return this.rows.has(id) && this.level(id) !== 'none';
	}

	/** Edit the page's content: docs.edit, and nothing restricting the page to reading. */
	canEdit(id: string): boolean {
		return this.access.permissions.includes('docs.edit') && this.level(id) === 'edit';
	}

	live(id: string): TreeRow | null {
		const row = this.rows.get(id);
		return row && row.archived_at === null ? row : null;
	}

	ref(row: TreeRow): PageRef {
		return {id: row.id, title: row.title, icon: row.icon};
	}

	/** The ancestors of a page, top level first. */
	ancestors(row: TreeRow): Array<TreeRow> {
		const path: Array<TreeRow> = [];
		let current = row.parent_id ? this.rows.get(row.parent_id) : undefined;
		while (current && path.length <= this.rows.size) {
			path.unshift(current);
			current = current.parent_id ? this.rows.get(current.parent_id) : undefined;
		}
		return path;
	}
}

export class Docs {
	constructor(
		private readonly store: Database,
		private readonly projects: Projects,
		private readonly index: SearchIndex,
	) {}

	private get db() {
		return this.store.db;
	}

	// Reading ----------------------------------------------------------------------------------------------------------

	view(access: Access): PageView {
		const rows = this.db
			.prepare(
				`SELECT id, parent_id, position, title, icon, restricted, archived_at, archived_by FROM pages
					WHERE project_id = ? ORDER BY position, title, id`,
			)
			.all(access.project.id) as unknown as Array<TreeRow>;
		const entries = this.db
			.prepare(
				`SELECT a.page_id, a.kind, a.subject_id, a.level FROM page_access a JOIN pages p ON p.id = a.page_id
					WHERE p.project_id = ?`,
			)
			.all(access.project.id) as unknown as Array<AccessRow>;
		const roleIds = access.member ? this.projects.memberRoleIds(access.project.id, access.actor.userId) : [];
		return new PageView(rows, entries, new Set(roleIds), access.actor.userId, access);
	}

	private node(row: TreeRow): PageNode {
		return {
			id: row.id,
			parent_id: row.parent_id,
			position: row.position,
			title: row.title,
			icon: row.icon,
			restricted: row.restricted === 1,
		};
	}

	/** A live page this person may read, with its content. */
	private row(view: PageView, id: unknown): PageRow {
		if (typeof id !== 'string' || !UUID.test(id) || !view.live(id) || !view.canRead(id)) throw notFound(MISSING);
		const row = this.db
			.prepare('SELECT * FROM pages WHERE id = ? AND project_id = ? AND archived_at IS NULL')
			.get(id, view.access.project.id) as PageRow | undefined;
		if (!row) throw notFound(MISSING);
		return row;
	}

	private requireEditor(view: PageView, id: string): void {
		this.projects.require(view.access, 'docs.edit');
		if (!view.canEdit(id)) throw notAllowed(READ_ONLY);
	}

	/** Moving, archiving and restricting change the tree around a page: the page's restriction must not stop it. */
	private requireUnrestricted(view: PageView, id: string): void {
		if (view.level(id) !== 'edit') throw notAllowed(READ_ONLY);
	}

	list(access: Access): PagesResponse {
		this.projects.require(access, 'docs.read');
		const view = this.view(access);
		const pages = treeOrder(
			[...view.rows.values()].filter((row) => row.archived_at === null && view.canRead(row.id)),
		).map((row) => this.node(row));
		return {
			pages,
			can: {
				create: access.permissions.includes('docs.create'),
				archive: access.permissions.includes('docs.archive'),
				restrict: access.permissions.includes('docs.restrict'),
			},
		};
	}

	page(access: Access, id: unknown): PageDetail {
		this.projects.require(access, 'docs.read');
		const view = this.view(access);
		const row = this.row(view, id);
		const checked = checkBlocks(JSON.parse(row.content) as unknown);
		const content = checked.ok ? checked.blocks : null;
		const children = [...view.rows.values()]
			.filter((child) => child.parent_id === row.id && child.archived_at === null && view.canRead(child.id))
			.map((child) => view.ref(child));
		const linkedFrom = (
			this.db.prepare('SELECT source_id FROM page_links WHERE target_id = ?').all(row.id) as Array<{
				source_id: string;
			}>
		)
			.map((link) => view.live(link.source_id))
			.filter((source): source is TreeRow => source !== null && view.canRead(source.id))
			.map((source) => view.ref(source))
			.sort((a, b) => a.title.localeCompare(b.title));
		const references = referencesOf(content ?? []);
		const pages: Record<string, PageRef> = {};
		for (const pageRef of references.pageIds) {
			const target = view.live(pageRef);
			if (target && view.canRead(target.id)) pages[pageRef] = view.ref(target);
		}
		const cards: Record<string, PageCard> = {};
		for (const card of this.cardsById(access, references.cardIds)) cards[card.id] = card;
		const editable = view.canEdit(row.id);
		const unrestricted = view.level(row.id) === 'edit';
		return {
			id: row.id,
			project: {slug: access.project.slug, key: access.project.key},
			parent_id: row.parent_id,
			title: row.title,
			icon: row.icon,
			content,
			text: content === null ? row.content_text : null,
			revision: row.revision,
			created_at: row.created_at,
			created_by: this.projects.person(row.created_by),
			updated_at: row.updated_at,
			updated_by: this.projects.person(row.updated_by),
			path: view.ancestors(row).map((ancestor) => view.ref(ancestor)),
			children,
			linked_from: linkedFrom,
			cards: this.linkedCards(access, row.id),
			references: {pages, cards},
			can: {
				edit: editable,
				create: access.permissions.includes('docs.create') && unrestricted,
				archive: access.permissions.includes('docs.archive') && unrestricted,
				restrict: access.permissions.includes('docs.restrict'),
				link_cards: editable && access.permissions.includes('cards.read'),
			},
			access: access.permissions.includes('docs.restrict') ? this.accessOf(view, row) : null,
		};
	}

	// Writing ----------------------------------------------------------------------------------------------------------

	private nextPosition(projectId: string, parentId: string | null, exceptId: string | null = null): number {
		const row = this.db
			.prepare(
				`SELECT COALESCE(MAX(position) + 1, 0) AS next FROM pages
					WHERE project_id = ? AND parent_id IS ? AND archived_at IS NULL AND id IS NOT ?`,
			)
			.get(projectId, parentId, exceptId) as {next: number};
		return row.next;
	}

	/** The live pages under `parentId`, in order. */
	private siblings(projectId: string, parentId: string | null, exceptId: string): Array<string> {
		return (
			this.db
				.prepare(
					`SELECT id FROM pages WHERE project_id = ? AND parent_id IS ? AND archived_at IS NULL AND id != ?
						ORDER BY position, title, id`,
				)
				.all(projectId, parentId, exceptId) as Array<{id: string}>
		).map((row) => row.id);
	}

	private renumber(order: ReadonlyArray<string>): void {
		const update = this.db.prepare('UPDATE pages SET position = ? WHERE id = ? AND position IS NOT ?');
		order.forEach((id, index) => update.run(index, id, index));
	}

	/** The pages a page refers to, from the content just stored. */
	private syncLinks(pageId: string, blocks: Array<unknown>): void {
		this.db.prepare('DELETE FROM page_links WHERE source_id = ?').run(pageId);
		const insert = this.db.prepare('INSERT OR IGNORE INTO page_links (source_id, target_id) VALUES (?, ?)');
		for (const target of referencesOf(blocks).pageIds) if (target !== pageId) insert.run(pageId, target);
	}

	create(access: Access, input: Record<string, unknown>): PageNode {
		this.projects.require(access, 'docs.read', 'docs.create');
		const title = pageTitle(input.title);
		const icon = input.icon === undefined ? null : pageIcon(input.icon);
		const template = input.template ?? 'blank';
		if (!PAGE_TEMPLATES.includes(template as PageTemplate)) throw invalid('That template doesn’t exist.');
		const parentId = input.parent_id === undefined || input.parent_id === null ? null : pageId(input.parent_id);
		return this.store.transaction(() => {
			const view = this.view(access);
			if (parentId !== null) {
				this.row(view, parentId);
				this.requireUnrestricted(view, parentId);
			}
			const id = randomUUID();
			const now = this.store.stamp();
			const actor = access.actor.userId;
			const blocks = templateBlocks(template as PageTemplate);
			const contentText = blocksToText(blocks);
			this.db
				.prepare(
					`INSERT INTO pages (id, project_id, parent_id, position, title, icon, content, content_text, created_at,
						created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				)
				.run(
					id,
					access.project.id,
					parentId,
					this.nextPosition(access.project.id, parentId),
					title,
					icon,
					JSON.stringify(blocks),
					contentText,
					now,
					actor,
					now,
					actor,
				);
			this.syncLinks(id, blocks);
			this.index.put('page', id, access.project.id, title, contentText);
			this.projects.log(access.project.id, actor, 'page.create', title, {page: id});
			const created = this.db.prepare('SELECT * FROM pages WHERE id = ?').get(id) as unknown as TreeRow;
			return this.node(created);
		});
	}

	private conflict(row: PageRow): Refusal {
		return new Refusal(409, 'conflict', 'Someone else saved this page after you opened it.', {
			revision: row.revision,
			updated_at: row.updated_at,
			updated_by: this.projects.person(row.updated_by),
		});
	}

	/** One entry per person and page every few minutes, so autosave doesn't flood the activity list. */
	private logEdit(access: Access, row: PageRow, title: string): void {
		const last = this.db
			.prepare(
				`SELECT at FROM activity WHERE project_id = ? AND actor_id = ? AND action = 'page.edit'
					AND json_extract(detail, '$.page') = ? ORDER BY id DESC LIMIT 1`,
			)
			.get(access.project.id, access.actor.userId, row.id) as {at: string} | undefined;
		const gap = DOC_LIMITS.editLogMinutes * 60_000;
		if (last && this.store.now().getTime() - Date.parse(last.at) < gap) return;
		this.projects.log(access.project.id, access.actor.userId, 'page.edit', title, {page: row.id});
	}

	save(access: Access, id: unknown, input: Record<string, unknown>): PageSaved {
		this.projects.require(access, 'docs.read', 'docs.edit');
		const checked = checkBlocks(input.content);
		if (!checked.ok) throw invalid(checked.error);
		const revision = input.revision;
		if (typeof revision !== 'number' || !Number.isInteger(revision)) throw invalid('Send the page’s revision.');
		return this.store.transaction(() => {
			const view = this.view(access);
			const row = this.row(view, id);
			this.requireEditor(view, row.id);
			if (input.force !== true && revision !== row.revision) throw this.conflict(row);
			const title = input.title === undefined ? row.title : pageTitle(input.title);
			const content = JSON.stringify(checked.blocks);
			if (title === row.title && content === row.content) {
				return {revision: row.revision, updated_at: row.updated_at};
			}
			const now = this.store.stamp();
			const contentText = blocksToText(checked.blocks);
			this.db
				.prepare(
					`UPDATE pages SET title = ?, content = ?, content_text = ?, revision = revision + 1, updated_at = ?,
						updated_by = ? WHERE id = ?`,
				)
				.run(title, content, contentText, now, access.actor.userId, row.id);
			this.syncLinks(row.id, checked.blocks);
			this.index.put('page', row.id, access.project.id, title, contentText);
			this.logEdit(access, row, title);
			return {revision: row.revision + 1, updated_at: now};
		});
	}

	/** A new title (an edit: the revision moves) and/or a new icon (not an edit). */
	rename(access: Access, id: unknown, input: Record<string, unknown>): PageSaved {
		this.projects.require(access, 'docs.read', 'docs.edit');
		if (input.title === undefined && input.icon === undefined) throw invalid('Send a title or an icon.');
		const title = input.title === undefined ? null : pageTitle(input.title);
		const icon = input.icon === undefined ? undefined : pageIcon(input.icon);
		return this.store.transaction(() => {
			const view = this.view(access);
			const row = this.row(view, id);
			this.requireEditor(view, row.id);
			let saved: PageSaved = {revision: row.revision, updated_at: row.updated_at};
			if (title !== null && title !== row.title) {
				const now = this.store.stamp();
				this.db
					.prepare('UPDATE pages SET title = ?, revision = revision + 1, updated_at = ?, updated_by = ? WHERE id = ?')
					.run(title, now, access.actor.userId, row.id);
				this.index.put('page', row.id, access.project.id, title, row.content_text);
				this.projects.log(access.project.id, access.actor.userId, 'page.rename', title, {
					page: row.id,
					from: row.title,
				});
				saved = {revision: row.revision + 1, updated_at: now};
			}
			if (icon !== undefined && icon !== row.icon) {
				this.db.prepare('UPDATE pages SET icon = ? WHERE id = ?').run(icon, row.id);
			}
			return saved;
		});
	}

	move(access: Access, id: unknown, input: Record<string, unknown>): PagesResponse {
		this.projects.require(access, 'docs.read', 'docs.archive');
		const parentId = input.parent_id === undefined || input.parent_id === null ? null : pageId(input.parent_id);
		const position = input.position;
		if (
			position !== undefined &&
			position !== null &&
			(typeof position !== 'number' || !Number.isInteger(position) || position < 0)
		) {
			throw invalid('The position must be a whole number from 0.');
		}
		this.store.transaction(() => {
			const view = this.view(access);
			const row = this.row(view, id);
			this.requireUnrestricted(view, row.id);
			if (parentId !== null) {
				const parent = this.row(view, parentId);
				this.requireUnrestricted(view, parent.id);
				if (parent.id === row.id || view.ancestors(parent).some((ancestor) => ancestor.id === row.id)) {
					throw invalid('A page can’t go inside itself or one of its sub-pages.');
				}
			}
			const order = this.siblings(access.project.id, parentId, row.id);
			const at = Math.min(typeof position === 'number' ? position : order.length, order.length);
			order.splice(at, 0, row.id);
			if (parentId !== row.parent_id) {
				this.db.prepare('UPDATE pages SET parent_id = ? WHERE id = ?').run(parentId, row.id);
				this.renumber(this.siblings(access.project.id, row.parent_id, row.id));
				const to = parentId === null ? null : (view.live(parentId)?.title ?? null);
				this.projects.log(access.project.id, access.actor.userId, 'page.move', row.title, {page: row.id, to});
			}
			this.renumber(order);
		});
		return this.list(access);
	}

	/** Archives a page and every page under it, with one timestamp: that is how restore knows them. */
	archive(access: Access, id: unknown): void {
		this.projects.require(access, 'docs.read', 'docs.archive');
		this.store.transaction(() => {
			const view = this.view(access);
			const row = this.row(view, id);
			this.requireUnrestricted(view, row.id);
			const ids = (
				this.db
					.prepare(
						`WITH RECURSIVE sub (id) AS (
							SELECT ?
							UNION SELECT p.id FROM pages p JOIN sub ON p.parent_id = sub.id WHERE p.archived_at IS NULL
						) SELECT id FROM sub`,
					)
					.all(row.id) as Array<{id: string}>
			).map((entry) => entry.id);
			const now = this.store.stamp();
			const update = this.db.prepare('UPDATE pages SET archived_at = ?, archived_by = ? WHERE id = ?');
			for (const pageRef of ids) {
				update.run(now, access.actor.userId, pageRef);
				this.index.drop(pageRef);
			}
			this.renumber(this.siblings(access.project.id, row.parent_id, row.id));
			this.projects.log(access.project.id, access.actor.userId, 'page.archive', row.title, {
				page: row.id,
				pages: ids.length,
			});
		});
	}

	archived(access: Access): {pages: Array<ArchivedPage>} {
		this.projects.require(access, 'docs.read', 'docs.archive');
		const view = this.view(access);
		const pages = [...view.rows.values()]
			.filter((row) => {
				if (row.archived_at === null || !view.canRead(row.id)) return false;
				const parent = row.parent_id ? view.rows.get(row.parent_id) : undefined;
				return !parent || parent.archived_at === null;
			})
			.sort((a, b) => (b.archived_at ?? '').localeCompare(a.archived_at ?? '') || a.title.localeCompare(b.title))
			.map((row) => ({
				id: row.id,
				title: row.title,
				icon: row.icon,
				archived_at: row.archived_at ?? '',
				archived_by: this.projects.person(row.archived_by ?? ''),
				path: view.ancestors(row).map((ancestor) => ancestor.title),
			}));
		return {pages};
	}

	/** Brings back an archived page and the pages archived with it, as the last page of its parent. */
	restore(access: Access, id: unknown): PageNode {
		this.projects.require(access, 'docs.read', 'docs.archive');
		return this.store.transaction(() => {
			const view = this.view(access);
			const tree = typeof id === 'string' ? view.rows.get(id) : undefined;
			if (!tree || tree.archived_at === null || !view.canRead(tree.id)) throw notFound(MISSING);
			const parent = tree.parent_id ? view.rows.get(tree.parent_id) : undefined;
			if (parent && parent.archived_at !== null) {
				throw invalid(`Restore the page it was under first: ${parent.title}.`);
			}
			const ids = (
				this.db
					.prepare(
						`WITH RECURSIVE sub (id) AS (
							SELECT ?
							UNION SELECT p.id FROM pages p JOIN sub ON p.parent_id = sub.id WHERE p.archived_at = ?
						) SELECT id FROM sub`,
					)
					.all(tree.id, tree.archived_at) as Array<{id: string}>
			).map((entry) => entry.id);
			const update = this.db.prepare('UPDATE pages SET archived_at = NULL, archived_by = NULL WHERE id = ?');
			const read = this.db.prepare('SELECT title, content_text FROM pages WHERE id = ?');
			for (const pageRef of ids) {
				update.run(pageRef);
				const page = read.get(pageRef) as {title: string; content_text: string};
				this.index.put('page', pageRef, access.project.id, page.title, page.content_text);
			}
			this.db
				.prepare('UPDATE pages SET position = ? WHERE id = ?')
				.run(this.nextPosition(access.project.id, tree.parent_id, tree.id), tree.id);
			this.projects.log(access.project.id, access.actor.userId, 'page.restore', tree.title, {
				page: tree.id,
				pages: ids.length,
			});
			return this.node(this.db.prepare('SELECT * FROM pages WHERE id = ?').get(tree.id) as unknown as TreeRow);
		});
	}

	// Access -----------------------------------------------------------------------------------------------------------

	private accessOf(view: PageView, row: TreeRow): PageAccess {
		const roles = new Map(this.projects.roles(view.access.project.id).map((role) => [role.id, role]));
		const entries = (
			this.db
				.prepare('SELECT page_id, kind, subject_id, level FROM page_access WHERE page_id = ? ORDER BY kind, rowid')
				.all(row.id) as unknown as Array<AccessRow>
		).flatMap((entry): Array<PageAccess['entries'][number]> => {
			if (entry.kind === 'role') {
				const role = roles.get(entry.subject_id);
				if (!role) return [];
				return [
					{
						kind: 'role',
						id: entry.subject_id,
						level: entry.level,
						name: role.name,
						color: role.color,
						person: null,
					},
				];
			}
			const person: Person = this.projects.person(entry.subject_id);
			return [
				{
					kind: 'user',
					id: entry.subject_id,
					level: entry.level,
					name: this.projects.nameOf(entry.subject_id),
					color: null,
					person,
				},
			];
		});
		const above = view
			.ancestors(row)
			.reverse()
			.find((ancestor) => ancestor.restricted === 1);
		return {restricted: row.restricted === 1, entries, inherited_from: above ? view.ref(above) : null};
	}

	setAccess(access: Access, id: unknown, input: Record<string, unknown>): PageAccess {
		this.projects.require(access, 'docs.read', 'docs.restrict');
		if (typeof input.restricted !== 'boolean') throw invalid('Say whether the page is restricted.');
		const restricted = input.restricted;
		const raw = input.entries === undefined ? [] : input.entries;
		if (!Array.isArray(raw)) throw invalid('The entries must be a list.');
		if (raw.length > DOC_LIMITS.accessEntries) {
			throw invalid(`A page can list up to ${DOC_LIMITS.accessEntries} roles and people.`);
		}
		const roleIds = new Set(this.projects.roles(access.project.id).map((role) => role.id));
		const entries = new Map<string, PageAccessEntry>();
		for (const value of raw) {
			if (value === null || typeof value !== 'object') throw invalid('Each entry is a role or a person.');
			const entry = value as Record<string, unknown>;
			const level = entry.level;
			if (level !== 'read' && level !== 'edit') throw invalid('Each entry’s level is read or edit.');
			if (entry.kind === 'role') {
				if (typeof entry.id !== 'string' || !roleIds.has(entry.id))
					throw invalid('That role isn’t one of this project’s.');
			} else if (entry.kind === 'user') {
				if (typeof entry.id !== 'string' || !this.projects.isMember(access.project.id, entry.id)) {
					throw invalid('That person isn’t a member of this project.');
				}
			} else {
				throw invalid('Each entry is a role or a person.');
			}
			entries.set(`${entry.kind}:${entry.id}`, {kind: entry.kind, id: entry.id, level});
		}
		return this.store.transaction(() => {
			const view = this.view(access);
			const row = this.row(view, id);
			this.db.prepare('DELETE FROM page_access WHERE page_id = ?').run(row.id);
			if (restricted) {
				const insert = this.db.prepare(
					'INSERT INTO page_access (page_id, kind, subject_id, level) VALUES (?, ?, ?, ?)',
				);
				for (const entry of entries.values()) insert.run(row.id, entry.kind, entry.id, entry.level);
			}
			this.db.prepare('UPDATE pages SET restricted = ? WHERE id = ?').run(restricted ? 1 : 0, row.id);
			this.projects.log(access.project.id, access.actor.userId, 'page.access', row.title, {
				page: row.id,
				restricted,
				entries: restricted ? entries.size : 0,
			});
			const fresh = this.view(access);
			return this.accessOf(fresh, fresh.rows.get(row.id) as TreeRow);
		});
	}

	// Files ------------------------------------------------------------------------------------------------------------

	upload(access: Access, id: unknown, input: Record<string, unknown>): PageFile {
		this.projects.require(access, 'docs.read', 'docs.edit');
		const data = input.data;
		if (typeof data !== 'string') throw invalid('Send the image as a data: URL.');
		if (data.length > DOC_LIMITS.fileData) throw invalid('That image is too big. Make it smaller, then try again.');
		const match = DATA_IMAGE.exec(data);
		if (!match) throw invalid('Images must be PNG, JPEG, GIF or WebP.');
		const bytes = Buffer.from(match[2], 'base64');
		if (bytes.length === 0 || !looksLike(match[1], bytes)) throw invalid('That file isn’t the image it says it is.');
		return this.store.transaction(() => {
			const view = this.view(access);
			const row = this.row(view, id);
			this.requireEditor(view, row.id);
			const count = this.db.prepare('SELECT COUNT(*) AS n FROM page_files WHERE page_id = ?').get(row.id) as {
				n: number;
			};
			if (count.n >= DOC_LIMITS.filesPerPage) throw invalid('This page has as many images as it can hold.');
			const fileId = randomUUID();
			this.db
				.prepare(
					`INSERT INTO page_files (id, project_id, page_id, content_type, data, size, created_by, created_at)
						VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
				)
				.run(
					fileId,
					access.project.id,
					row.id,
					`image/${match[1]}`,
					bytes,
					bytes.length,
					access.actor.userId,
					this.store.stamp(),
				);
			return {id: fileId, url: `${FILE_URL_PREFIX}${fileId}`};
		});
	}

	/** An uploaded image, to whoever may read the page it was uploaded to (archived pages too). */
	file(access: Access, fileId: unknown): Reply {
		this.projects.require(access, 'docs.read');
		if (typeof fileId !== 'string' || !UUID.test(fileId)) throw notFound('This image doesn’t exist.');
		const row = this.db
			.prepare('SELECT page_id, content_type, data FROM page_files WHERE id = ? AND project_id = ?')
			.get(fileId, access.project.id) as {page_id: string; content_type: string; data: Uint8Array} | undefined;
		if (!row || !this.view(access).canRead(row.page_id)) throw notFound('This image doesn’t exist.');
		return {
			status: 200,
			body_base64: Buffer.from(row.data).toString('base64'),
			headers: {'content-type': row.content_type, 'cache-control': 'private, max-age=31536000, immutable'},
		};
	}

	// Cards ------------------------------------------------------------------------------------------------------------

	private cardsById(access: Access, ids: ReadonlyArray<string>): Array<PageCard> {
		if (ids.length === 0 || !access.permissions.includes('cards.read')) return [];
		const marks = ids.map(() => '?').join(', ');
		const rows = this.db
			.prepare(
				`SELECT id, number, title, type, stage, assignee_id, blocked_reason, servers FROM project_cards
					WHERE project_id = ? AND archived = 0 AND id IN (${marks}) ORDER BY number`,
			)
			.all(access.project.id, ...ids) as unknown as Array<CardRow>;
		const stages = new Map(this.projects.stages(access.project.id).map((stage) => [stage.id, stage.name]));
		return rows.map((row) => ({
			id: row.id,
			number: row.number,
			ref: `${access.project.key}-${row.number}`,
			title: row.title,
			type: row.type,
			stage: row.stage,
			stage_name: stages.get(row.stage) ?? row.stage,
			assignee: row.assignee_id ? this.projects.person(row.assignee_id) : null,
			blocked: row.blocked_reason !== null,
			servers: (() => {
				try {
					return JSON.parse(row.servers) as Array<string>;
				} catch {
					return [];
				}
			})(),
		}));
	}

	private linkedCards(access: Access, pageRef: string): Array<PageCard> {
		const ids = (
			this.db.prepare('SELECT card_id FROM page_cards WHERE page_id = ?').all(pageRef) as Array<{card_id: string}>
		).map((row) => row.card_id);
		return this.cardsById(access, ids);
	}

	private cardId(access: Access, number: number): string {
		const row = this.db
			.prepare('SELECT id FROM project_cards WHERE project_id = ? AND number = ? AND archived = 0')
			.get(access.project.id, number) as {id: string} | undefined;
		if (!row) throw notFound(`${access.project.key}-${number} doesn’t exist, or was archived.`);
		return row.id;
	}

	linkCard(access: Access, id: unknown, number: number): {cards: Array<PageCard>} {
		this.projects.require(access, 'docs.read', 'cards.read');
		return this.store.transaction(() => {
			const view = this.view(access);
			const row = this.row(view, id);
			this.requireEditor(view, row.id);
			this.db
				.prepare('INSERT OR IGNORE INTO page_cards (page_id, card_id, added_by, added_at) VALUES (?, ?, ?, ?)')
				.run(row.id, this.cardId(access, number), access.actor.userId, this.store.stamp());
			return {cards: this.linkedCards(access, row.id)};
		});
	}

	unlinkCard(access: Access, id: unknown, number: number): {cards: Array<PageCard>} {
		this.projects.require(access, 'docs.read', 'cards.read');
		return this.store.transaction(() => {
			const view = this.view(access);
			const row = this.row(view, id);
			this.requireEditor(view, row.id);
			this.db
				.prepare('DELETE FROM page_cards WHERE page_id = ? AND card_id = ?')
				.run(row.id, this.cardId(access, number));
			return {cards: this.linkedCards(access, row.id)};
		});
	}

	/** The live pages linked to a card that this person may read (for the card's detail). */
	pagesOfCard(access: Access, cardId: string): Array<PageRef> {
		if (!access.permissions.includes('docs.read')) return [];
		const ids = (
			this.db.prepare('SELECT page_id FROM page_cards WHERE card_id = ?').all(cardId) as Array<{page_id: string}>
		).map((row) => row.page_id);
		if (ids.length === 0) return [];
		const view = this.view(access);
		return ids
			.map((pageRef) => view.live(pageRef))
			.filter((row): row is TreeRow => row !== null && view.canRead(row.id))
			.map((row) => view.ref(row))
			.sort((a, b) => a.title.localeCompare(b.title));
	}

	// Search -----------------------------------------------------------------------------------------------------------

	search(actor: Actor, query: unknown, slug: unknown): SearchResponse {
		const words = typeof query === 'string' ? query.trim() : '';
		if (words === '') return {results: []};
		const accesses =
			typeof slug === 'string' && slug !== '' ? [this.projects.access(slug, actor)] : this.projects.accessAll(actor);
		const searchable = accesses.filter(
			(access) => access.permissions.includes('docs.read') || access.permissions.includes('cards.read'),
		);
		const byId = new Map(searchable.map((access) => [access.project.id, access]));
		const views = new Map<string, PageView>();
		const results: Array<SearchResult> = [];
		for (const match of this.index.find(words, [...byId.keys()], 150)) {
			if (results.length >= DOC_LIMITS.searchResults) break;
			const access = byId.get(match.project_id);
			if (!access) continue;
			const project = {
				slug: access.project.slug,
				name: access.project.name,
				key: access.project.key,
				color: access.project.color,
			};
			if (match.kind === 'page') {
				if (!access.permissions.includes('docs.read')) continue;
				let view = views.get(access.project.id);
				if (!view) {
					view = this.view(access);
					views.set(access.project.id, view);
				}
				const row = view.live(match.ref);
				if (!row || !view.canRead(row.id)) continue;
				results.push({kind: 'page', project, id: row.id, title: row.title, icon: row.icon, snippet: match.snippet});
			} else {
				const [card] = this.cardsById(access, [match.ref]);
				if (!card) continue;
				results.push({
					kind: 'card',
					project,
					number: card.number,
					ref: card.ref,
					title: card.title,
					stage_name: card.stage_name,
					snippet: match.snippet,
				});
			}
		}
		return {results};
	}
}
