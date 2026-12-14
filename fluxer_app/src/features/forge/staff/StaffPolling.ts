// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Refreshes a view on a timer while the page is visible, and once more when it becomes visible again, like the board.
 * Several watchers (a view mounted twice) share one timer; the first watch refreshes at once.
 */
export class VisiblePoller {
	private timer: ReturnType<typeof setInterval> | null = null;
	private watchers = 0;

	constructor(
		private readonly refresh: () => void,
		private readonly intervalMs: number,
	) {}

	/** Starts polling; returns the matching stop. With `refreshNow` false, the first watch waits for the timer. */
	watch(refreshNow = true): () => void {
		this.watchers++;
		if (this.watchers === 1) {
			if (refreshNow) this.refresh();
			this.timer = setInterval(this.pollIfVisible, this.intervalMs);
			document.addEventListener('visibilitychange', this.pollIfVisible);
		}
		let stopped = false;
		return () => {
			if (stopped) return;
			stopped = true;
			this.watchers--;
			if (this.watchers > 0) return;
			if (this.timer != null) clearInterval(this.timer);
			this.timer = null;
			document.removeEventListener('visibilitychange', this.pollIfVisible);
		};
	}

	private readonly pollIfVisible = (): void => {
		if (document.visibilityState === 'visible') this.refresh();
	};
}
