// SPDX-License-Identifier: AGPL-3.0-or-later

// Everything forge-bridge keeps in its SQLite file, in one place: projects, cards and docs, MCP keys and the Discord
// commands already answered.

import {Cards} from './Cards';
import {Database} from './Database';
import {Docs} from './Docs';
import {Projects} from './Projects';
import {SearchIndex} from './SearchIndex';

export interface ForgeDataOptions {
	/** Queue a notice for each new or moved card (only when a channel webhook is set up). */
	notices: boolean;
	now?: () => Date;
}

export class ForgeData {
	readonly store: Database;
	readonly projects: Projects;
	readonly cards: Cards;
	readonly docs: Docs;

	constructor(file: string, options: ForgeDataOptions) {
		this.store = new Database(file, options.now);
		this.projects = new Projects(this.store);
		const index = new SearchIndex(this.store);
		this.cards = new Cards(this.store, this.projects, options.notices, index);
		this.docs = new Docs(this.store, this.projects, index);
		this.cards.linkedPages = (access, cardId) => this.docs.pagesOfCard(access, cardId);
	}

	close(): void {
		this.store.close();
	}

	private get db() {
		return this.store.db;
	}

	setMcpKey(userId: string, keyHash: string): string {
		const now = this.store.stamp();
		this.db
			.prepare(
				`INSERT INTO mcp_keys (user_id, key_hash, created_at) VALUES (?, ?, ?)
					ON CONFLICT (user_id) DO UPDATE SET key_hash = excluded.key_hash, created_at = excluded.created_at`,
			)
			.run(userId, keyHash, now);
		return now;
	}

	mcpKeyCreatedAt(userId: string): string | null {
		const row = this.db.prepare('SELECT created_at FROM mcp_keys WHERE user_id = ?').get(userId) as
			| {created_at: string}
			| undefined;
		return row?.created_at ?? null;
	}

	deleteMcpKey(userId: string): void {
		this.db.prepare('DELETE FROM mcp_keys WHERE user_id = ?').run(userId);
	}

	mcpKeyOwner(keyHash: string): string | null {
		const row = this.db.prepare('SELECT user_id FROM mcp_keys WHERE key_hash = ?').get(keyHash) as
			| {user_id: string}
			| undefined;
		return row?.user_id ?? null;
	}

	/** The reply already given to a Discord interaction, so a retried one doesn't make a second card. */
	discordReply(id: string): string | null {
		const row = this.db.prepare('SELECT reply FROM discord_commands WHERE id = ?').get(id) as
			| {reply: string}
			| undefined;
		return row?.reply ?? null;
	}

	saveDiscordReply(id: string, reply: string): void {
		this.db
			.prepare('INSERT OR IGNORE INTO discord_commands (id, reply, created_at) VALUES (?, ?, ?)')
			.run(id, reply, this.store.stamp());
	}
}
