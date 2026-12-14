// SPDX-License-Identifier: AGPL-3.0-or-later

import {fetchServers, type StaffFailure, staffFailureOf} from '@app/features/forge/staff/StaffCommands';
import {type LoadState, sortServers} from '@app/features/forge/staff/StaffHelpers';
import {VisiblePoller} from '@app/features/forge/staff/StaffPolling';
import type {ServerDto} from '@app/features/forge/staff/StaffTypes';
import {Logger} from '@app/features/platform/utils/AppLogger';
import {makeAutoObservable, runInAction} from 'mobx';

const logger = new Logger('ForgeServers');

const POLL_MS = 30_000;

class ServersStore {
	state: LoadState = 'idle';
	servers: Array<ServerDto> | null = null;
	failure: StaffFailure | null = null;
	fetching = false;

	private readonly poller = new VisiblePoller(() => void this.refresh(), POLL_MS);
	private sequence = 0;

	constructor() {
		makeAutoObservable<ServersStore, 'poller' | 'sequence'>(this, {poller: false, sequence: false}, {autoBind: true});
	}

	get sorted(): Array<ServerDto> {
		return sortServers(this.servers ?? []);
	}

	async refresh(): Promise<void> {
		const sequence = ++this.sequence;
		this.fetching = true;
		if (!this.servers) this.state = 'loading';
		try {
			const servers = await fetchServers();
			if (sequence !== this.sequence) return;
			runInAction(() => {
				this.servers = servers;
				this.failure = null;
				this.state = 'ready';
				this.fetching = false;
			});
		} catch (error) {
			if (sequence !== this.sequence) return;
			logger.warn('Servers refresh failed', error);
			runInAction(() => {
				this.failure = staffFailureOf(error);
				this.fetching = false;
				if (!this.servers) this.state = 'error';
			});
		}
	}

	/** Loads the list once, for server names in the other views' pickers; does nothing if it's loaded or loading. */
	ensureLoaded(): void {
		if (this.state === 'idle') void this.refresh();
	}

	/** Starts polling while the page is visible; returns the matching stop. */
	watch(): () => void {
		return this.poller.watch();
	}
}

const serversStore = new ServersStore();

export default serversStore;
