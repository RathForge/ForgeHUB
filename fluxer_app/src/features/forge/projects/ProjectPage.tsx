// SPDX-License-Identifier: AGPL-3.0-or-later

import {ForgeBoard} from '@app/features/forge/board/ForgeBoard';
import {openForgeView} from '@app/features/forge/components/ForgeNavigation';
import type {SettingsTab} from '@app/features/forge/projects/ProjectHelpers';
import {ColorDot, ForgeError, ForgeLoading} from '@app/features/forge/projects/ProjectParts';
import ProjectStore from '@app/features/forge/projects/ProjectStore';
import styles from '@app/features/forge/projects/Projects.module.css';
import ProjectsStore from '@app/features/forge/projects/ProjectsStore';
import {NAV_TEXT, PROJECT_TEXT} from '@app/features/forge/projects/ProjectText';
import {ProjectSettings} from '@app/features/forge/projects/settings/ProjectSettings';
import {Button} from '@app/features/ui/button/Button';
import MobileLayout from '@app/features/ui/state/MobileLayout';
import {useLingui} from '@lingui/react/macro';
import {ArrowLeftIcon, GearIcon, KanbanIcon} from '@phosphor-icons/react';
import {clsx} from 'clsx';
import {observer} from 'mobx-react-lite';
import {useEffect} from 'react';

const ProjectHeader = observer(function ProjectHeader({slug, settings}: {slug: string; settings: boolean}) {
	const {i18n} = useLingui();
	const project = ProjectStore.detail?.project ?? ProjectsStore.summary(slug);
	if (!project) return null;
	const tabs = [
		{
			id: 'board',
			label: i18n._(PROJECT_TEXT.board),
			icon: <KanbanIcon size={16} data-flx="forge.projects.project-page.project-header.kanban-icon" />,
			selected: !settings,
		},
		{
			id: 'settings',
			label: i18n._(PROJECT_TEXT.settings),
			icon: <GearIcon size={16} data-flx="forge.projects.project-page.project-header.gear-icon" />,
			selected: settings,
		},
	];
	return (
		<header className={styles.projectHeader} data-flx="forge.projects.project-page.project-header.project-header">
			{MobileLayout.enabled && (
				<Button
					variant="ghost"
					small
					square
					icon={<ArrowLeftIcon size={18} data-flx="forge.projects.project-page.project-header.arrow-left-icon" />}
					aria-label={i18n._(NAV_TEXT.home)}
					onClick={() => openForgeView({kind: 'home'})}
					data-flx="forge.projects.project-page.project-header.button.open-forge-view"
				/>
			)}
			<h2 className={styles.projectTitle} data-flx="forge.projects.project-page.project-header.project-title">
				<ColorDot color={project.color} data-flx="forge.projects.project-page.project-header.color-dot" />
				<bdi data-flx="forge.projects.project-page.project-header.bdi">{project.name}</bdi>
				<span className={styles.key} data-flx="forge.projects.project-page.project-header.key">
					{project.key}
				</span>
			</h2>
			<nav
				className={styles.viewTabs}
				aria-label={i18n._(PROJECT_TEXT.viewsLabel)}
				data-flx="forge.projects.project-page.project-header.view-tabs"
			>
				{tabs.map((tab) => (
					<button
						key={tab.id}
						type="button"
						className={clsx(styles.viewTab, tab.selected && styles.viewTabSelected)}
						aria-current={tab.selected ? 'page' : undefined}
						onClick={() =>
							openForgeView(tab.id === 'board' ? {kind: 'project', slug} : {kind: 'settings', slug, tab: 'general'})
						}
						data-flx="forge.projects.project-page.project-header.view-tab.open-forge-view.button"
					>
						{tab.icon}
						<span data-flx="forge.projects.project-page.project-header.span">{tab.label}</span>
					</button>
				))}
			</nav>
		</header>
	);
});

/** /channels/@forge/p/:slug (the board) and /channels/@forge/p/:slug/settings/:tab. */
export const ProjectPage = observer(function ProjectPage({slug, tab}: {slug: string; tab: SettingsTab | null}) {
	useEffect(() => ProjectStore.watch(slug), [slug]);
	const ready = ProjectStore.slug === slug && ProjectStore.detail != null;
	if (!ready && ProjectStore.state === 'error') {
		return (
			<ForgeError
				title={PROJECT_TEXT.loadFailed}
				failure={ProjectStore.failure}
				onRetry={() => void ProjectStore.refresh()}
				data-flx="forge.projects.project-page.forge-error"
			/>
		);
	}
	if (!ready && !ProjectsStore.summary(slug))
		return <ForgeLoading label={PROJECT_TEXT.loading} data-flx="forge.projects.project-page.forge-loading" />;
	return (
		<div className={styles.projectPage} data-flx="forge.projects.project-page.project-page">
			<ProjectHeader slug={slug} settings={tab != null} data-flx="forge.projects.project-page.project-header" />
			{tab == null && <ForgeBoard slug={slug} data-flx="forge.projects.project-page.forge-board" />}
			{tab != null && ready && (
				<ProjectSettings slug={slug} tab={tab} data-flx="forge.projects.project-page.project-settings" />
			)}
			{tab != null && !ready && (
				<ForgeLoading label={PROJECT_TEXT.loading} data-flx="forge.projects.project-page.forge-loading--2" />
			)}
		</div>
	);
});
