// SPDX-License-Identifier: AGPL-3.0-or-later

import {fetchBoard} from '@app/features/forge/board/BoardCommands';
import BoardStore from '@app/features/forge/board/BoardStore';
import {fetchPages, movePageTo} from '@app/features/forge/docs/DocCommands';
import {movePage, type PagePlace, withoutSubtree} from '@app/features/forge/docs/DocHelpers';
import type {PageNode, PagesResponse} from '@app/features/forge/docs/DocTypes';
import {type ForgeFailure, forgeFailureOf} from '@app/features/forge/projects/ProjectCommands';
import type {CardSummary, Stage} from '@app/features/forge/projects/ProjectTypes';
import type {LoadState} from '@app/features/forge/staff/StaffHelpers';
import {VisiblePoller} from '@app/features/forge/staff/StaffPolling';
import {Logger} from '@app/features/platform/utils/AppLogger';
import {makeAutoObservable, runInAction} from 'mobx';

const logger = new Logger('ForgeDocs');

const POLL_MS = 30_000;

const NOTHING: PagesResponse['can'] = {create: false, archive: false, restrict: false};

/** A change to a page made from this screen (a rename from a menu), which the open page carries on from. */
export interface OwnPageChange {
	pageId: string;
	revision: number;
	title?: string;
}

/** The open project's page tree, what the person may do in it, and the board's cards for the @ menu. */
class DocsStore {
	slug: string | null = null;
	/** ready: `pages` holds the last answer (later refreshes keep it while they run). */
	state: LoadState = 'idle';
	pages: Array<PageNode> = [];
	can: PagesResponse['can'] = NOTHING;
	failure: ForgeFailure | null = null;
	/** Why the last move made in the tree failed, shown under it until the next one. */
	moveFailure: ForgeFailure | null = null;
	/** The project's cards, for mentions; null until asked for. */
	cards: Array<CardSummary> | null = null;
	stages: Array<Stage> = [];

	private readonly poller = new VisiblePoller(() => void this.refresh(), POLL_MS);
	private sequence = 0;
	private cardsSlug: string | null = null;
	private readonly ownChangeListeners = new Set<(change: OwnPageChange) => void>();

	constructor() {
		makeAutoObservable<DocsStore, 'poller' | 'sequence' | 'cardsSlug' | 'ownChangeListeners'>(
			this,
			{poller: false, sequence: false, cardsSlug: false, ownChangeListeners: false},
			{autoBind: true},
		);
	}

	get byId(): Map<string, PageNode> {
		return new Map(this.pages.map((page) => [page.id, page]));
	}

	private open(slug: string): void {
		if (this.slug === slug) return;
		this.slug = slug;
		this.pages = [];
		this.can = NOTHING;
		this.failure = null;
		this.moveFailure = null;
		this.cards = null;
		this.stages = [];
		this.cardsSlug = null;
		this.state = 'idle';
		this.sequence++;
	}

	async refresh(): Promise<void> {
		const slug = this.slug;
		if (!slug) return;
		const sequence = ++this.sequence;
		if (this.state !== 'ready') this.state = 'loading';
		try {
			const response = await fetchPages(slug);
			if (sequence !== this.sequence) return;
			this.apply(response);
		} catch (error) {
			if (sequence !== this.sequence) return;
			logger.warn('Pages refresh failed', error);
			runInAction(() => {
				this.failure = forgeFailureOf(error);
				if (this.state !== 'ready') this.state = 'error';
			});
		}
	}

	/** Takes the tree from a load or from a change that answers with it (a move). */
	apply(response: PagesResponse): void {
		this.pages = response.pages;
		this.can = response.can;
		this.failure = null;
		this.state = 'ready';
	}

	/** A page created or restored here: in the tree at once, before the next refresh. */
	upsert(page: PageNode): void {
		const index = this.pages.findIndex((candidate) => candidate.id === page.id);
		if (index >= 0) this.pages[index] = page;
		else this.pages.push(page);
		this.sequence++;
		void this.refresh();
	}

	/** A title, an icon or the restricted mark changed here. */
	patch(id: string, changes: Partial<Pick<PageNode, 'title' | 'icon' | 'restricted'>>): void {
		const page = this.pages.find((candidate) => candidate.id === id);
		if (page) Object.assign(page, changes);
	}

	/** A page archived here: it and everything below it leave the tree. */
	removeSubtree(id: string): void {
		this.pages = withoutSubtree(this.pages, id);
		this.sequence++;
		void this.refresh();
	}

	/** Moves a page at once; the bridge's answer replaces the tree, or the move is undone with why. */
	async move(id: string, place: PagePlace): Promise<boolean> {
		const slug = this.slug;
		if (!slug) return false;
		const previous = this.pages;
		this.pages = movePage(previous, id, place);
		this.moveFailure = null;
		this.sequence++;
		try {
			const response = await movePageTo(slug, id, {parent_id: place.parent_id, position: place.position});
			if (this.slug === slug) this.apply(response);
			return true;
		} catch (error) {
			logger.warn('Page move failed', error);
			runInAction(() => {
				if (this.slug !== slug) return;
				this.pages = previous;
				this.moveFailure = forgeFailureOf(error);
			});
			return false;
		}
	}

	dismissMoveFailure(): void {
		this.moveFailure = null;
	}

	/** The board's cards and stages, for the @ menu and card mentions (the board's own copy when it is open). */
	async loadCards(): Promise<void> {
		const slug = this.slug;
		if (!slug || this.cardsSlug === slug) return;
		this.cardsSlug = slug;
		try {
			const board = BoardStore.slug === slug && BoardStore.board ? BoardStore.board : await fetchBoard(slug);
			runInAction(() => {
				if (this.slug !== slug) return;
				this.cards = board.cards;
				this.stages = board.stages;
			});
		} catch (error) {
			logger.warn('Cards for mentions failed to load', error);
			// Asked again the next time the menu opens.
			if (this.cardsSlug === slug) this.cardsSlug = null;
		}
	}

	/** Tells the open page that a change made from a menu here gave it a new revision. */
	announce(change: OwnPageChange): void {
		for (const listener of this.ownChangeListeners) listener(change);
	}

	onOwnChange(listener: (change: OwnPageChange) => void): () => void {
		this.ownChangeListeners.add(listener);
		return () => this.ownChangeListeners.delete(listener);
	}

	/** Opens a project's docs and refreshes the tree while the page is visible; returns the matching stop. */
	watch(slug: string): () => void {
		this.open(slug);
		const stop = this.poller.watch();
		if (this.state === 'idle') void this.refresh();
		return stop;
	}
}

const docsStore = new DocsStore();

export default docsStore;
