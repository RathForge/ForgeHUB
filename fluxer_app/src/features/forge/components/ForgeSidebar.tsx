// SPDX-License-Identifier: AGPL-3.0-or-later

import {openForgeView, useForgeView} from '@app/features/forge/components/ForgeNavigation';
import styles from '@app/features/forge/components/ForgePage.module.css';
import {DOCS_TEXT} from '@app/features/forge/docs/DocsText';
import {openMcpConnectModal} from '@app/features/forge/projects/McpConnectModal';
import {openNewProjectModal} from '@app/features/forge/projects/NewProjectModal';
import {type ForgeView, STAFF_SECTIONS, type StaffSection} from '@app/features/forge/projects/ProjectHelpers';
import {ColorDot} from '@app/features/forge/projects/ProjectParts';
import ProjectsStore from '@app/features/forge/projects/ProjectsStore';
import {NAV_TEXT, PROJECT_TEXT} from '@app/features/forge/projects/ProjectText';
import {staffViewAvailable} from '@app/features/forge/staff/StaffAccess';
import {STAFF_TEXT} from '@app/features/forge/staff/StaffText';
import {Tooltip} from '@app/features/ui/tooltip/Tooltip';
import type {MessageDescriptor} from '@lingui/core';
import {useLingui} from '@lingui/react/macro';
import {
	CheckSquareIcon,
	FilesIcon,
	HardDrivesIcon,
	HouseIcon,
	KanbanIcon,
	PlugsConnectedIcon,
	PlusIcon,
	TrayIcon,
	UsersThreeIcon,
} from '@phosphor-icons/react';
import {clsx} from 'clsx';
import {observer} from 'mobx-react-lite';
import type React from 'react';
import {Fragment} from 'react';

export const STAFF_LABELS: Record<StaffSection, MessageDescriptor> = {
	inbox: STAFF_TEXT.inbox,
	servers: STAFF_TEXT.servers,
	players: STAFF_TEXT.players,
};

const STAFF_ICONS: Record<StaffSection, React.ReactNode> = {
	inbox: <TrayIcon size={20} weight="duotone" data-flx="forge.forge-sidebar.tray-icon" />,
	servers: <HardDrivesIcon size={20} weight="duotone" data-flx="forge.forge-sidebar.hard-drives-icon" />,
	players: <UsersThreeIcon size={20} weight="duotone" data-flx="forge.forge-sidebar.users-three-icon" />,
};

export function availableStaffSections(): Array<StaffSection> {
	return STAFF_SECTIONS.filter((section) => staffViewAvailable(section));
}

function NavItem({
	selected,
	icon,
	label,
	onClick,
	sub = false,
}: {
	selected: boolean;
	icon: React.ReactNode;
	label: React.ReactNode;
	onClick: () => void;
	/** One of the open project's views, under it. */
	sub?: boolean;
}) {
	return (
		<button
			type="button"
			className={clsx(styles.navItem, sub && styles.navSubItem, selected && styles.navItemSelected)}
			aria-current={selected ? 'page' : undefined}
			onClick={onClick}
			data-flx="forge.forge-sidebar.nav-item.nav-item.click.button"
		>
			{icon}
			<span className={styles.navLabel} data-flx="forge.forge-sidebar.nav-item.nav-label">
				{label}
			</span>
		</button>
	);
}

function projectSelected(view: ForgeView, slug: string): boolean {
	return (view.kind === 'project' || view.kind === 'settings' || view.kind === 'docs') && view.slug === slug;
}

/**
 * Forge's sidebar: Projects and My tasks for every signed-in person (the bridge decides what they see), then the staff
 * tools each behind its staff panel permission.
 */
export const ForgeSidebar = observer(function ForgeSidebar() {
	const {i18n} = useLingui();
	const view = useForgeView();
	const staff = availableStaffSections();
	return (
		<nav className={styles.sidebar} aria-label={i18n._(NAV_TEXT.navLabel)} data-flx="forge.forge-sidebar.sidebar">
			<NavItem
				selected={view.kind === 'home'}
				icon={<HouseIcon size={20} weight="duotone" data-flx="forge.forge-sidebar.house-icon" />}
				label={i18n._(NAV_TEXT.home)}
				onClick={() => openForgeView({kind: 'home'})}
				data-flx="forge.forge-sidebar.nav-item.open-forge-view"
			/>
			<NavItem
				selected={view.kind === 'tasks'}
				icon={<CheckSquareIcon size={20} weight="duotone" data-flx="forge.forge-sidebar.check-square-icon" />}
				label={i18n._(NAV_TEXT.myTasks)}
				onClick={() => openForgeView({kind: 'tasks'})}
				data-flx="forge.forge-sidebar.nav-item.open-forge-view--2"
			/>
			<div className={styles.groupHeading} data-flx="forge.forge-sidebar.group-heading">
				<span data-flx="forge.forge-sidebar.span">{i18n._(NAV_TEXT.projects)}</span>
				{ProjectsStore.forgeAdmin && (
					<Tooltip text={i18n._(NAV_TEXT.newProject)} data-flx="forge.forge-sidebar.tooltip">
						<button
							type="button"
							className={styles.groupAction}
							aria-label={i18n._(NAV_TEXT.newProject)}
							onClick={openNewProjectModal}
							data-flx="forge.forge-sidebar.group-action.open-new-project-modal.button"
						>
							<PlusIcon size={16} weight="bold" data-flx="forge.forge-sidebar.plus-icon" />
						</button>
					</Tooltip>
				)}
			</div>
			{ProjectsStore.state === 'ready' && ProjectsStore.projects.length === 0 && (
				<p className={styles.groupEmpty} data-flx="forge.forge-sidebar.group-empty">
					{i18n._(NAV_TEXT.noProjects)}
				</p>
			)}
			{ProjectsStore.sorted.map((project) => {
				const open = projectSelected(view, project.slug);
				return (
					<Fragment key={project.id}>
						<NavItem
							selected={open && view.kind === 'settings'}
							icon={<ColorDot color={project.color} className={styles.navDot} data-flx="forge.forge-sidebar.nav-dot" />}
							label={<bdi data-flx="forge.forge-sidebar.bdi">{project.name}</bdi>}
							onClick={() => openForgeView({kind: 'project', slug: project.slug})}
							data-flx="forge.forge-sidebar.nav-item.open-forge-view--3"
						/>
						{open && (
							<>
								<NavItem
									sub
									selected={view.kind === 'project'}
									icon={<KanbanIcon size={18} data-flx="forge.forge-sidebar.kanban-icon" />}
									label={i18n._(PROJECT_TEXT.board)}
									onClick={() => openForgeView({kind: 'project', slug: project.slug})}
									data-flx="forge.forge-sidebar.nav-item.open-forge-view--5"
								/>
								<NavItem
									sub
									selected={view.kind === 'docs'}
									icon={<FilesIcon size={18} data-flx="forge.forge-sidebar.files-icon" />}
									label={i18n._(DOCS_TEXT.tab)}
									onClick={() => openForgeView({kind: 'docs', slug: project.slug, page: null})}
									data-flx="forge.forge-sidebar.nav-item.open-forge-view--6"
								/>
							</>
						)}
					</Fragment>
				);
			})}
			<NavItem
				selected={false}
				icon={<PlugsConnectedIcon size={20} weight="duotone" data-flx="forge.forge-sidebar.plugs-connected-icon" />}
				label={i18n._(NAV_TEXT.connectAi)}
				onClick={openMcpConnectModal}
				data-flx="forge.forge-sidebar.nav-item.open-mcp-connect-modal"
			/>
			{staff.length > 0 && (
				<>
					<div className={styles.groupHeading} data-flx="forge.forge-sidebar.group-heading--2">
						<span data-flx="forge.forge-sidebar.span--2">{i18n._(NAV_TEXT.staffTools)}</span>
					</div>
					{staff.map((section) => (
						<NavItem
							key={section}
							selected={view.kind === 'staff' && view.section === section}
							icon={STAFF_ICONS[section]}
							label={i18n._(STAFF_LABELS[section])}
							onClick={() => openForgeView({kind: 'staff', section})}
							data-flx="forge.forge-sidebar.nav-item.open-forge-view--4"
						/>
					))}
				</>
			)}
		</nav>
	);
});
