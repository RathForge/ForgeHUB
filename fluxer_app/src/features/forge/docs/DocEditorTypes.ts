// SPDX-License-Identifier: AGPL-3.0-or-later

import type {CardMentionView, PageMentionView} from '@app/features/forge/docs/DocHelpers';
import type {PageNode} from '@app/features/forge/docs/DocTypes';
import type {CardSummary, Stage} from '@app/features/forge/projects/ProjectTypes';

/**
 * What the page view hands the editor (editor/DocEditor.tsx, loaded on its own when a page opens). Only types live
 * here, so the page view can name them without pulling BlockNote into the main bundle.
 */

/** How the editor reads the document back, for a save. */
export interface DocEditorHandle {
	/** The document as plain JSON: what PUT .../pages/:page is sent. */
	getContent: () => Array<unknown>;
}

/** What the references in a page show, read when they are drawn (MobX: they follow the tree and the board). */
export interface DocReferenceLookup {
	page: (id: string) => PageMentionView;
	card: (id: string) => CardMentionView;
	pageHref: (id: string) => string;
	openPage: (id: string) => void;
	openCard: (number: number) => void;
}

/** What the [[ and @ menus list, read when a menu opens. */
export interface DocMentionSource {
	pages: () => ReadonlyArray<PageNode>;
	/** null: the person can't see the board, so there is no @ menu. */
	cards: (() => Promise<{cards: ReadonlyArray<CardSummary>; stages: ReadonlyArray<Stage>}>) | null;
}

export interface DocEditorProps {
	pageId: string;
	/** The stored document; it passed the bridge's check. Empty: a new page. */
	initialContent: Array<unknown>;
	editable: boolean;
	/** 'pt' for Portuguese, 'en' otherwise: the editor's own menus and placeholders. */
	language: 'pt' | 'en';
	colorScheme: 'light' | 'dark';
	references: DocReferenceLookup;
	mentions: DocMentionSource;
	/** Shrinks and uploads an image; answers with the address the image block stores. */
	uploadImage: (file: File) => Promise<string>;
	/** Turns a stored image address into one an <img> can load. */
	resolveImage: (url: string) => Promise<string>;
	onReady: (handle: DocEditorHandle) => void;
	/** Every change of the document, the editor's own included: the page view decides what counts. */
	onChange: () => void;
}
