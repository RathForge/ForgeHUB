// SPDX-License-Identifier: AGPL-3.0-or-later

import {type ForgeFailure, fetchProject, forgeFailureOf} from '@app/features/forge/projects/ProjectCommands';
import ProjectsStore from '@app/features/forge/projects/ProjectsStore';
import type {Permission, ProjectDetail} from '@app/features/forge/projects/ProjectTypes';
import type {LoadState} from '@app/features/forge/staff/StaffHelpers';
import {VisiblePoller} from '@app/features/forge/staff/StaffPolling';
import {Logger} from '@app/features/platform/utils/AppLogger';
import {makeAutoObservable, runInAction} from 'mobx';

const logger = new Logger('ForgeProject');

const POLL_MS = 60_000;

/** The open project's settings (stages, areas, game servers, roles) and what the person may do in it. */
class ProjectStore {
	slug: string | null = null;
	state: LoadState = 'idle';
	detail: ProjectDetail | null = null;
	failure: ForgeFailure | null = null;

	private readonly poller = new VisiblePoller(() => void this.refresh(), POLL_MS);
	private sequence = 0;

	constructor() {
		makeAutoObservable<ProjectStore, 'poller' | 'sequence'>(this, {poller: false, sequence: false}, {autoBind: true});
	}

	/** The person's permissions here: the loaded project's, or the projects list's until it loads. */
	get permissions(): ReadonlyArray<Permission> {
		if (this.detail) return this.detail.project.my_permissions;
		return (this.slug && ProjectsStore.summary(this.slug)?.my_permissions) || [];
	}

	private open(slug: string): void {
		if (this.slug === slug) return;
		this.slug = slug;
		this.detail = null;
		this.failure = null;
		this.state = 'idle';
		this.sequence++;
	}

	async refresh(): Promise<void> {
		const slug = this.slug;
		if (!slug) return;
		const sequence = ++this.sequence;
		if (!this.detail) this.state = 'loading';
		try {
			const detail = await fetchProject(slug);
			if (sequence !== this.sequence) return;
			this.apply(detail);
		} catch (error) {
			if (sequence !== this.sequence) return;
			logger.warn('Project refresh failed', error);
			runInAction(() => {
				this.failure = forgeFailureOf(error);
				if (!this.detail) this.state = 'error';
			});
		}
	}

	/** Takes a fresh copy of the project, from a load or from a change that answers with it. */
	apply(detail: ProjectDetail): void {
		if (detail.project.slug !== this.slug && detail.project.id !== this.detail?.project.id) return;
		this.slug = detail.project.slug;
		this.detail = detail;
		this.failure = null;
		this.state = 'ready';
		const {created_at: _createdAt, ...summary} = detail.project;
		ProjectsStore.upsert(summary);
	}

	/** Opens a project and refreshes it while the page is visible; returns the matching stop. */
	watch(slug: string): () => void {
		this.open(slug);
		const stop = this.poller.watch();
		// Another view already watching kept the timer: load the newly opened project now.
		if (this.state === 'idle') void this.refresh();
		return stop;
	}
}

const projectStore = new ProjectStore();

export default projectStore;
