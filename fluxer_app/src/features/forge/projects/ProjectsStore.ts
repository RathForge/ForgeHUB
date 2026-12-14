// SPDX-License-Identifier: AGPL-3.0-or-later

import {type ForgeFailure, fetchProjects, forgeFailureOf} from '@app/features/forge/projects/ProjectCommands';
import type {Person, ProjectSummary} from '@app/features/forge/projects/ProjectTypes';
import type {LoadState} from '@app/features/forge/staff/StaffHelpers';
import {VisiblePoller} from '@app/features/forge/staff/StaffPolling';
import {Logger} from '@app/features/platform/utils/AppLogger';
import {makeAutoObservable, runInAction} from 'mobx';

const logger = new Logger('ForgeProjects');

const POLL_MS = 60_000;

/** The projects the signed-in person can see, for the Forge sidebar and every project view's permissions. */
class ProjectsStore {
	state: LoadState = 'idle';
	me: Person | null = null;
	forgeAdmin = false;
	projects: Array<ProjectSummary> = [];
	failure: ForgeFailure | null = null;

	private readonly poller = new VisiblePoller(() => void this.refresh(), POLL_MS);
	private sequence = 0;

	constructor() {
		makeAutoObservable<ProjectsStore, 'poller' | 'sequence'>(this, {poller: false, sequence: false}, {autoBind: true});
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

	/** Starts polling while the page is visible; returns the matching stop. */
	watch(): () => void {
		return this.poller.watch();
	}
}

const projectsStore = new ProjectsStore();

export default projectsStore;
