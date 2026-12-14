// SPDX-License-Identifier: AGPL-3.0-or-later

import {ForgeBoard} from '@app/features/forge/board/ForgeBoard';
import {openForgeView} from '@app/features/forge/components/ForgeNavigation';
import {DocsPage} from '@app/features/forge/docs/DocsPage';
import {DOCS_TEXT} from '@app/features/forge/docs/DocsText';
import type {ForgeView, SettingsTab} from '@app/features/forge/projects/ProjectHelpers';
import {ColorDot, ForgeError, ForgeLoading} from '@app/features/forge/projects/ProjectParts';
import ProjectStore from '@app/features/forge/projects/ProjectStore';
import styles from '@app/features/forge/projects/Projects.module.css';
import ProjectsStore from '@app/features/forge/projects/ProjectsStore';
import {NAV_TEXT, PROJECT_TEXT} from '@app/features/forge/projects/ProjectText';
import {ProjectSettings} from '@app/features/forge/projects/settings/ProjectSettings';
import {Button} from '@app/features/ui/button/Button';
import MobileLayout from '@app/features/ui/state/MobileLayout';
import {useLingui} from '@lingui/react/macro';
import {ArrowLeftIcon, FilesIcon, GearIcon, KanbanIcon} from '@phosphor-icons/react';
import {clsx} from 'clsx';
import {observer} from 'mobx-react-lite';
import type React from 'react';
import {useEffect} from 'react';

/** What a project's page shows under its header: the board, its docs (and the open page), or its settings. */
export type ProjectSection =
	| {kind: 'board'}
	| {kind: 'docs'; page: string | null}
	| {kind: 'settings'; tab: SettingsTab};

const ProjectHeader = observer(function ProjectHeader({
	slug,
	section,
}: {
	slug: string;
	section: ProjectSection['kind'];
}) {
	const {i18n} = useLingui();
	const project = ProjectStore.detail?.project ?? ProjectsStore.summary(slug);
	if (!project) return null;
	const tabs: Array<{id: ProjectSection['kind']; label: string; icon: React.ReactNode; view: ForgeView}> = [
		{
			id: 'board',
			label: i18n._(PROJECT_TEXT.board),
			icon: <KanbanIcon size={16} data-flx="forge.projects.project-page.project-header.kanban-icon" />,
			view: {kind: 'project', slug},
		},
		{
			id: 'docs',
			label: i18n._(DOCS_TEXT.tab),
			icon: <FilesIcon size={16} data-flx="forge.projects.project-page.project-header.files-icon" />,
			view: {kind: 'docs', slug, page: null},
		},
		{
			id: 'settings',
			label: i18n._(PROJECT_TEXT.settings),
			icon: <GearIcon size={16} data-flx="forge.projects.project-page.project-header.gear-icon" />,
			view: {kind: 'settings', slug, tab: 'general'},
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
						className={clsx(styles.viewTab, tab.id === section && styles.viewTabSelected)}
						aria-current={tab.id === section ? 'page' : undefined}
						onClick={() => openForgeView(tab.view)}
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

/** /channels/@forge/p/:slug (the board), /channels/@forge/p/:slug/docs[/:page] and /channels/@forge/p/:slug/settings/:tab. */
export const ProjectPage = observer(function ProjectPage({slug, section}: {slug: string; section: ProjectSection}) {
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
			<ProjectHeader slug={slug} section={section.kind} data-flx="forge.projects.project-page.project-header" />
			{section.kind === 'board' && <ForgeBoard slug={slug} data-flx="forge.projects.project-page.forge-board" />}
			{section.kind === 'docs' && (
				<DocsPage slug={slug} pageId={section.page} data-flx="forge.projects.project-page.docs-page" />
			)}
			{section.kind === 'settings' && ready && (
				<ProjectSettings slug={slug} tab={section.tab} data-flx="forge.projects.project-page.project-settings" />
			)}
			{section.kind === 'settings' && !ready && (
				<ForgeLoading label={PROJECT_TEXT.loading} data-flx="forge.projects.project-page.forge-loading--2" />
			)}
		</div>
	);
});
