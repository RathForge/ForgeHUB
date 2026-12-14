// SPDX-License-Identifier: AGPL-3.0-or-later

// forge-bridge's SQLite file (FORGE_BOARD_DB, in the forge-bridge-data volume): projects, their roles, members and
// cards, their docs pages, the notices waiting for the channel, MCP keys and the Discord commands already answered.
// 0001 is the first staff board; 0002 turns it into the project "Chronix" (when it had cards) and keeps its tables as
// legacy_*; 0003 adds pages and the search index.

import {randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {DEFAULT_ROLES, DEFAULT_STAGES} from './Permissions';

const OLD_STAGES: Record<string, string> = {
	ideas: 'backlog',
	planned: 'todo',
	in_progress: 'in_progress',
	review: 'review',
	done: 'done',
};

const MIGRATIONS: Array<{name: string; sql: string; after?: (db: DatabaseSync, now: string) => void}> = [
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
		after: (db) => {
			const insert = db.prepare('INSERT INTO areas (name, position) VALUES (?, ?)');
			['Eventos', 'Desenvolvimento', 'Arte e Interface', 'Comunidade'].forEach((name, index) =>
				insert.run(name, index),
			);
		},
	},
	{
		name: '0002_projects',
		sql: `
			CREATE TABLE people (
				id TEXT PRIMARY KEY,
				username TEXT,
				global_name TEXT,
				avatar TEXT,
				discord_id TEXT,
				discord_name TEXT,
				seen_at TEXT NOT NULL
			);
			CREATE INDEX people_discord ON people (discord_id);
			CREATE TABLE projects (
				id TEXT PRIMARY KEY,
				slug TEXT NOT NULL UNIQUE,
				name TEXT NOT NULL,
				key TEXT NOT NULL UNIQUE,
				color TEXT NOT NULL,
				guild_id TEXT,
				next_number INTEGER NOT NULL DEFAULT 1,
				archived INTEGER NOT NULL DEFAULT 0,
				created_at TEXT NOT NULL,
				created_by TEXT NOT NULL
			);
			CREATE TABLE project_servers (
				project_id TEXT NOT NULL REFERENCES projects(id),
				code TEXT NOT NULL,
				name TEXT NOT NULL,
				position INTEGER NOT NULL,
				PRIMARY KEY (project_id, code)
			);
			CREATE TABLE project_stages (
				project_id TEXT NOT NULL REFERENCES projects(id),
				id TEXT NOT NULL,
				name TEXT NOT NULL,
				closes INTEGER NOT NULL DEFAULT 0,
				position INTEGER NOT NULL,
				PRIMARY KEY (project_id, id)
			);
			CREATE TABLE project_areas (
				project_id TEXT NOT NULL REFERENCES projects(id),
				name TEXT NOT NULL,
				position INTEGER NOT NULL,
				PRIMARY KEY (project_id, name)
			);
			CREATE TABLE roles (
				id TEXT PRIMARY KEY,
				project_id TEXT NOT NULL REFERENCES projects(id),
				name TEXT NOT NULL,
				color TEXT NOT NULL,
				permissions TEXT NOT NULL,
				position INTEGER NOT NULL
			);
			CREATE INDEX roles_project ON roles (project_id, position);
			CREATE TABLE members (
				project_id TEXT NOT NULL REFERENCES projects(id),
				user_id TEXT NOT NULL,
				joined_at TEXT NOT NULL,
				PRIMARY KEY (project_id, user_id)
			);
			CREATE INDEX members_user ON members (user_id);
			CREATE TABLE member_roles (
				project_id TEXT NOT NULL,
				user_id TEXT NOT NULL,
				role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
				PRIMARY KEY (project_id, user_id, role_id),
				FOREIGN KEY (project_id, user_id) REFERENCES members(project_id, user_id) ON DELETE CASCADE
			);
			CREATE TABLE invites (
				code TEXT PRIMARY KEY,
				project_id TEXT NOT NULL REFERENCES projects(id),
				roles TEXT NOT NULL,
				created_by TEXT NOT NULL,
				created_at TEXT NOT NULL,
				expires_at TEXT,
				uses INTEGER NOT NULL DEFAULT 0,
				max_uses INTEGER,
				revoked INTEGER NOT NULL DEFAULT 0
			);
			CREATE INDEX invites_project ON invites (project_id);
			CREATE TABLE project_cards (
				id TEXT PRIMARY KEY,
				project_id TEXT NOT NULL REFERENCES projects(id),
				number INTEGER NOT NULL,
				title TEXT NOT NULL,
				type TEXT NOT NULL,
				stage TEXT NOT NULL,
				area TEXT NOT NULL DEFAULT '',
				priority TEXT NOT NULL,
				assignee_id TEXT,
				due TEXT NOT NULL DEFAULT '',
				notes TEXT NOT NULL DEFAULT '',
				tags TEXT NOT NULL DEFAULT '[]',
				servers TEXT NOT NULL DEFAULT '[]',
				parent_id TEXT REFERENCES project_cards(id),
				blocked_reason TEXT,
				links TEXT NOT NULL DEFAULT '[]',
				checklist TEXT NOT NULL DEFAULT '[]',
				images TEXT NOT NULL DEFAULT '[]',
				pull_requests TEXT NOT NULL DEFAULT '[]',
				revision INTEGER NOT NULL DEFAULT 0,
				position REAL NOT NULL,
				archived INTEGER NOT NULL DEFAULT 0,
				created_at TEXT NOT NULL,
				created_by TEXT NOT NULL,
				updated_at TEXT NOT NULL,
				updated_by TEXT NOT NULL,
				UNIQUE (project_id, number)
			);
			CREATE INDEX project_cards_board ON project_cards (project_id, archived, position);
			CREATE INDEX project_cards_assignee ON project_cards (assignee_id, archived);
			CREATE TABLE card_comments (
				id TEXT PRIMARY KEY,
				card_id TEXT NOT NULL REFERENCES project_cards(id),
				author_id TEXT NOT NULL,
				body TEXT NOT NULL,
				created_at TEXT NOT NULL,
				edited_at TEXT,
				deleted INTEGER NOT NULL DEFAULT 0
			);
			CREATE INDEX card_comments_card ON card_comments (card_id, created_at);
			CREATE TABLE activity (
				id INTEGER PRIMARY KEY,
				project_id TEXT NOT NULL,
				actor_id TEXT NOT NULL,
				action TEXT NOT NULL,
				target TEXT NOT NULL,
				detail TEXT NOT NULL DEFAULT '{}',
				at TEXT NOT NULL
			);
			CREATE INDEX activity_project ON activity (project_id, id);
			DROP TABLE mcp_keys;
			CREATE TABLE mcp_keys (user_id TEXT PRIMARY KEY, key_hash TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL);
			DROP TABLE notices;
			CREATE TABLE notices (
				id INTEGER PRIMARY KEY,
				kind TEXT NOT NULL,
				project TEXT NOT NULL,
				slug TEXT NOT NULL,
				ref TEXT NOT NULL,
				title TEXT NOT NULL,
				area TEXT NOT NULL,
				stage TEXT NOT NULL,
				actor TEXT NOT NULL,
				created_at TEXT NOT NULL
			);
		`,
		after: moveBoardIntoProject,
	},
	{
		name: '0003_docs',
		sql: `
			CREATE TABLE pages (
				id TEXT PRIMARY KEY,
				project_id TEXT NOT NULL REFERENCES projects(id),
				parent_id TEXT REFERENCES pages(id),
				position INTEGER NOT NULL,
				title TEXT NOT NULL,
				icon TEXT,
				content TEXT NOT NULL DEFAULT '[]',
				content_text TEXT NOT NULL DEFAULT '',
				restricted INTEGER NOT NULL DEFAULT 0,
				revision INTEGER NOT NULL DEFAULT 0,
				created_at TEXT NOT NULL,
				created_by TEXT NOT NULL,
				updated_at TEXT NOT NULL,
				updated_by TEXT NOT NULL,
				archived_at TEXT,
				archived_by TEXT
			);
			CREATE INDEX pages_project ON pages (project_id, parent_id, position);
			CREATE TABLE page_links (
				source_id TEXT NOT NULL REFERENCES pages(id),
				target_id TEXT NOT NULL,
				PRIMARY KEY (source_id, target_id)
			);
			CREATE INDEX page_links_target ON page_links (target_id);
			CREATE TABLE page_cards (
				page_id TEXT NOT NULL REFERENCES pages(id),
				card_id TEXT NOT NULL REFERENCES project_cards(id),
				added_by TEXT NOT NULL,
				added_at TEXT NOT NULL,
				PRIMARY KEY (page_id, card_id)
			);
			CREATE INDEX page_cards_card ON page_cards (card_id);
			CREATE TABLE page_access (
				page_id TEXT NOT NULL REFERENCES pages(id),
				kind TEXT NOT NULL,
				subject_id TEXT NOT NULL,
				level TEXT NOT NULL,
				PRIMARY KEY (page_id, kind, subject_id)
			);
			CREATE TABLE page_files (
				id TEXT PRIMARY KEY,
				project_id TEXT NOT NULL REFERENCES projects(id),
				page_id TEXT NOT NULL REFERENCES pages(id),
				content_type TEXT NOT NULL,
				data BLOB NOT NULL,
				size INTEGER NOT NULL,
				created_by TEXT NOT NULL,
				created_at TEXT NOT NULL
			);
			CREATE INDEX page_files_page ON page_files (page_id);
			CREATE VIRTUAL TABLE search_index USING fts5(
				kind UNINDEXED,
				ref UNINDEXED,
				project_id UNINDEXED,
				title,
				body,
				tokenize = 'unicode61 remove_diacritics 2'
			);
			INSERT INTO search_index (kind, ref, project_id, title, body)
				SELECT 'card', id, project_id, title, notes FROM project_cards WHERE archived = 0;
		`,
	},
];

/** The first board, if it ever had a card, becomes the project Chronix; its tables stay as legacy_* for a while. */
function moveBoardIntoProject(db: DatabaseSync, now: string): void {
	const cards = db.prepare('SELECT * FROM cards ORDER BY created_at, rowid').all() as Array<
		Record<string, string | number>
	>;
	if (cards.length > 0) {
		const projectId = randomUUID();
		db.prepare(
			`INSERT INTO projects (id, slug, name, key, color, next_number, created_at, created_by)
				VALUES (?, 'chronix', 'Chronix', 'CRX', '#fc5d19', ?, ?, 'system')`,
		).run(projectId, cards.length + 1, now);
		seedProject(db, projectId);
		const areas = db.prepare('SELECT name FROM areas ORDER BY position, rowid').all() as Array<{name: string}>;
		const area = db.prepare('INSERT INTO project_areas (project_id, name, position) VALUES (?, ?, ?)');
		areas.forEach((row, index) => area.run(projectId, row.name, index));
		const insert = db.prepare(
			`INSERT INTO project_cards (id, project_id, number, title, type, stage, area, priority, due, notes, tags,
				links, checklist, images, revision, position, archived, created_at, created_by, updated_at, updated_by)
				VALUES (?, ?, ?, ?, 'task', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)`,
		);
		cards.forEach((card, index) => {
			let details: Record<string, unknown> = {};
			try {
				details = JSON.parse(String(card.details)) as Record<string, unknown>;
			} catch {}
			const owner = String(card.owner ?? '').trim();
			const notes = owner ? `${String(card.notes)}\n\nResponsável: ${owner}`.trim() : String(card.notes);
			insert.run(
				String(card.id),
				projectId,
				index + 1,
				String(card.title),
				OLD_STAGES[String(card.stage)] ?? 'backlog',
				String(card.area),
				typeof details.priority === 'string' ? details.priority : 'normal',
				String(card.due),
				notes,
				JSON.stringify(details.tags ?? []),
				JSON.stringify(details.links ?? []),
				JSON.stringify(details.checklist ?? []),
				JSON.stringify(details.images ?? []),
				Number(card.position),
				Number(card.archived),
				String(card.created_at),
				`legacy:${String(card.created_by)}`,
				String(card.updated_at),
				`legacy:${String(card.updated_by)}`,
			);
		});
		db.exec('ALTER TABLE cards RENAME TO legacy_cards; ALTER TABLE areas RENAME TO legacy_areas;');
	} else {
		db.exec('DROP TABLE cards; DROP TABLE areas;');
	}
}

/** A new project's stages and roles. */
export function seedProject(db: DatabaseSync, projectId: string): {leadRoleId: string} {
	const stage = db.prepare(
		'INSERT INTO project_stages (project_id, id, name, closes, position) VALUES (?, ?, ?, ?, ?)',
	);
	DEFAULT_STAGES.forEach((entry, index) => stage.run(projectId, entry.id, entry.name, entry.closes ? 1 : 0, index));
	const role = db.prepare(
		'INSERT INTO roles (id, project_id, name, color, permissions, position) VALUES (?, ?, ?, ?, ?, ?)',
	);
	let leadRoleId = '';
	DEFAULT_ROLES.forEach((entry, index) => {
		const id = randomUUID();
		if (index === 0) leadRoleId = id;
		role.run(id, projectId, entry.name, entry.color, JSON.stringify(entry.permissions), index);
	});
	return {leadRoleId};
}

export class Database {
	readonly db: DatabaseSync;

	constructor(
		file: string,
		readonly now: () => Date = () => new Date(),
	) {
		if (file !== ':memory:') mkdirSync(path.dirname(file), {recursive: true});
		this.db = new DatabaseSync(file);
		this.db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;');
		this.migrate();
	}

	close(): void {
		this.db.close();
	}

	stamp(): string {
		return this.now().toISOString();
	}

	private migrate(): void {
		this.db.exec('CREATE TABLE IF NOT EXISTS migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
		for (const migration of MIGRATIONS) {
			const done = this.db.prepare('SELECT 1 FROM migrations WHERE name = ?').get(migration.name);
			if (done) continue;
			this.transaction(() => {
				this.db.exec(migration.sql);
				migration.after?.(this.db, this.stamp());
				this.db.prepare('INSERT INTO migrations (name, applied_at) VALUES (?, ?)').run(migration.name, this.stamp());
			});
		}
	}

	/** Runs `work` in one transaction; a nested call joins the outer one. */
	transaction<T>(work: () => T): T {
		if (this.depth > 0) return work();
		this.db.exec('BEGIN IMMEDIATE');
		this.depth++;
		try {
			const result = work();
			this.db.exec('COMMIT');
			return result;
		} catch (error) {
			this.db.exec('ROLLBACK');
			throw error;
		} finally {
			this.depth--;
		}
	}

	private depth = 0;
}
