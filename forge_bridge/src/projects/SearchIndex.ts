// SPDX-License-Identifier: AGPL-3.0-or-later

// The full-text index of pages and cards (SQLite FTS5, accents ignored). Whoever changes a page or a card keeps its
// entry up to date here; who may see a result is decided by the caller, after the match.

import type {Database} from './Database';

export type IndexedKind = 'page' | 'card';

export interface IndexMatch {
	kind: IndexedKind;
	/** The page or card id. */
	ref: string;
	project_id: string;
	title: string;
	snippet: string;
}

/** Marks around the matched words in a snippet. */
export const MATCH_START = '\u0002';
export const MATCH_END = '\u0003';

const MAX_QUERY_LENGTH = 200;
const MAX_TERMS = 8;

/**
 * An FTS5 query from what a person typed: each word must appear, the last one as a prefix ("pot" finds "potion").
 * Quotes and FTS5 syntax are taken as letters. Null when nothing is left to look for.
 */
export function ftsQuery(input: string): string | null {
	const words = input
		.slice(0, MAX_QUERY_LENGTH)
		.split(/[\s"*^():{}+-]+/u)
		.map((word) => word.trim())
		.filter((word) => word !== '')
		.slice(0, MAX_TERMS);
	if (words.length === 0) return null;
	return words.map((word, index) => `"${word}"${index === words.length - 1 ? '*' : ''}`).join(' ');
}

export class SearchIndex {
	constructor(private readonly store: Database) {}

	private get db() {
		return this.store.db;
	}

	put(kind: IndexedKind, ref: string, projectId: string, title: string, body: string): void {
		this.drop(ref);
		this.db
			.prepare('INSERT INTO search_index (kind, ref, project_id, title, body) VALUES (?, ?, ?, ?, ?)')
			.run(kind, ref, projectId, title, body);
	}

	drop(ref: string): void {
		this.db.prepare('DELETE FROM search_index WHERE ref = ?').run(ref);
	}

	/** The best matches in these projects, title matches first. */
	find(query: string, projectIds: ReadonlyArray<string>, limit: number): Array<IndexMatch> {
		const match = ftsQuery(query);
		if (match === null || projectIds.length === 0) return [];
		const marks = projectIds.map(() => '?').join(', ');
		return this.db
			.prepare(
				`SELECT kind, ref, project_id, title,
						snippet(search_index, 4, '${MATCH_START}', '${MATCH_END}', '…', 16) AS snippet
					FROM search_index
					WHERE search_index MATCH ? AND project_id IN (${marks})
					ORDER BY bm25(search_index, 0, 0, 0, 8.0, 1.0)
					LIMIT ?`,
			)
			.all(match, ...projectIds, limit) as unknown as Array<IndexMatch>;
	}
}
