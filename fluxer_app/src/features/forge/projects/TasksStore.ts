// SPDX-License-Identifier: AGPL-3.0-or-later

import {type ForgeFailure, fetchMyTasks, forgeFailureOf} from '@app/features/forge/projects/ProjectCommands';
import {groupTasksByProject, type TaskCard} from '@app/features/forge/projects/ProjectHelpers';
import type {LoadState} from '@app/features/forge/staff/StaffHelpers';
import {VisiblePoller} from '@app/features/forge/staff/StaffPolling';
import {Logger} from '@app/features/platform/utils/AppLogger';
import {makeAutoObservable, runInAction} from 'mobx';

const logger = new Logger('ForgeTasks');

const POLL_MS = 60_000;

/** My tasks: the open cards assigned to the person across their projects. */
class TasksStore {
	state: LoadState = 'idle';
	cards: Array<TaskCard> | null = null;
	failure: ForgeFailure | null = null;

	private readonly poller = new VisiblePoller(() => void this.refresh(), POLL_MS);
	private sequence = 0;

	constructor() {
		makeAutoObservable<TasksStore, 'poller' | 'sequence'>(this, {poller: false, sequence: false}, {autoBind: true});
	}

	get groups(): ReturnType<typeof groupTasksByProject> {
		return groupTasksByProject(this.cards ?? []);
	}

	async refresh(): Promise<void> {
		const sequence = ++this.sequence;
		if (!this.cards) this.state = 'loading';
		try {
			const response = await fetchMyTasks();
			if (sequence !== this.sequence) return;
			runInAction(() => {
				this.cards = response.cards;
				this.failure = null;
				this.state = 'ready';
			});
		} catch (error) {
			if (sequence !== this.sequence) return;
			logger.warn('My tasks refresh failed', error);
			runInAction(() => {
				this.failure = forgeFailureOf(error);
				if (!this.cards) this.state = 'error';
			});
		}
	}

	/** After a card changed: reloads the list when it has been shown. */
	refreshIfLoaded(): void {
		if (this.state !== 'idle') void this.refresh();
	}

	watch(): () => void {
		return this.poller.watch();
	}
}

const tasksStore = new TasksStore();

export default tasksStore;
