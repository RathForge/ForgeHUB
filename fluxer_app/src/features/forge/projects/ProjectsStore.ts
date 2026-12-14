// SPDX-License-Identifier: AGPL-3.0-or-later

import {type ForgeFailure, fetchProjects, forgeFailureOf} from '@app/features/forge/projects/ProjectCommands';
import {isProjectsUnavailable} from '@app/features/forge/projects/ProjectPlace';
import type {Person, ProjectSummary} from '@app/features/forge/projects/ProjectTypes';
import type {LoadState} from '@app/features/forge/staff/StaffHelpers';
import {VisiblePoller} from '@app/features/forge/staff/StaffPolling';
import {Logger} from '@app/features/platform/utils/AppLogger';
import {makeAutoObservable, runInAction} from 'mobx';

const logger = new Logger('ForgeProjects');

const POLL_MS = 60_000;

/**
 * The projects the signed-in person can see, for the Forge sidebar, every project view's permissions and the
 * projects a server's sidebar shows (by their guild_id).
 */
class ProjectsStore {
	state: LoadState = 'idle';
	me: Person | null = null;
	forgeAdmin = false;
	projects: Array<ProjectSummary> = [];
	failure: ForgeFailure | null = null;

	private readonly poller = new VisiblePoller(() => this.poll(), POLL_MS);
	private sequence = 0;
	/** When the last answer (or failure) came, in ms; 0 before the first. */
	private answeredAt = 0;
	/** How many Forge tab views are watching (against a server's sidebar, which watches in the background). */
	private foreground = 0;

	constructor() {
		makeAutoObservable<ProjectsStore, 'poller' | 'sequence' | 'answeredAt' | 'foreground'>(
			this,
			{poller: false, sequence: false, answeredAt: false, foreground: false},
			{autoBind: true},
		);
	}

	/** This instance has no projects (the bridge isn't set up for them): nothing to show outside the Forge tab. */
	get unavailable(): boolean {
		return this.state !== 'ready' && isProjectsUnavailable(this.failure);
	}

	get meId(): string | null {
		return this.me?.id ?? null;
	}

	get sorted(): Array<ProjectSummary> {
		return [...this.projects].sort((a, b) => a.name.localeCompare(b.name));
	}

	summary(slug: string): ProjectSummary | null {
		return this.projects.find((project) => project.slug === slug) ?? null;
	}

	async refresh(): Promise<void> {
		const sequence = ++this.sequence;
		if (this.state !== 'ready') this.state = 'loading';
		try {
			const response = await fetchProjects();
			if (sequence !== this.sequence) return;
			runInAction(() => {
				this.answeredAt = Date.now();
				this.me = response.me;
				this.forgeAdmin = response.forge_admin;
				this.projects = response.projects;
				this.failure = null;
				this.state = 'ready';
			});
		} catch (error) {
			if (sequence !== this.sequence) return;
			logger.warn('Projects refresh failed', error);
			runInAction(() => {
				this.answeredAt = Date.now();
				this.failure = forgeFailureOf(error);
				if (this.state !== 'ready') this.state = 'error';
			});
		}
	}

	/** Puts a project the person just created, joined or changed into the list (by id, so a new slug replaces the old). */
	upsert(project: ProjectSummary): void {
		const index = this.projects.findIndex((candidate) => candidate.id === project.id);
		if (index >= 0) this.projects[index] = project;
		else this.projects.push(project);
	}

	/** After leaving a project. */
	remove(slug: string): void {
		this.projects = this.projects.filter((project) => project.slug !== slug);
	}

	/** For the Forge tab: refreshes now, then polls while the page is visible; returns the matching stop. */
	watch(): () => void {
		this.foreground++;
		// Asked now even when a server's sidebar already keeps the timer running.
		const stop = this.poller.watch(false);
		if (this.foreground === 1) void this.refresh();
		let stopped = false;
		return () => {
			if (stopped) return;
			stopped = true;
			this.foreground--;
			stop();
		};
	}

	/**
	 * For a server's sidebar, mounted again on every server the person opens: loads the list the first time, or when
	 * its last answer is older than a poll, then polls with the Forge tab's timer. Moving between servers asks nothing.
	 */
	watchInBackground(): () => void {
		const stop = this.poller.watch(false);
		const stale = Date.now() - this.answeredAt >= POLL_MS;
		if (this.state === 'idle' || (this.state !== 'loading' && stale && !this.unavailable)) void this.refresh();
		return stop;
	}

	/** A poll asks again, except outside the Forge tab on an instance without projects. */
	private poll(): void {
		if (this.foreground === 0 && this.unavailable) return;
		void this.refresh();
	}
}

const projectsStore = new ProjectsStore();

export default projectsStore;
