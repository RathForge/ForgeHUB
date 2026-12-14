// SPDX-License-Identifier: AGPL-3.0-or-later

import {fetchPlayer, type StaffFailure, searchPlayers, staffFailureOf} from '@app/features/forge/staff/StaffCommands';
import {
	type LoadState,
	SEARCH_GAP_MS,
	type SearchAttempt,
	searchAllowed,
	searchKey,
	validPlayerQuery,
} from '@app/features/forge/staff/StaffHelpers';
import type {PlayerDetailResponse, PlayerSearchResponse} from '@app/features/forge/staff/StaffTypes';
import {Logger} from '@app/features/platform/utils/AppLogger';
import {makeAutoObservable, runInAction} from 'mobx';

const logger = new Logger('ForgePlayers');

/** Pressing Enter or Search again within this window sends one search, not several. */
const SUBMIT_DEBOUNCE_MS = 300;

export interface AskedSearch {
	server: string;
	q: string;
}

export interface OpenAccount {
	server: string;
	accountId: string;
}

class PlayersStore {
	/** A server id, or 'all'. */
	server = 'all';
	text = '';
	/** The search the results (or the failure) answer; null before the first search. */
	asked: AskedSearch | null = null;
	searching = false;
	results: PlayerSearchResponse | null = null;
	failure: StaffFailure | null = null;
	/** The text didn't pass the panel's rule when Search was pressed. */
	invalid = false;

	open: OpenAccount | null = null;
	detailState: LoadState = 'idle';
	detail: PlayerDetailResponse | null = null;
	detailFailure: StaffFailure | null = null;

	private lastAttempt: SearchAttempt | null = null;
	private submitTimer: ReturnType<typeof setTimeout> | null = null;
	private searchSequence = 0;
	private detailSequence = 0;

	constructor() {
		makeAutoObservable<PlayersStore, 'lastAttempt' | 'submitTimer' | 'searchSequence' | 'detailSequence'>(
			this,
			{lastAttempt: false, submitTimer: false, searchSequence: false, detailSequence: false},
			{autoBind: true},
		);
	}

	setServer(server: string): void {
		this.server = server || 'all';
	}

	setText(text: string): void {
		this.text = text;
		if (this.invalid && validPlayerQuery(text)) this.invalid = false;
	}

	/** Enter or the Search button: one search after a short pause, however often it's pressed. */
	submit(): void {
		if (!validPlayerQuery(this.text)) {
			this.invalid = true;
			return;
		}
		this.invalid = false;
		this.schedule(SUBMIT_DEBOUNCE_MS);
	}

	/** Asks the same search again (Retry). */
	retry(): void {
		if (this.asked) {
			this.server = this.asked.server;
			this.text = this.asked.q;
		}
		this.schedule(0);
	}

	private schedule(delayMs: number): void {
		if (this.submitTimer != null) clearTimeout(this.submitTimer);
		this.submitTimer = setTimeout(this.runSearch, delayMs);
	}

	private async runSearch(): Promise<void> {
		this.submitTimer = null;
		const server = this.server;
		const q = this.text.trim();
		if (!validPlayerQuery(q)) return;
		const key = searchKey(server, q);
		const now = Date.now();
		if (!searchAllowed(this.lastAttempt, key, now)) {
			const last = this.lastAttempt;
			// The same search just answered: nothing new to ask. Otherwise wait out the gap and send it then.
			if (last && last.key === key && !last.failed) return;
			this.schedule(Math.max(0, SEARCH_GAP_MS - (now - (last?.at ?? now))));
			return;
		}
		const attempt: SearchAttempt = {key, at: now, failed: false};
		this.lastAttempt = attempt;
		const sequence = ++this.searchSequence;
		runInAction(() => {
			this.asked = {server, q};
			this.searching = true;
			this.failure = null;
			this.results = null;
		});
		try {
			const results = await searchPlayers(server, q);
			if (sequence !== this.searchSequence) return;
			runInAction(() => {
				this.results = results;
				this.searching = false;
			});
		} catch (error) {
			attempt.failed = true;
			if (sequence !== this.searchSequence) return;
			logger.warn('Player search failed', error);
			runInAction(() => {
				this.failure = staffFailureOf(error);
				this.searching = false;
			});
		}
	}

	openAccount(server: string, accountId: string): void {
		this.open = {server, accountId};
		this.detail = null;
		this.detailFailure = null;
		void this.refreshDetail();
	}

	closeAccount(): void {
		this.detailSequence++;
		this.open = null;
		this.detail = null;
		this.detailFailure = null;
		this.detailState = 'idle';
	}

	async refreshDetail(): Promise<void> {
		const open = this.open;
		if (!open) return;
		const sequence = ++this.detailSequence;
		this.detailState = 'loading';
		this.detailFailure = null;
		try {
			const detail = await fetchPlayer(open.server, open.accountId);
			if (sequence !== this.detailSequence) return;
			runInAction(() => {
				this.detail = detail;
				this.detailState = 'ready';
			});
		} catch (error) {
			if (sequence !== this.detailSequence) return;
			logger.warn('Player page failed', error);
			runInAction(() => {
				this.detail = null;
				this.detailFailure = staffFailureOf(error);
				this.detailState = 'error';
			});
		}
	}
}

const playersStore = new PlayersStore();

export default playersStore;
