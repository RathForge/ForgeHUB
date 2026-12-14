// SPDX-License-Identifier: AGPL-3.0-or-later

import {deleteRole, updateRole} from '@app/features/forge/projects/ProjectCommands';
import {can} from '@app/features/forge/projects/ProjectHelpers';
import {ColorDot} from '@app/features/forge/projects/ProjectParts';
import ProjectStore from '@app/features/forge/projects/ProjectStore';
import {PERMISSION_TEXT} from '@app/features/forge/projects/ProjectText';
import type {ProjectDetail} from '@app/features/forge/projects/ProjectTypes';
import {openRoleEditModal} from '@app/features/forge/projects/settings/RoleEditModal';
import styles from '@app/features/forge/projects/settings/Settings.module.css';
import {
	ConfirmButton,
	ErrorText,
	ReadOnlyNote,
	SettingsSection,
	useAction,
} from '@app/features/forge/projects/settings/SettingsParts';
import {ROLES_TEXT, SETTINGS_TAB_TEXT, SETTINGS_TEXT} from '@app/features/forge/projects/settings/SettingsText';
import {Button} from '@app/features/ui/button/Button';
import {useLingui} from '@lingui/react/macro';
import {ArrowDownIcon, ArrowUpIcon, PlusIcon} from '@phosphor-icons/react';
import {observer} from 'mobx-react-lite';

/** The roles, first (position 0) to last; roles.manage changes them, never beyond the permissions the person holds. */
export const RolesTab = observer(function RolesTab({detail}: {detail: ProjectDetail}) {
	const {i18n} = useLingui();
	const slug = detail.project.slug;
	const readOnly = !can(detail.project.my_permissions, 'roles.manage');
	const roles = [...detail.roles].sort((a, b) => a.position - b.position);
	const {busy, error, run} = useAction();
	const apply = (work: () => Promise<ProjectDetail>) => async () => ProjectStore.apply(await work());
	return (
		<div className={styles.tab} data-flx="forge.projects.settings.roles-tab.tab">
			{readOnly && <ReadOnlyNote data-flx="forge.projects.settings.roles-tab.read-only-note" />}
			<SettingsSection
				title={i18n._(SETTINGS_TAB_TEXT.roles)}
				intro={i18n._(ROLES_TEXT.intro)}
				actions={
					!readOnly && (
						<Button
							variant="primary"
							small
							leftIcon={<PlusIcon size={14} data-flx="forge.projects.settings.roles-tab.plus-icon" />}
							onClick={() => openRoleEditModal(slug, null)}
							data-flx="forge.projects.settings.roles-tab.button.open-role-edit-modal"
						>
							{i18n._(ROLES_TEXT.newRole)}
						</Button>
					)
				}
				data-flx="forge.projects.settings.roles-tab.settings-section"
			>
				<ol className={styles.list} data-flx="forge.projects.settings.roles-tab.list">
					{roles.map((role, index) => (
						<li key={role.id} className={styles.listRow} data-flx="forge.projects.settings.roles-tab.list-row">
							<div className={styles.grow} data-flx="forge.projects.settings.roles-tab.grow">
								<div className={styles.rowTitle} data-flx="forge.projects.settings.roles-tab.row-title">
									<ColorDot color={role.color} data-flx="forge.projects.settings.roles-tab.color-dot" />
									<bdi data-flx="forge.projects.settings.roles-tab.bdi">{role.name}</bdi>
									<span className={styles.muted} data-flx="forge.projects.settings.roles-tab.muted">
										{i18n._(ROLES_TEXT.members, {count: role.members})}
									</span>
								</div>
								<p className={styles.rowDetail} data-flx="forge.projects.settings.roles-tab.row-detail">
									{role.permissions.map((permission) => i18n._(PERMISSION_TEXT[permission].name)).join(', ')}
								</p>
							</div>
							{!readOnly && (
								<span className={styles.rowButtons} data-flx="forge.projects.settings.roles-tab.row-buttons">
									<Button
										variant="ghost"
										small
										square
										icon={<ArrowUpIcon size={16} data-flx="forge.projects.settings.roles-tab.arrow-up-icon" />}
										aria-label={i18n._(SETTINGS_TEXT.moveUp)}
										disabled={index === 0 || busy !== null}
										onClick={() =>
											void run(
												`move:${role.id}`,
												apply(() => updateRole(slug, role.id, {position: roles[index - 1].position})),
											)
										}
										data-flx="forge.projects.settings.roles-tab.button"
									/>
									<Button
										variant="ghost"
										small
										square
										icon={<ArrowDownIcon size={16} data-flx="forge.projects.settings.roles-tab.arrow-down-icon" />}
										aria-label={i18n._(SETTINGS_TEXT.moveDown)}
										disabled={index === roles.length - 1 || busy !== null}
										onClick={() =>
											void run(
												`move:${role.id}`,
												apply(() => updateRole(slug, role.id, {position: roles[index + 1].position})),
											)
										}
										data-flx="forge.projects.settings.roles-tab.button--2"
									/>
									<Button
										variant="secondary"
										small
										onClick={() => openRoleEditModal(slug, role)}
										data-flx="forge.projects.settings.roles-tab.button.open-role-edit-modal--2"
									>
										{i18n._(ROLES_TEXT.edit)}
									</Button>
									<ConfirmButton
										label={i18n._(ROLES_TEXT.delete)}
										question={i18n._(ROLES_TEXT.deleteConfirm, {name: role.name})}
										busy={busy === `delete:${role.id}`}
										disabled={busy !== null}
										onConfirm={() =>
											void run(
												`delete:${role.id}`,
												apply(() => deleteRole(slug, role.id)),
											)
										}
										data-flx="forge.projects.settings.roles-tab.confirm-button"
									/>
								</span>
							)}
						</li>
					))}
				</ol>
				<ErrorText error={error} data-flx="forge.projects.settings.roles-tab.error-text" />
			</SettingsSection>
		</div>
	);
});
