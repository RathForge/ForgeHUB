// SPDX-License-Identifier: AGPL-3.0-or-later

import {fetchInbox, fetchTicket, type StaffFailure, staffFailureOf} from '@app/features/forge/staff/StaffCommands';
import {defaultInboxFilter, type InboxFilter, type LoadState} from '@app/features/forge/staff/StaffHelpers';
import {VisiblePoller} from '@app/features/forge/staff/StaffPolling';
import type {StaffTicketDto, TicketQueuePage} from '@app/features/forge/staff/StaffTypes';
import {Logger} from '@app/features/platform/utils/AppLogger';
import {makeAutoObservable, runInAction} from 'mobx';

const logger = new Logger('ForgeInbox');

const POLL_MS = 30_000;
/** How long after the last key the search box applies its text. */
const TYPE_PAUSE_MS = 400;

class InboxStore {
	filter: InboxFilter = defaultInboxFilter();
	/** The search box's own text; `filter.q` follows a moment after the last key, or on Enter. */
	searchText = '';
	state: LoadState = 'idle';
	queue: TicketQueuePage | null = null;
	failure: StaffFailure | null = null;
	fetching = false;

	openId: number | null = null;
	ticketState: LoadState = 'idle';
	ticket: StaffTicketDto | null = null;
	ticketFailure: StaffFailure | null = null;

	private readonly poller = new VisiblePoller(() => this.poll(), POLL_MS);
	/** The filter the rows on screen answer, so a failed filter change doesn't leave the old rows looking current. */
	private shownKey = '';
	private queueSequence = 0;
	private ticketSequence = 0;
	private typeTimer: ReturnType<typeof setTimeout> | null = null;

	constructor() {
		makeAutoObservable<InboxStore, 'poller' | 'shownKey' | 'queueSequence' | 'ticketSequence' | 'typeTimer'>(
			this,
			{poller: false, shownKey: false, queueSequence: false, ticketSequence: false, typeTimer: false},
			{autoBind: true},
		);
	}

	get filtered(): boolean {
		const f = this.filter;
		return f.status !== 'active' || !!f.server || !!f.category || f.claimed !== 'any' || !!f.q.trim();
	}

	/** Changes filters and goes back to the first page. */
	setFilter(patch: Partial<Omit<InboxFilter, 'page'>>): void {
		this.filter = {...this.filter, ...patch, page: 1};
		void this.refresh();
	}

	setPage(page: number): void {
		if (page < 1 || page === this.filter.page) return;
		this.filter = {...this.filter, page};
		void this.refresh();
	}

	setSearchText(text: string): void {
		this.searchText = text;
		if (this.typeTimer != null) clearTimeout(this.typeTimer);
		this.typeTimer = setTimeout(this.applySearch, TYPE_PAUSE_MS);
	}

	/** Applies the search box now (Enter), instead of after the pause. */
	applySearch(): void {
		if (this.typeTimer != null) clearTimeout(this.typeTimer);
		this.typeTimer = null;
		if (this.searchText.trim() === this.filter.q.trim()) return;
		this.setFilter({q: this.searchText});
	}

	async refresh(): Promise<void> {
		const sequence = ++this.queueSequence;
		const filter = this.filter;
		const key = JSON.stringify(filter);
		this.fetching = true;
		if (!this.queue) this.state = 'loading';
		try {
			const queue = await fetchInbox(filter);
			if (sequence !== this.queueSequence) return;
			runInAction(() => {
				this.queue = queue;
				this.shownKey = key;
				this.failure = null;
				this.state = 'ready';
				this.fetching = false;
			});
		} catch (error) {
			if (sequence !== this.queueSequence) return;
			logger.warn('Inbox refresh failed', error);
			runInAction(() => {
				this.failure = staffFailureOf(error);
				this.fetching = false;
				// A filter change that failed shows the error rather than the previous filter's rows; a failed poll keeps them.
				if (!this.queue || this.shownKey !== key) {
					this.queue = null;
					this.shownKey = '';
					this.state = 'error';
				}
			});
		}
	}

	openTicket(id: number): void {
		if (this.openId === id && this.ticket) return;
		this.openId = id;
		this.ticket = null;
		this.ticketFailure = null;
		this.ticketState = 'loading';
		void this.refreshTicket();
	}

	closeTicket(): void {
		this.ticketSequence++;
		this.openId = null;
		this.ticket = null;
		this.ticketFailure = null;
		this.ticketState = 'idle';
	}

	async refreshTicket(): Promise<void> {
		const id = this.openId;
		if (id === null) return;
		const sequence = ++this.ticketSequence;
		if (!this.ticket) this.ticketState = 'loading';
		try {
			const ticket = await fetchTicket(id);
			if (sequence !== this.ticketSequence) return;
			runInAction(() => {
				this.ticket = ticket;
				this.ticketFailure = null;
				this.ticketState = 'ready';
			});
		} catch (error) {
			if (sequence !== this.ticketSequence) return;
			logger.warn('Ticket refresh failed', error);
			runInAction(() => {
				const failure = staffFailureOf(error);
				this.ticketFailure = failure;
				// Gone or out of reach now: the ticket on screen goes. Otherwise it stays, marked as not refreshed.
				if (!this.ticket || failure.code === 'not_found' || failure.code === 'not_allowed') {
					this.ticket = null;
					this.ticketState = 'error';
				}
			});
		}
	}

	/** Starts polling the queue (and the open ticket) while the page is visible; returns the matching stop. */
	watch(): () => void {
		return this.poller.watch();
	}

	private poll(): void {
		void this.refresh();
		if (this.openId !== null) void this.refreshTicket();
	}
}

const inboxStore = new InboxStore();

export default inboxStore;
