// SPDX-License-Identifier: AGPL-3.0-or-later

import {fetchBoard, moveCard} from '@app/features/forge/board/BoardCommands';
import {
	applyMove,
	type CardFilter,
	cardsByStage,
	EMPTY_FILTER,
	moveRequest,
} from '@app/features/forge/board/BoardHelpers';
import {type ForgeFailure, forgeFailureOf} from '@app/features/forge/projects/ProjectCommands';
import ProjectsStore from '@app/features/forge/projects/ProjectsStore';
import type {BoardResponse, CardSummary} from '@app/features/forge/projects/ProjectTypes';
import type {LoadState} from '@app/features/forge/staff/StaffHelpers';
import {VisiblePoller} from '@app/features/forge/staff/StaffPolling';
import {Logger} from '@app/features/platform/utils/AppLogger';
import {makeAutoObservable, runInAction} from 'mobx';

const logger = new Logger('ForgeBoard');

const POLL_MS = 20_000;

/** The open project's board: its stages, areas, game servers, people and cards, with the filters on top. */
class BoardStore {
	slug: string | null = null;
	/** ready: `board` holds the last answer (later refreshes keep it while they run). */
	state: LoadState = 'idle';
	board: BoardResponse | null = null;
	failure: ForgeFailure | null = null;
	/** Why the last drag-and-drop move failed, shown above the lanes until the next one. */
	moveFailure: ForgeFailure | null = null;
	filter: CardFilter = EMPTY_FILTER;
	listView = false;

	private readonly poller = new VisiblePoller(() => void this.refresh(), POLL_MS);
	private sequence = 0;

	constructor() {
		makeAutoObservable<BoardStore, 'poller' | 'sequence'>(this, {poller: false, sequence: false}, {autoBind: true});
	}

	get stageIds(): Array<string> {
		return this.board?.stages.map((stage) => stage.id) ?? [];
	}

	get lanes(): Map<string, Array<CardSummary>> {
		return cardsByStage(this.board?.cards ?? [], this.stageIds, this.filter, ProjectsStore.meId);
	}

	get filtering(): boolean {
		const {query, area, type, assignee, server} = this.filter;
		return Boolean(query.trim() || area || type || assignee || server);
	}

	setFilter(change: Partial<CardFilter>): void {
		this.filter = {...this.filter, ...change};
	}

	clearFilter(): void {
		this.filter = {...EMPTY_FILTER};
	}

	toggleListView(): void {
		this.listView = !this.listView;
	}

	private open(slug: string): void {
		if (this.slug === slug) return;
		this.slug = slug;
		this.board = null;
		this.failure = null;
		this.moveFailure = null;
		this.filter = {...EMPTY_FILTER};
		this.state = 'idle';
		this.sequence++;
	}

	async refresh(): Promise<void> {
		const slug = this.slug;
		if (!slug) return;
		const sequence = ++this.sequence;
		if (!this.board) this.state = 'loading';
		try {
			const board = await fetchBoard(slug);
			if (sequence !== this.sequence) return;
			runInAction(() => {
				this.board = board;
				this.failure = null;
				this.state = 'ready';
				const {area, server, assignee} = this.filter;
				if (area && !board.areas.includes(area)) this.filter = {...this.filter, area: ''};
				if (server && !board.servers.some((candidate) => candidate.code === server)) {
					this.filter = {...this.filter, server: ''};
				}
				if (assignee && !assignee.startsWith(':') && !board.people.some((person) => person.id === assignee)) {
					this.filter = {...this.filter, assignee: ''};
				}
			});
		} catch (error) {
			if (sequence !== this.sequence) return;
			logger.warn('Board refresh failed', error);
			runInAction(() => {
				this.failure = forgeFailureOf(error);
				if (!this.board) this.state = 'error';
			});
		}
	}

	/** Reloads the board when it shows this project (after a card changed elsewhere). */
	refreshIfOpen(slug: string): void {
		if (this.slug === slug && this.state !== 'idle') void this.refresh();
	}

	/** Moves a card above `before` (or to the end of `stage`); it moves at once and the board reloads afterwards. */
	async move(number: number, stage: string, before: number | null): Promise<void> {
		const board = this.board;
		const slug = this.slug;
		if (!board || !slug) return;
		const request = moveRequest(board.cards, number, stage, before);
		if (!request) return;
		const previous = board.cards;
		board.cards = applyMove(previous, number, request.stage, request.before);
		this.moveFailure = null;
		this.sequence++;
		try {
			await moveCard(slug, number, request.stage, request.before);
		} catch (error) {
			logger.warn('Card move failed', error);
			runInAction(() => {
				if (this.board === board) board.cards = previous;
				this.moveFailure = forgeFailureOf(error);
			});
		}
		if (this.slug === slug) await this.refresh();
	}

	dismissMoveFailure(): void {
		this.moveFailure = null;
	}

	/** Opens a project's board and refreshes it while the page is visible; returns the matching stop. */
	watch(slug: string): () => void {
		this.open(slug);
		const stop = this.poller.watch();
		if (this.state === 'idle') void this.refresh();
		return stop;
	}
}

const boardStore = new BoardStore();

export default boardStore;
