// SPDX-License-Identifier: AGPL-3.0-or-later

// What forge-bridge's docs routes send and accept: a project's pages, their content and who may see them
// (a copy of forge_bridge/src/projects/DocTypes.ts; keep them the same).
//
// A page's content is the editor's document (BlockNote 0.57 blocks, as JSON). The bridge checks every document
// against an allow-list before storing it (Blocks.ts), and hands the app only documents that pass that check.

import type {CardType, Person} from '@app/features/forge/projects/ProjectTypes';

/** How far a page restriction lets someone in: reading only, or reading and editing. */
export type PageLevel = 'read' | 'edit';

/** The image address a page stores for a file uploaded to the bridge. The app fetches it with GET .../files/:id. */
export const FILE_URL_PREFIX = '/forge/files/';

/** Page templates: what a new page starts with. */
export const PAGE_TEMPLATES = ['blank', 'feature'] as const;
export type PageTemplate = (typeof PAGE_TEMPLATES)[number];

/** A page in the tree. */
export interface PageNode {
	id: string;
	parent_id: string | null;
	/** Order among its siblings, from 0. */
	position: number;
	title: string;
	/** One emoji, or null. */
	icon: string | null;
	/** True when this page itself carries a restriction (its sub-pages inherit it without saying so). */
	restricted: boolean;
}

/** GET /forge/projects/:project/pages: the pages this person may read, and what they may do in the tree. */
export interface PagesResponse {
	pages: Array<PageNode>;
	can: {
		/** Create top-level pages (docs.create). Sub-pages also need edit access to the parent. */
		create: boolean;
		/** Move and archive pages, restore archived ones (docs.archive). */
		archive: boolean;
		/** Restrict pages, and see every restricted page (docs.restrict). */
		restrict: boolean;
	};
}

export interface PageRef {
	id: string;
	title: string;
	icon: string | null;
}

/** One entry of a page restriction. */
export interface PageAccessEntry {
	kind: 'role' | 'user';
	/** A role id of the project, or a Forge HUB user id. */
	id: string;
	level: PageLevel;
}

/** A page's restriction, as docs.restrict holders see it. */
export interface PageAccess {
	/** True when this page itself is restricted to `entries`. */
	restricted: boolean;
	entries: Array<PageAccessEntry & {name: string; color: string | null; person: Person | null}>;
	/** The nearest ancestor that is restricted, whose restriction this page also lives under, or null. */
	inherited_from: PageRef | null;
}

/** PUT /forge/projects/:project/pages/:page/access. `restricted: false` lifts the page's own restriction. */
export interface PageAccessInput {
	restricted: boolean;
	entries: Array<PageAccessEntry>;
}

/** A card linked to a page, or mentioned in one. */
export interface PageCard {
	id: string;
	number: number;
	/** KEY-number */
	ref: string;
	title: string;
	type: CardType;
	stage: string;
	stage_name: string;
	assignee: Person | null;
	blocked: boolean;
	servers: Array<string>;
}

/** GET /forge/projects/:project/pages/:page */
export interface PageDetail {
	id: string;
	project: {slug: string; key: string};
	parent_id: string | null;
	title: string;
	icon: string | null;
	/**
	 * The editor's document. null when the stored document doesn't pass today's check (an editor upgrade, an import):
	 * the page is then shown as `text`, read only, and saving replaces it.
	 */
	content: Array<unknown> | null;
	/** The page's plain text when `content` is null, otherwise null. */
	text: string | null;
	/** Changes on every save of the title or content. Send it back to save: a 409 `conflict` means someone else saved. */
	revision: number;
	created_at: string;
	created_by: Person;
	updated_at: string;
	updated_by: Person;
	/** The ancestors this person may read, top level first. */
	path: Array<PageRef>;
	/** Its sub-pages this person may read, in order. */
	children: Array<PageRef>;
	/** Pages this person may read that link to or mention this one. */
	linked_from: Array<PageRef>;
	/** Cards linked to the page (not archived), when this person holds cards.read. */
	cards: Array<PageCard>;
	/**
	 * What the page's references show to this person: page mentions and page rows by page id, card mentions by card
	 * id. A reference this person may not see is absent.
	 */
	references: {pages: Record<string, PageRef>; cards: Record<string, PageCard>};
	can: {
		edit: boolean;
		/** Create sub-pages here. */
		create: boolean;
		archive: boolean;
		restrict: boolean;
		/** Link and unlink cards (edit access to the page and cards.read). */
		link_cards: boolean;
	};
	/** Present for docs.restrict holders. */
	access: PageAccess | null;
}

/** POST /forge/projects/:project/pages */
export interface PageCreateInput {
	/** null or absent: a top-level page. */
	parent_id?: string | null;
	title: string;
	icon?: string | null;
	template?: PageTemplate;
}

/** PUT /forge/projects/:project/pages/:page: the whole document. */
export interface PageSaveInput {
	title?: string;
	content: Array<unknown>;
	revision: number;
	/** Save over someone else's newer save. */
	force?: boolean;
}

/** The reply to a save or a rename. On 409 `conflict` the body also carries `revision`, `updated_at` and `updated_by`. */
export interface PageSaved {
	revision: number;
	updated_at: string;
}

/** PATCH /forge/projects/:project/pages/:page. A new icon is not an edit: the revision stays. */
export interface PageRenameInput {
	title?: string;
	icon?: string | null;
}

/** POST /forge/projects/:project/pages/:page/move */
export interface PageMoveInput {
	/** null: the top level. */
	parent_id: string | null;
	/** Among the new siblings, from 0. Absent or past the end: last. */
	position?: number;
}

/** GET /forge/projects/:project/archived-pages: the top of each archived subtree, newest first. */
export interface ArchivedPage {
	id: string;
	title: string;
	icon: string | null;
	archived_at: string;
	archived_by: Person;
	/** The titles of its ancestors, top level first. */
	path: Array<string>;
}

/** POST /forge/projects/:project/pages/:page/files: an image the app has shrunk, as a data: URL. */
export interface PageFileInput {
	data: string;
}

/** The uploaded file: put `url` in the image block. */
export interface PageFile {
	id: string;
	url: string;
}

/** GET /forge/search?q=…[&project=slug] */
export interface SearchResponse {
	results: Array<SearchResult>;
}

export type SearchResult =
	| {
			kind: 'page';
			project: SearchProject;
			id: string;
			title: string;
			icon: string | null;
			/** Words around the match, with the matches between \u0002 and \u0003. */
			snippet: string;
	  }
	| {
			kind: 'card';
			project: SearchProject;
			number: number;
			ref: string;
			title: string;
			stage_name: string;
			snippet: string;
	  };

export interface SearchProject {
	slug: string;
	name: string;
	key: string;
	color: string;
}
