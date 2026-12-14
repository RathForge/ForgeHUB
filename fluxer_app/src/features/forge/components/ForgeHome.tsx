// SPDX-License-Identifier: AGPL-3.0-or-later

import {openProject} from '@app/features/forge/components/ForgeNavigation';
import styles from '@app/features/forge/components/ForgePage.module.css';
import {StaffStatus} from '@app/features/forge/components/StaffStatus';
import {openNewProjectModal} from '@app/features/forge/projects/NewProjectModal';
import {ColorDot, ForgeError, ForgeLoading} from '@app/features/forge/projects/ProjectParts';
import ProjectsStore from '@app/features/forge/projects/ProjectsStore';
import {HOME_TEXT, NAV_TEXT} from '@app/features/forge/projects/ProjectText';
import {Button} from '@app/features/ui/button/Button';
import {useLingui} from '@lingui/react/macro';
import {PlusIcon} from '@phosphor-icons/react';
import {observer} from 'mobx-react-lite';
import type React from 'react';

const ProjectList = observer(function ProjectList() {
	const {i18n} = useLingui();
	if (ProjectsStore.state === 'idle' || ProjectsStore.state === 'loading') {
		return <ForgeLoading label={HOME_TEXT.loading} data-flx="forge.forge-home.project-list.forge-loading" />;
	}
	if (ProjectsStore.state === 'error') {
		return (
			<ForgeError
				title={HOME_TEXT.loadFailed}
				failure={ProjectsStore.failure}
				onRetry={() => void ProjectsStore.refresh()}
				data-flx="forge.forge-home.project-list.forge-error"
			/>
		);
	}
	if (ProjectsStore.projects.length === 0)
		return (
			<p className={styles.empty} data-flx="forge.forge-home.project-list.empty">
				{i18n._(HOME_TEXT.empty)}
			</p>
		);
	return (
		<ul className={styles.projects} data-flx="forge.forge-home.project-list.projects">
			{ProjectsStore.sorted.map((project) => (
				<li key={project.id} data-flx="forge.forge-home.project-list.li">
					<button
						type="button"
						className={styles.projectCard}
						style={{'--project-color': project.color} as React.CSSProperties}
						onClick={() => openProject(project.slug)}
						data-flx="forge.forge-home.project-list.project-card.open-project.button"
					>
						<span className={styles.projectName} data-flx="forge.forge-home.project-list.project-name">
							<ColorDot color={project.color} data-flx="forge.forge-home.project-list.color-dot" />
							<bdi data-flx="forge.forge-home.project-list.bdi">{project.name}</bdi>
						</span>
						<span className={styles.projectMeta} data-flx="forge.forge-home.project-list.project-meta">
							<span className={styles.key} data-flx="forge.forge-home.project-list.key">
								{project.key}
							</span>
							<span data-flx="forge.forge-home.project-list.span">
								{i18n._(HOME_TEXT.members, {count: project.members})}
							</span>
						</span>
					</button>
				</li>
			))}
		</ul>
	);
});

/** /channels/@forge: the person's projects, and their access to the staff tools. */
export const ForgeHome = observer(function ForgeHome() {
	const {i18n} = useLingui();
	return (
		<div className={styles.home} data-flx="forge.forge-home.home">
			<div className={styles.homeBar} data-flx="forge.forge-home.home-bar">
				<h2 className={styles.homeTitle} data-flx="forge.forge-home.home-title">
					{i18n._(HOME_TEXT.title)}
				</h2>
				{ProjectsStore.forgeAdmin && (
					<Button
						variant="primary"
						small
						leftIcon={<PlusIcon size={16} weight="bold" data-flx="forge.forge-home.plus-icon" />}
						onClick={openNewProjectModal}
						data-flx="forge.forge-home.button.open-new-project-modal"
					>
						{i18n._(NAV_TEXT.newProject)}
					</Button>
				)}
			</div>
			<p className={styles.intro} data-flx="forge.forge-home.intro">
				{i18n._(HOME_TEXT.intro)}
			</p>
			<ProjectList data-flx="forge.forge-home.project-list" />
			<h2 className={styles.homeTitle} data-flx="forge.forge-home.home-title--2">
				{i18n._(HOME_TEXT.staffTitle)}
			</h2>
			<StaffStatus data-flx="forge.forge-home.staff-status" />
		</div>
	);
});
