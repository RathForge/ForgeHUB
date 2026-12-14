// SPDX-License-Identifier: AGPL-3.0-or-later

import {openForgeView} from '@app/features/forge/components/ForgeNavigation';
import {can, type PermissionSet, SETTINGS_TABS, type SettingsTab} from '@app/features/forge/projects/ProjectHelpers';
import ProjectStore from '@app/features/forge/projects/ProjectStore';
import {ActivityTab} from '@app/features/forge/projects/settings/ActivityTab';
import {BoardTab} from '@app/features/forge/projects/settings/BoardTab';
import {GeneralTab} from '@app/features/forge/projects/settings/GeneralTab';
import {InvitesTab} from '@app/features/forge/projects/settings/InvitesTab';
import {MembersTab} from '@app/features/forge/projects/settings/MembersTab';
import {RolesTab} from '@app/features/forge/projects/settings/RolesTab';
import styles from '@app/features/forge/projects/settings/Settings.module.css';
import {SETTINGS_TAB_TEXT, SETTINGS_TEXT} from '@app/features/forge/projects/settings/SettingsText';
import {useLingui} from '@lingui/react/macro';
import {clsx} from 'clsx';
import {observer} from 'mobx-react-lite';

/** Everyone in the project sees General, Board, Roles and Members (read only without the permission). */
function tabVisible(tab: SettingsTab, permissions: PermissionSet): boolean {
	if (tab === 'invites') return can(permissions, 'members.invite');
	if (tab === 'activity') return can(permissions, 'project.settings');
	return true;
}

export const ProjectSettings = observer(function ProjectSettings({slug, tab}: {slug: string; tab: SettingsTab}) {
	const {i18n} = useLingui();
	const detail = ProjectStore.detail;
	if (!detail) return null;
	const permissions = ProjectStore.permissions;
	const tabs = SETTINGS_TABS.filter((candidate) => tabVisible(candidate, permissions));
	const shown = tabs.includes(tab) ? tab : 'general';
	return (
		<div className={styles.settings} data-flx="forge.projects.settings.project-settings.settings">
			<nav
				className={styles.tabs}
				aria-label={i18n._(SETTINGS_TEXT.tabsLabel)}
				data-flx="forge.projects.settings.project-settings.tabs"
			>
				{tabs.map((candidate) => (
					<button
						key={candidate}
						type="button"
						className={clsx(styles.tabButton, candidate === shown && styles.tabButtonSelected)}
						aria-current={candidate === shown ? 'page' : undefined}
						onClick={() => openForgeView({kind: 'settings', slug, tab: candidate}, 'replace')}
						data-flx="forge.projects.settings.project-settings.tab-button.open-forge-view"
					>
						{i18n._(SETTINGS_TAB_TEXT[candidate])}
					</button>
				))}
			</nav>
			<div className={styles.body} data-flx="forge.projects.settings.project-settings.body">
				{shown === 'general' && (
					<GeneralTab
						key={detail.project.id}
						detail={detail}
						data-flx="forge.projects.settings.project-settings.general-tab"
					/>
				)}
				{shown === 'board' && (
					<BoardTab
						key={detail.project.id}
						detail={detail}
						data-flx="forge.projects.settings.project-settings.board-tab"
					/>
				)}
				{shown === 'roles' && (
					<RolesTab detail={detail} data-flx="forge.projects.settings.project-settings.roles-tab" />
				)}
				{shown === 'members' && (
					<MembersTab detail={detail} data-flx="forge.projects.settings.project-settings.members-tab" />
				)}
				{shown === 'invites' && (
					<InvitesTab detail={detail} data-flx="forge.projects.settings.project-settings.invites-tab" />
				)}
				{shown === 'activity' && (
					<ActivityTab slug={detail.project.slug} data-flx="forge.projects.settings.project-settings.activity-tab" />
				)}
			</div>
		</div>
	);
});
