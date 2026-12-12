// SPDX-License-Identifier: AGPL-3.0-or-later

import {type ForgeMe, fetchForgeMe} from '@app/features/forge/commands/ForgeCommands';
import {HttpError} from '@app/features/platform/types/EndpointError';
import {Logger} from '@app/features/platform/utils/AppLogger';
import {makeAutoObservable, runInAction} from 'mobx';

const logger = new Logger('ForgeAccess');

/**
 * - loading: asking forge-bridge who the user is
 * - ready: `me` holds the answer
 * - not_set_up: this instance has no forge extension (the route doesn't exist)
 * - error: forge-bridge didn't answer
 */
export type ForgeAccessState = 'idle' | 'loading' | 'ready' | 'not_set_up' | 'error';

class ForgeAccess {
	state: ForgeAccessState = 'idle';
	me: ForgeMe | null = null;

	constructor() {
		makeAutoObservable(this, {}, {autoBind: true});
	}

	async load(): Promise<void> {
		this.state = 'loading';
		try {
			const me = await fetchForgeMe();
			runInAction(() => {
				this.me = me;
				this.state = 'ready';
			});
		} catch (error) {
			const notSetUp = error instanceof HttpError && error.status === 404;
			if (!notSetUp) logger.warn('Forge access check failed', error);
			runInAction(() => {
				this.me = null;
				this.state = notSetUp ? 'not_set_up' : 'error';
			});
		}
	}
}

const forgeAccess = new ForgeAccess();

export default forgeAccess;
