// SPDX-License-Identifier: AGPL-3.0-or-later

import {type BoardFailure, boardFailureOf, fetchBoard, moveCard} from '@app/features/forge/board/BoardCommands';
import {type CardFilter, cardsByStage} from '@app/features/forge/board/BoardHelpers';
import {type Board, type CardSummary, type Priority, STAGES, type StageId} from '@app/features/forge/board/BoardTypes';
import {Logger} from '@app/features/platform/utils/AppLogger';
import {makeAutoObservable, runInAction} from 'mobx';

const logger = new Logger('ForgeBoard');

const POLL_MS = 20_000;

/**
 * - loading: the first load
 * - ready: `board` holds the last answer (later refreshes keep it while they run)
 * - error: the first load failed; `failure` says why
 */
export type BoardState = 'idle' | 'loading' | 'ready' | 'error';

class BoardStore {
	state: BoardState = 'idle';
	board: Board | null = null;
	failure: BoardFailure | null = null;
	/** Why the last drag-and-drop move failed, shown above the lanes until the next one. */
	moveFailure: BoardFailure | null = null;
	/** '' is Overview, every area. */
	area = '';
	query = '';
	priority: Priority | '' = '';
	listView = false;

	private pollTimer: ReturnType<typeof setInterval> | null = null;
	private watchers = 0;
	private loadSequence = 0;

	constructor() {
		makeAutoObservable<BoardStore, 'pollTimer' | 'watchers' | 'loadSequence'>(
			this,
			{pollTimer: false, watchers: false, loadSequence: false},
			{autoBind: true},
		);
	}

	get stages(): ReadonlyArray<StageId> {
		const known = this.board?.stages.filter((stage) => STAGES.includes(stage)) ?? [];
		return known.length ? known : STAGES;
	}

	get areas(): ReadonlyArray<string> {
		return this.board?.areas ?? [];
	}

	get filter(): CardFilter {
		return {area: this.area, query: this.query, priority: this.priority};
	}

	get lanes(): Map<StageId, Array<CardSummary>> {
		return cardsByStage(this.board?.cards ?? [], this.stages, this.filter);
	}

	setArea(area: string): void {
		this.area = area;
	}

	setQuery(query: string): void {
		this.query = query;
	}

	setPriority(priority: Priority | ''): void {
		this.priority = priority;
	}

	toggleListView(): void {
		this.listView = !this.listView;
	}

	async refresh(): Promise<void> {
		const sequence = ++this.loadSequence;
		if (!this.board) this.state = 'loading';
		try {
			const board = await fetchBoard();
			if (sequence !== this.loadSequence) return;
			runInAction(() => {
				this.board = board;
				this.failure = null;
				this.state = 'ready';
				if (this.area && !board.areas.includes(this.area)) this.area = '';
			});
		} catch (error) {
			if (sequence !== this.loadSequence) return;
			logger.warn('Board refresh failed', error);
			runInAction(() => {
				this.failure = boardFailureOf(error);
				if (!this.board) this.state = 'error';
			});
		}
	}

	/** Moves a card to another lane; the lane changes at once and the board reloads afterwards. */
	async move(id: string, stage: StageId): Promise<void> {
		const card = this.board?.cards.find((candidate) => candidate.id === id);
		if (!card || card.stage === stage) return;
		const previous = card.stage;
		card.stage = stage;
		this.moveFailure = null;
		try {
			await moveCard(id, stage);
		} catch (error) {
			logger.warn('Card move failed', error);
			runInAction(() => {
				card.stage = previous;
				this.moveFailure = boardFailureOf(error);
			});
		}
		await this.refresh();
	}

	dismissMoveFailure(): void {
		this.moveFailure = null;
	}

	/** Starts polling while the page is visible; returns the matching stop. Several watchers share one timer. */
	watch(): () => void {
		this.watchers++;
		if (this.watchers === 1) {
			void this.refresh();
			this.pollTimer = setInterval(this.pollIfVisible, POLL_MS);
			document.addEventListener('visibilitychange', this.handleVisibilityChange);
		}
		let stopped = false;
		return () => {
			if (stopped) return;
			stopped = true;
			this.watchers--;
			if (this.watchers > 0) return;
			if (this.pollTimer != null) clearInterval(this.pollTimer);
			this.pollTimer = null;
			document.removeEventListener('visibilitychange', this.handleVisibilityChange);
		};
	}

	private pollIfVisible(): void {
		if (document.visibilityState === 'visible') void this.refresh();
	}

	private handleVisibilityChange(): void {
		if (document.visibilityState === 'visible') void this.refresh();
	}
}

const boardStore = new BoardStore();

export default boardStore;
