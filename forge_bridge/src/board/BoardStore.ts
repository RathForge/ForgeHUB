// SPDX-License-Identifier: AGPL-3.0-or-later

// The board's own SQLite file (FORGE_BOARD_DB, in the forge-bridge-data volume). The staff panel stays the source of
// truth for who is staff; this file holds only the board, the notices waiting for the channel, the MCP keys and the
// Discord commands already answered.

import {randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {
	BoardError,
	type BoardView,
	type Card,
	type CardDetails,
	DEFAULT_AREAS,
	dueDate,
	invalid,
	LIMITS,
	normalizeDetails,
	STAGES,
	type StageId,
	stage as readStage,
	summarize,
	text,
} from './BoardModel';

const MIGRATIONS: Array<{name: string; sql: string}> = [
	{
		name: '0001_board',
		sql: `
			CREATE TABLE areas (name TEXT PRIMARY KEY, position INTEGER NOT NULL);
			CREATE TABLE cards (
				id TEXT PRIMARY KEY,
				title TEXT NOT NULL,
				area TEXT NOT NULL REFERENCES areas(name),
				stage TEXT NOT NULL,
				owner TEXT NOT NULL DEFAULT '',
				due TEXT NOT NULL DEFAULT '',
				notes TEXT NOT NULL DEFAULT '',
				details TEXT NOT NULL DEFAULT '{}',
				revision INTEGER NOT NULL DEFAULT 0,
				position REAL NOT NULL,
				archived INTEGER NOT NULL DEFAULT 0,
				created_at TEXT NOT NULL,
				created_by TEXT NOT NULL,
				updated_at TEXT NOT NULL,
				updated_by TEXT NOT NULL
			);
			CREATE INDEX cards_board ON cards (archived, position);
			CREATE TABLE notices (
				id INTEGER PRIMARY KEY,
				kind TEXT NOT NULL,
				card_id TEXT NOT NULL,
				title TEXT NOT NULL,
				area TEXT NOT NULL,
				stage TEXT NOT NULL,
				actor TEXT NOT NULL,
				created_at TEXT NOT NULL
			);
			CREATE TABLE mcp_keys (
				discord_id TEXT PRIMARY KEY,
				key_hash TEXT NOT NULL UNIQUE,
				created_at TEXT NOT NULL
			);
			CREATE TABLE discord_commands (id TEXT PRIMARY KEY, reply TEXT NOT NULL, created_at TEXT NOT NULL);
		`,
	},
];

export type NoticeKind = 'created' | 'moved';

export interface Notice {
	id: number;
	kind: NoticeKind;
	card_id: string;
	title: string;
	area: string;
	stage: StageId;
	actor: string;
	created_at: string;
}

export interface CardInput {
	title?: unknown;
	area?: unknown;
	stage?: unknown;
	owner?: unknown;
	due?: unknown;
	notes?: unknown;
	details?: unknown;
}

interface CardRow {
	id: string;
	title: string;
	area: string;
	stage: string;
	owner: string;
	due: string;
	notes: string;
	details: string;
	revision: number;
	created_at: string;
	created_by: string;
	updated_at: string;
	updated_by: string;
}

export interface BoardStoreOptions {
	/** Queue a notice for each new or moved card (only when a channel webhook is set up). */
	notices: boolean;
	now?: () => Date;
}

export class BoardStore {
	private readonly db: DatabaseSync;
	private readonly notices: boolean;
	private readonly now: () => Date;

	constructor(file: string, options: BoardStoreOptions) {
		if (file !== ':memory:') mkdirSync(path.dirname(file), {recursive: true});
		this.db = new DatabaseSync(file);
		this.notices = options.notices;
		this.now = options.now ?? (() => new Date());
		this.db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
		this.migrate();
	}

	close(): void {
		this.db.close();
	}

	private migrate(): void {
		this.db.exec('CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
		for (const migration of MIGRATIONS) {
			const done = this.db.prepare('SELECT 1 FROM migrations WHERE name = ?').get(migration.name);
			if (done) continue;
			this.transaction(() => {
				this.db.exec(migration.sql);
				if (migration.name === '0001_board') {
					const insert = this.db.prepare('INSERT INTO areas (name, position) VALUES (?, ?)');
					DEFAULT_AREAS.forEach((name, index) => insert.run(name, index));
				}
				this.db.prepare('INSERT INTO migrations (name, applied_at) VALUES (?, ?)').run(migration.name, this.stamp());
			});
		}
	}

	private stamp(): string {
		return this.now().toISOString();
	}

	transaction<T>(work: () => T): T {
		this.db.exec('BEGIN IMMEDIATE');
		try {
			const result = work();
			this.db.exec('COMMIT');
			return result;
		} catch (error) {
			this.db.exec('ROLLBACK');
			throw error;
		}
	}

	areas(): Array<string> {
		return (this.db.prepare('SELECT name FROM areas ORDER BY position, rowid').all() as Array<{name: string}>).map(
			(row) => row.name,
		);
	}

	view(): BoardView {
		const rows = this.db
			.prepare('SELECT * FROM cards WHERE archived = 0 ORDER BY position, rowid')
			.all() as unknown as Array<CardRow>;
		return {stages: [...STAGES], areas: this.areas(), cards: rows.map((row) => summarize(this.fromRow(row)))};
	}

	card(id: string): Card {
		const row = this.db.prepare('SELECT * FROM cards WHERE id = ? AND archived = 0').get(id) as CardRow | undefined;
		if (!row) throw new BoardError(404, 'not_found', 'This card does not exist, or was archived.');
		return this.fromRow(row);
	}

	private fromRow(row: CardRow): Card {
		let details: CardDetails;
		try {
			details = normalizeDetails(JSON.parse(row.details));
		} catch {
			details = {priority: 'normal', tags: [], links: [], checklist: [], images: []};
		}
		return {
			id: row.id,
			title: row.title,
			area: row.area,
			stage: STAGES.includes(row.stage as StageId) ? (row.stage as StageId) : 'ideas',
			owner: row.owner,
			due: row.due,
			notes: row.notes,
			details,
			revision: row.revision,
			created_at: row.created_at,
			created_by: row.created_by,
			updated_at: row.updated_at,
			updated_by: row.updated_by,
		};
	}

	addArea(name: unknown): {name: string} {
		const area = text(name, LIMITS.area, 'The area name');
		if (area === '') throw invalid('Give the area a name.');
		return this.transaction(() => {
			if (this.areas().includes(area)) throw invalid('That area already exists.');
			const next = this.db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS next FROM areas').get() as {next: number};
			this.db.prepare('INSERT INTO areas (name, position) VALUES (?, ?)').run(area, next.next);
			return {name: area};
		});
	}

	private area(value: unknown): string {
		const area = text(value, LIMITS.area, 'The area');
		if (!this.areas().includes(area)) throw invalid('Pick one of the board’s areas.');
		return area;
	}

	private nextPosition(): number {
		return (this.db.prepare('SELECT COALESCE(MAX(position), 0) + 1 AS next FROM cards').get() as {next: number}).next;
	}

	private queue(kind: NoticeKind, card: Card, actor: string): void {
		if (!this.notices) return;
		this.db
			.prepare(
				'INSERT INTO notices (kind, card_id, title, area, stage, actor, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
			)
			.run(kind, card.id, card.title, card.area, card.stage, actor, this.stamp());
	}

	createCard(input: CardInput, actor: string): Card {
		const title = text(input.title, LIMITS.title, 'The title');
		if (title === '') throw invalid('Give the card a title.');
		const owner = text(input.owner, LIMITS.owner, 'The owner');
		const notes = text(input.notes, LIMITS.notes, 'The description');
		const due = dueDate(input.due);
		const details = normalizeDetails(input.details ?? {});
		const cardStage = input.stage === undefined || input.stage === null || input.stage === '' ? 'ideas' : readStage(input.stage);
		return this.transaction(() => {
			const area = this.area(input.area);
			const id = randomUUID();
			const now = this.stamp();
			this.db
				.prepare(
					`INSERT INTO cards (id, title, area, stage, owner, due, notes, details, revision, position, created_at,
						created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
				)
				.run(id, title, area, cardStage, owner, due, notes, JSON.stringify(details), this.nextPosition(), now, actor, now, actor);
			const card = this.card(id);
			this.queue('created', card, actor);
			return card;
		});
	}

	/** Changes the fields given; `revision` must be the card's current one, so two people never overwrite each other. */
	updateCard(id: string, input: CardInput & {revision?: unknown}, actor: string): Card {
		if (!Number.isInteger(input.revision)) throw invalid('Send the card’s current revision.');
		return this.transaction(() => {
			const old = this.card(id);
			if (old.revision !== input.revision) {
				throw new BoardError(409, 'conflict', 'Someone changed this card. Open it again to edit the latest version.');
			}
			const title = input.title === undefined ? old.title : text(input.title, LIMITS.title, 'The title');
			if (title === '') throw invalid('Give the card a title.');
			const area = input.area === undefined ? old.area : this.area(input.area);
			const cardStage = input.stage === undefined ? old.stage : readStage(input.stage);
			const owner = input.owner === undefined ? old.owner : text(input.owner, LIMITS.owner, 'The owner');
			const due = input.due === undefined ? old.due : dueDate(input.due);
			const notes = input.notes === undefined ? old.notes : text(input.notes, LIMITS.notes, 'The description');
			const details = input.details === undefined ? old.details : normalizeDetails(input.details);
			const position = cardStage === old.stage ? undefined : this.nextPosition();
			this.db
				.prepare(
					`UPDATE cards SET title = ?, area = ?, stage = ?, owner = ?, due = ?, notes = ?, details = ?,
						revision = revision + 1, position = COALESCE(?, position), updated_at = ?, updated_by = ? WHERE id = ?`,
				)
				.run(title, area, cardStage, owner, due, notes, JSON.stringify(details), position ?? null, this.stamp(), actor, id);
			const card = this.card(id);
			if (card.stage !== old.stage) this.queue('moved', card, actor);
			return card;
		});
	}

	/** Moves a card to the end of another stage, whatever its revision (like dragging it on the board). */
	moveCard(id: string, to: unknown, actor: string): Card {
		const target = readStage(to);
		return this.transaction(() => {
			const old = this.card(id);
			if (old.stage === target) return old;
			this.db
				.prepare(
					'UPDATE cards SET stage = ?, revision = revision + 1, position = ?, updated_at = ?, updated_by = ? WHERE id = ?',
				)
				.run(target, this.nextPosition(), this.stamp(), actor, id);
			const card = this.card(id);
			this.queue('moved', card, actor);
			return card;
		});
	}

	archiveCard(id: string, actor: string): void {
		this.transaction(() => {
			this.card(id);
			this.db
				.prepare('UPDATE cards SET archived = 1, revision = revision + 1, updated_at = ?, updated_by = ? WHERE id = ?')
				.run(this.stamp(), actor, id);
		});
	}

	nextNotice(): Notice | null {
		return (this.db.prepare('SELECT * FROM notices ORDER BY id LIMIT 1').get() as Notice | undefined) ?? null;
	}

	dropNotice(id: number): void {
		this.db.prepare('DELETE FROM notices WHERE id = ?').run(id);
	}

	setMcpKey(discordId: string, keyHash: string): string {
		const now = this.stamp();
		this.db
			.prepare(
				`INSERT INTO mcp_keys (discord_id, key_hash, created_at) VALUES (?, ?, ?)
					ON CONFLICT (discord_id) DO UPDATE SET key_hash = excluded.key_hash, created_at = excluded.created_at`,
			)
			.run(discordId, keyHash, now);
		return now;
	}

	mcpKeyCreatedAt(discordId: string): string | null {
		const row = this.db.prepare('SELECT created_at FROM mcp_keys WHERE discord_id = ?').get(discordId) as
			| {created_at: string}
			| undefined;
		return row?.created_at ?? null;
	}

	deleteMcpKey(discordId: string): void {
		this.db.prepare('DELETE FROM mcp_keys WHERE discord_id = ?').run(discordId);
	}

	mcpKeyOwner(keyHash: string): string | null {
		const row = this.db.prepare('SELECT discord_id FROM mcp_keys WHERE key_hash = ?').get(keyHash) as
			| {discord_id: string}
			| undefined;
		return row?.discord_id ?? null;
	}

	/** The reply already given to a Discord interaction, so a retried one doesn't make a second card. */
	discordReply(id: string): string | null {
		const row = this.db.prepare('SELECT reply FROM discord_commands WHERE id = ?').get(id) as {reply: string} | undefined;
		return row?.reply ?? null;
	}

	saveDiscordReply(id: string, reply: string): void {
		this.db
			.prepare('INSERT OR IGNORE INTO discord_commands (id, reply, created_at) VALUES (?, ?, ?)')
			.run(id, reply, this.stamp());
	}

	/** Adds an area if it is missing, for the import. */
	ensureArea(name: string): void {
		const area = text(name, LIMITS.area, 'The area name');
		if (area === '' || this.areas().includes(area)) return;
		const next = this.db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS next FROM areas').get() as {next: number};
		this.db.prepare('INSERT INTO areas (name, position) VALUES (?, ?)').run(area, next.next);
	}

	/** Copies a card as it is, keeping its id, for the import. Returns false when that id is already on the board. */
	importCard(card: Omit<Card, 'revision'>): boolean {
		const result = this.db
			.prepare(
				`INSERT OR IGNORE INTO cards (id, title, area, stage, owner, due, notes, details, revision, position,
					created_at, created_by, updated_at, updated_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
			)
			.run(
				card.id,
				card.title,
				card.area,
				card.stage,
				card.owner,
				card.due,
				card.notes,
				JSON.stringify(card.details),
				this.nextPosition(),
				card.created_at,
				card.created_by,
				card.updated_at,
				card.updated_by,
			);
		return Number(result.changes) > 0;
	}
}
