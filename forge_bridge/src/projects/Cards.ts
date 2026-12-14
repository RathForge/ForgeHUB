// SPDX-License-Identifier: AGPL-3.0-or-later

// A project's cards and their comments. Every change checks the acting person's permissions here, so the app, MCP and
// Discord follow the same rules.

import {randomUUID} from 'node:crypto';
import type {Database} from './Database';
import type {Access, Actor, Projects} from './Projects';
import type {
	BoardResponse,
	Card,
	CardImage,
	CardLink,
	CardRef,
	CardSummary,
	CardType,
	ChecklistItem,
	Comment,
	MyTasksResponse,
	Priority,
} from './ProjectTypes';
import type {SearchIndex} from './SearchIndex';
import {
	cardType,
	checklist,
	dueDate,
	images,
	invalid,
	LIMITS,
	links,
	list,
	need,
	notAllowed,
	notFound,
	priority,
	pullRequests,
	Refusal,
	requiredText,
	tags,
	text,
} from './Validate';

interface CardRow {
	id: string;
	project_id: string;
	number: number;
	title: string;
	type: string;
	stage: string;
	area: string;
	priority: string;
	assignee_id: string | null;
	due: string;
	notes: string;
	tags: string;
	servers: string;
	parent_id: string | null;
	blocked_reason: string | null;
	links: string;
	checklist: string;
	images: string;
	pull_requests: string;
	revision: number;
	position: number;
	created_at: string;
	created_by: string;
	updated_at: string;
	updated_by: string;
}

export type NoticeKind = 'created' | 'moved';

export interface Notice {
	id: number;
	kind: NoticeKind;
	project: string;
	slug: string;
	ref: string;
	title: string;
	area: string;
	stage: string;
	actor: string;
	created_at: string;
}

const SUMMARY_NOTES = 300;

function json<T>(value: string, fallback: T): T {
	try {
		return JSON.parse(value) as T;
	} catch {
		return fallback;
	}
}

export class Cards {
	constructor(
		private readonly store: Database,
		private readonly projects: Projects,
		/** Queue a notice for each new or moved card (only when a channel webhook is set up). */
		private readonly notices: boolean,
		private readonly index: SearchIndex | null = null,
	) {}

	/** The pages linked to a card that this person may read (set by ForgeData once Docs exists). */
	linkedPages: ((access: Access, cardId: string) => Card['pages']) | null = null;

	private indexCard(row: CardRow): void {
		this.index?.put('card', row.id, row.project_id, row.title, row.notes);
	}

	private get db() {
		return this.store.db;
	}

	private ref(access: Access, number: number): string {
		return `${access.project.key}-${number}`;
	}

	private row(access: Access, number: number): CardRow {
		const row = this.db
			.prepare('SELECT * FROM project_cards WHERE project_id = ? AND number = ? AND archived = 0')
			.get(access.project.id, number) as CardRow | undefined;
		if (!row) throw notFound(`${this.ref(access, number)} doesn’t exist, or was archived.`);
		return row;
	}

	/** A card number from a route or a tool: 12, "12" or "CRX-12". */
	static number(value: unknown): number {
		const raw = typeof value === 'number' ? String(value) : typeof value === 'string' ? value.trim() : '';
		const match = /^(?:[A-Za-z][A-Za-z0-9]{1,7}-)?(\d{1,9})$/.exec(raw);
		if (!match) throw invalid('A card is named by its number, like 12 or CRX-12.');
		return Number(match[1]);
	}

	private refOf(id: string | null): CardRef | null {
		if (!id) return null;
		const row = this.db
			.prepare(
				'SELECT c.number, c.title, p.key FROM project_cards c JOIN projects p ON p.id = c.project_id WHERE c.id = ?',
			)
			.get(id) as {number: number; title: string; key: string} | undefined;
		return row ? {number: row.number, ref: `${row.key}-${row.number}`, title: row.title} : null;
	}

	private summary(access: Access, row: CardRow, comments: number): CardSummary {
		const cardChecklist = json<Array<ChecklistItem>>(row.checklist, []);
		return {
			id: row.id,
			number: row.number,
			ref: this.ref(access, row.number),
			title: row.title,
			type: row.type as CardType,
			stage: row.stage,
			area: row.area,
			priority: row.priority as Priority,
			assignee: row.assignee_id ? this.projects.person(row.assignee_id) : null,
			due: row.due,
			tags: json(row.tags, []),
			servers: json(row.servers, []),
			blocked: row.blocked_reason !== null,
			parent: this.refOf(row.parent_id),
			notes: row.notes.slice(0, SUMMARY_NOTES),
			links: json<Array<unknown>>(row.links, []).length,
			images: json<Array<unknown>>(row.images, []).length,
			checklist_total: cardChecklist.length,
			checklist_done: cardChecklist.filter((item) => item.done).length,
			comments,
			pull_requests: json<Array<unknown>>(row.pull_requests, []).length,
			revision: row.revision,
			updated_at: row.updated_at,
		};
	}

	private commentCounts(projectId: string): Map<string, number> {
		const rows = this.db
			.prepare(
				`SELECT k.card_id, COUNT(*) AS n FROM card_comments k JOIN project_cards c ON c.id = k.card_id
					WHERE c.project_id = ? AND k.deleted = 0 GROUP BY k.card_id`,
			)
			.all(projectId) as Array<{card_id: string; n: number}>;
		return new Map(rows.map((row) => [row.card_id, row.n]));
	}

	board(access: Access): BoardResponse {
		this.projects.require(access, 'cards.read');
		const rows = this.db
			.prepare('SELECT * FROM project_cards WHERE project_id = ? AND archived = 0 ORDER BY position, rowid')
			.all(access.project.id) as unknown as Array<CardRow>;
		const counts = this.commentCounts(access.project.id);
		return {
			stages: this.projects.stages(access.project.id),
			areas: this.projects.areas(access.project.id),
			servers: this.projects.servers(access.project.id),
			cards: rows.map((row) => this.summary(access, row, counts.get(row.id) ?? 0)),
			people: this.projects.memberIds(access.project.id).map((id) => this.projects.person(id)),
		};
	}

	private comments(cardId: string): Array<Comment> {
		const rows = this.db
			.prepare('SELECT * FROM card_comments WHERE card_id = ? AND deleted = 0 ORDER BY created_at, rowid')
			.all(cardId) as Array<{
			id: string;
			author_id: string;
			body: string;
			created_at: string;
			edited_at: string | null;
		}>;
		return rows.map((row) => ({
			id: row.id,
			author: this.projects.person(row.author_id),
			body: row.body,
			created_at: row.created_at,
			edited_at: row.edited_at,
		}));
	}

	private full(access: Access, row: CardRow): Card {
		const comments = this.comments(row.id);
		const summary = this.summary(access, row, comments.length);
		const children = this.db
			.prepare('SELECT number, title, stage FROM project_cards WHERE parent_id = ? AND archived = 0 ORDER BY number')
			.all(row.id) as Array<{number: number; title: string; stage: string}>;
		return {
			...summary,
			project: {slug: access.project.slug, key: access.project.key},
			notes: row.notes,
			blocked_reason: row.blocked_reason,
			links: json<Array<CardLink>>(row.links, []),
			checklist: json<Array<ChecklistItem>>(row.checklist, []),
			images: json<Array<CardImage>>(row.images, []),
			pull_requests: json<Array<string>>(row.pull_requests, []),
			children: children.map((child) => ({
				number: child.number,
				ref: this.ref(access, child.number),
				title: child.title,
				stage: child.stage,
			})),
			pages: this.linkedPages?.(access, row.id) ?? [],
			comments,
			created_at: row.created_at,
			created_by: this.projects.person(row.created_by),
			updated_by: this.projects.person(row.updated_by),
		};
	}

	card(access: Access, number: number): Card {
		this.projects.require(access, 'cards.read');
		return this.full(access, this.row(access, number));
	}

	// Writing -------------------------------------------------------------------------------------------------------

	private stage(access: Access, value: unknown): string {
		const id = text(value, 40, 'The stage');
		if (!this.projects.stages(access.project.id).some((stage) => stage.id === id))
			throw invalid('Pick one of the board’s stages.');
		return id;
	}

	private area(access: Access, value: unknown): string {
		const area = text(value, LIMITS.area, 'The area');
		if (area !== '' && !this.projects.areas(access.project.id).includes(area))
			throw invalid('Pick one of the board’s areas.');
		return area;
	}

	private assignee(access: Access, value: unknown): string | null {
		if (value === null || value === '') return null;
		need(typeof value === 'string', 'The assignee is a member’s id.');
		if (!this.projects.isMemberOf(access.project.id, value))
			throw invalid('Only members of this project can be assigned.');
		return value;
	}

	private servers(access: Access, value: unknown): Array<string> {
		const known = new Set(this.projects.servers(access.project.id).map((server) => server.code));
		const codes = list(value, LIMITS.servers, 'Game servers', (code) => {
			need(typeof code === 'string' && known.has(code.toUpperCase()), 'Pick game servers this project has.');
			return code.toUpperCase();
		});
		return [...new Set(codes)];
	}

	private parent(access: Access, value: unknown, self: CardRow | null): string | null {
		if (value === null || value === undefined || value === '') return null;
		const parent = this.row(access, Cards.number(value));
		if (self) {
			for (let at: string | null = parent.id, steps = 0; at !== null && steps < 100; steps++) {
				if (at === self.id) throw invalid('A card can’t be its own parent, even through other cards.');
				at =
					(
						this.db.prepare('SELECT parent_id FROM project_cards WHERE id = ?').get(at) as
							| {parent_id: string | null}
							| undefined
					)?.parent_id ?? null;
			}
		}
		return parent.id;
	}

	private blockedReason(value: unknown): string | null {
		if (value === null) return null;
		return text(value, LIMITS.blockedReason, 'Why it is blocked');
	}

	private checkSize(parts: Array<unknown>): void {
		need(
			Buffer.byteLength(JSON.stringify(parts)) <= LIMITS.cardBytes,
			'The images are too big for one card. Remove one, or link it by address.',
		);
	}

	private nextPosition(projectId: string): number {
		return (
			this.db
				.prepare('SELECT COALESCE(MAX(position), 0) + 1 AS next FROM project_cards WHERE project_id = ?')
				.get(projectId) as {next: number}
		).next;
	}

	/** Where a card lands: just above card `before` in `stage`, or at the end. */
	private positionFor(access: Access, stage: string, before: unknown, selfId: string | null): number {
		if (before === undefined || before === null) return this.nextPosition(access.project.id);
		const target = this.row(access, Cards.number(before));
		if (target.stage !== stage) throw invalid('The card to land above is in another stage.');
		if (target.id === selfId) return target.position;
		const previous = this.db
			.prepare(
				`SELECT MAX(position) AS position FROM project_cards
					WHERE project_id = ? AND stage = ? AND archived = 0 AND position < ? AND id <> ?`,
			)
			.get(access.project.id, stage, target.position, selfId ?? '') as {position: number | null};
		return previous.position === null ? target.position - 1 : (previous.position + target.position) / 2;
	}

	private queue(kind: NoticeKind, access: Access, row: CardRow): void {
		if (!this.notices) return;
		const stageName =
			this.projects.stages(access.project.id).find((stage) => stage.id === row.stage)?.name ?? row.stage;
		this.db
			.prepare(
				'INSERT INTO notices (kind, project, slug, ref, title, area, stage, actor, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
			)
			.run(
				kind,
				access.project.name,
				access.project.slug,
				this.ref(access, row.number),
				row.title,
				row.area,
				stageName,
				this.projects.nameOf(access.actor.userId),
				this.store.stamp(),
			);
	}

	create(access: Access, input: Record<string, unknown>): Card {
		this.projects.require(access, 'cards.create');
		const title = requiredText(input.title, LIMITS.title, 'The title');
		const notes = text(input.notes, LIMITS.notes, 'The description');
		const parts = {
			links: links(input.links),
			checklist: checklist(input.checklist),
			images: images(input.images),
			pull_requests: pullRequests(input.pull_requests),
		};
		this.checkSize([parts]);
		return this.store.transaction(() => {
			const stages = this.projects.stages(access.project.id);
			const stage =
				input.stage === undefined || input.stage === null || input.stage === ''
					? stages[0].id
					: this.stage(access, input.stage);
			const project = this.db.prepare('SELECT next_number FROM projects WHERE id = ?').get(access.project.id) as {
				next_number: number;
			};
			const number = project.next_number;
			this.db.prepare('UPDATE projects SET next_number = next_number + 1 WHERE id = ?').run(access.project.id);
			const id = randomUUID();
			const now = this.store.stamp();
			const actor = access.actor.userId;
			this.db
				.prepare(
					`INSERT INTO project_cards (id, project_id, number, title, type, stage, area, priority, assignee_id, due, notes,
						tags, servers, parent_id, blocked_reason, links, checklist, images, pull_requests, revision, position,
						created_at, created_by, updated_at, updated_by)
						VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
				)
				.run(
					id,
					access.project.id,
					number,
					title,
					input.type === undefined ? 'task' : cardType(input.type),
					stage,
					this.area(access, input.area),
					input.priority === undefined ? 'normal' : priority(input.priority),
					input.assignee === undefined ? null : this.assignee(access, input.assignee),
					dueDate(input.due),
					notes,
					JSON.stringify(tags(input.tags)),
					JSON.stringify(this.servers(access, input.servers)),
					this.parent(access, input.parent, null),
					input.blocked_reason === undefined ? null : this.blockedReason(input.blocked_reason),
					JSON.stringify(parts.links),
					JSON.stringify(parts.checklist),
					JSON.stringify(parts.images),
					JSON.stringify(parts.pull_requests),
					this.nextPosition(access.project.id),
					now,
					actor,
					now,
					actor,
				);
			const row = this.row(access, number);
			this.indexCard(row);
			this.queue('created', access, row);
			this.projects.log(access.project.id, actor, 'card.create', `${this.ref(access, number)} ${title}`);
			return this.full(access, row);
		});
	}

	/** Edit any card, or with cards.edit_own the ones you made or are assigned. */
	private requireEdit(access: Access, row: CardRow): void {
		if (access.permissions.includes('cards.edit')) return;
		const mine = row.created_by === access.actor.userId || row.assignee_id === access.actor.userId;
		if (mine && access.permissions.includes('cards.edit_own')) return;
		throw notAllowed(mine ? undefined : 'Your roles here let you edit only the cards you made or are assigned.');
	}

	update(access: Access, number: number, input: Record<string, unknown>): Card {
		this.projects.require(access, 'cards.read');
		if (!Number.isInteger(input.revision)) throw invalid('Send the card’s current revision.');
		return this.store.transaction(() => {
			const old = this.row(access, number);
			this.requireEdit(access, old);
			if (old.revision !== input.revision) {
				throw new Refusal(409, 'conflict', 'Someone changed this card. Open it again to edit the latest version.');
			}
			const next: CardRow = {...old};
			const changed: Array<string> = [];
			const set = <K extends keyof CardRow>(field: K, value: CardRow[K]) => {
				if (value !== old[field]) changed.push(field);
				next[field] = value;
			};
			if (input.title !== undefined) set('title', requiredText(input.title, LIMITS.title, 'The title'));
			if (input.type !== undefined) set('type', cardType(input.type));
			if (input.stage !== undefined) set('stage', this.stage(access, input.stage));
			if (input.area !== undefined) set('area', this.area(access, input.area));
			if (input.priority !== undefined) set('priority', priority(input.priority));
			if (input.assignee !== undefined) set('assignee_id', this.assignee(access, input.assignee));
			if (input.due !== undefined) set('due', dueDate(input.due));
			if (input.notes !== undefined) set('notes', text(input.notes, LIMITS.notes, 'The description'));
			if (input.tags !== undefined) set('tags', JSON.stringify(tags(input.tags)));
			if (input.servers !== undefined) set('servers', JSON.stringify(this.servers(access, input.servers)));
			if (input.parent !== undefined) set('parent_id', this.parent(access, input.parent, old));
			if (input.blocked_reason !== undefined) set('blocked_reason', this.blockedReason(input.blocked_reason));
			if (input.links !== undefined) set('links', JSON.stringify(links(input.links)));
			if (input.checklist !== undefined) set('checklist', JSON.stringify(checklist(input.checklist)));
			if (input.images !== undefined) set('images', JSON.stringify(images(input.images)));
			if (input.pull_requests !== undefined) set('pull_requests', JSON.stringify(pullRequests(input.pull_requests)));
			this.checkSize([next.links, next.checklist, next.images, next.pull_requests]);
			const moved = next.stage !== old.stage;
			if (moved) this.projects.require(access, 'cards.move');
			if (changed.length === 0) return this.full(access, old);
			this.db
				.prepare(
					`UPDATE project_cards SET title = ?, type = ?, stage = ?, area = ?, priority = ?, assignee_id = ?, due = ?,
						notes = ?, tags = ?, servers = ?, parent_id = ?, blocked_reason = ?, links = ?, checklist = ?, images = ?,
						pull_requests = ?, revision = revision + 1, position = ?, updated_at = ?, updated_by = ? WHERE id = ?`,
				)
				.run(
					next.title,
					next.type,
					next.stage,
					next.area,
					next.priority,
					next.assignee_id,
					next.due,
					next.notes,
					next.tags,
					next.servers,
					next.parent_id,
					next.blocked_reason,
					next.links,
					next.checklist,
					next.images,
					next.pull_requests,
					moved ? this.nextPosition(access.project.id) : old.position,
					this.store.stamp(),
					access.actor.userId,
					old.id,
				);
			const row = this.row(access, number);
			this.indexCard(row);
			if (moved) this.queue('moved', access, row);
			this.projects.log(
				access.project.id,
				access.actor.userId,
				'card.update',
				`${this.ref(access, number)} ${row.title}`,
				{fields: changed},
			);
			return this.full(access, row);
		});
	}

	/** Moves a card to another stage or place, whatever its revision (like dragging it on the board). */
	move(access: Access, number: number, input: Record<string, unknown>): Card {
		this.projects.require(access, 'cards.read', 'cards.move');
		return this.store.transaction(() => {
			const old = this.row(access, number);
			const stage = this.stage(access, input.stage);
			const position = this.positionFor(access, stage, input.before, old.id);
			if (stage === old.stage && position === old.position) return this.full(access, old);
			this.db
				.prepare(
					'UPDATE project_cards SET stage = ?, position = ?, revision = revision + 1, updated_at = ?, updated_by = ? WHERE id = ?',
				)
				.run(stage, position, this.store.stamp(), access.actor.userId, old.id);
			const row = this.row(access, number);
			if (stage !== old.stage) {
				this.queue('moved', access, row);
				this.projects.log(
					access.project.id,
					access.actor.userId,
					'card.move',
					`${this.ref(access, number)} ${row.title}`,
					{from: old.stage, to: stage},
				);
			}
			return this.full(access, row);
		});
	}

	archive(access: Access, number: number): void {
		this.projects.require(access, 'cards.read', 'cards.archive');
		this.store.transaction(() => {
			const row = this.row(access, number);
			this.db
				.prepare(
					'UPDATE project_cards SET archived = 1, revision = revision + 1, updated_at = ?, updated_by = ? WHERE id = ?',
				)
				.run(this.store.stamp(), access.actor.userId, row.id);
			this.db.prepare('UPDATE project_cards SET parent_id = NULL WHERE parent_id = ?').run(row.id);
			this.index?.drop(row.id);
			this.projects.log(
				access.project.id,
				access.actor.userId,
				'card.archive',
				`${this.ref(access, number)} ${row.title}`,
			);
		});
	}

	comment(access: Access, number: number, body: unknown): Comment {
		this.projects.require(access, 'cards.read', 'cards.comment');
		const text_ = requiredText(body, LIMITS.comment, 'The comment');
		return this.store.transaction(() => {
			const row = this.row(access, number);
			const id = randomUUID();
			const now = this.store.stamp();
			this.db
				.prepare('INSERT INTO card_comments (id, card_id, author_id, body, created_at) VALUES (?, ?, ?, ?, ?)')
				.run(id, row.id, access.actor.userId, text_, now);
			this.projects.log(
				access.project.id,
				access.actor.userId,
				'card.comment',
				`${this.ref(access, number)} ${row.title}`,
			);
			return {id, author: this.projects.person(access.actor.userId), body: text_, created_at: now, edited_at: null};
		});
	}

	deleteComment(access: Access, commentId: string): void {
		this.projects.require(access, 'cards.read');
		this.store.transaction(() => {
			const row = this.db
				.prepare(
					`SELECT k.author_id, c.number, c.title FROM card_comments k JOIN project_cards c ON c.id = k.card_id
						WHERE k.id = ? AND c.project_id = ? AND k.deleted = 0`,
				)
				.get(commentId, access.project.id) as {author_id: string; number: number; title: string} | undefined;
			if (!row) throw notFound('That comment doesn’t exist.');
			if (row.author_id !== access.actor.userId) this.projects.require(access, 'members.manage');
			this.db.prepare('UPDATE card_comments SET deleted = 1 WHERE id = ?').run(commentId);
			this.projects.log(
				access.project.id,
				access.actor.userId,
				'card.comment_delete',
				`${this.ref(access, row.number)} ${row.title}`,
			);
		});
	}

	/** Open cards assigned to the person, in projects where they may read cards. */
	myTasks(actor: Actor): MyTasksResponse {
		const cards: MyTasksResponse['cards'] = [];
		for (const summary of this.projects.list(actor)) {
			if (!summary.my_permissions.includes('cards.read')) continue;
			const access = this.projects.access(summary.slug, actor);
			const stages = this.projects.stages(access.project.id);
			const closing = new Set(
				this.projects
					.stages(access.project.id)
					.filter((stage) => stage.closes)
					.map((stage) => stage.id),
			);
			const rows = this.db
				.prepare(
					'SELECT * FROM project_cards WHERE project_id = ? AND assignee_id = ? AND archived = 0 ORDER BY position',
				)
				.all(access.project.id, actor.userId) as unknown as Array<CardRow>;
			const counts = this.commentCounts(access.project.id);
			for (const row of rows) {
				if (closing.has(row.stage)) continue;
				cards.push({
					...this.summary(access, row, counts.get(row.id) ?? 0),
					project: {slug: summary.slug, name: summary.name, key: summary.key, color: summary.color},
					stage_name: stages.find((stage) => stage.id === row.stage)?.name ?? row.stage,
				});
			}
		}
		return {cards};
	}

	// Notices --------------------------------------------------------------------------------------------------------

	nextNotice(): Notice | null {
		return (this.db.prepare('SELECT * FROM notices ORDER BY id LIMIT 1').get() as Notice | undefined) ?? null;
	}

	dropNotice(id: number): void {
		this.db.prepare('DELETE FROM notices WHERE id = ?').run(id);
	}
}
