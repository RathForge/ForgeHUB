// SPDX-License-Identifier: AGPL-3.0-or-later

import {openForgeView} from '@app/features/forge/components/ForgeNavigation';
import {
	type ForgeFailure,
	fetchMembers,
	forgeFailureOf,
	removeMember,
} from '@app/features/forge/projects/ProjectCommands';
import {can} from '@app/features/forge/projects/ProjectHelpers';
import {
	ForgeError,
	ForgeLoading,
	formatWhen,
	nameOf,
	PersonLabel,
	RoleChip,
} from '@app/features/forge/projects/ProjectParts';
import ProjectStore from '@app/features/forge/projects/ProjectStore';
import ProjectsStore from '@app/features/forge/projects/ProjectsStore';
import type {Member, ProjectDetail} from '@app/features/forge/projects/ProjectTypes';
import {openMemberRolesModal} from '@app/features/forge/projects/settings/MemberRolesModal';
import styles from '@app/features/forge/projects/settings/Settings.module.css';
import {
	ConfirmButton,
	ErrorText,
	SettingsSection,
	useAction,
} from '@app/features/forge/projects/settings/SettingsParts';
import {MEMBERS_TEXT, SETTINGS_TAB_TEXT, SETTINGS_TEXT} from '@app/features/forge/projects/settings/SettingsText';
import {Button} from '@app/features/ui/button/Button';
import {useLingui} from '@lingui/react/macro';
import {observer} from 'mobx-react-lite';
import {useCallback, useEffect, useRef, useState} from 'react';

/** The members and their roles; members.manage changes roles and removes people, and anyone can leave. */
export const MembersTab = observer(function MembersTab({detail}: {detail: ProjectDetail}) {
	const {i18n} = useLingui();
	const slug = detail.project.slug;
	const manage = can(detail.project.my_permissions, 'members.manage');
	const meId = ProjectsStore.meId;
	const [members, setMembers] = useState<Array<Member> | null>(null);
	const [failure, setFailure] = useState<ForgeFailure | null>(null);
	const {busy, error, run} = useAction();
	const mounted = useRef(true);
	useEffect(
		() => () => {
			mounted.current = false;
		},
		[],
	);
	const load = useCallback(async () => {
		setFailure(null);
		try {
			const loaded = await fetchMembers(slug);
			if (mounted.current) setMembers(loaded);
		} catch (loadError) {
			if (mounted.current) setFailure(forgeFailureOf(loadError));
		}
	}, [slug]);
	useEffect(() => {
		void load();
	}, [load]);

	if (!members) {
		return failure ? (
			<ForgeError
				title={MEMBERS_TEXT.loadFailed}
				failure={failure}
				onRetry={() => void load()}
				data-flx="forge.projects.settings.members-tab.forge-error"
			/>
		) : (
			<ForgeLoading label={MEMBERS_TEXT.loading} data-flx="forge.projects.settings.members-tab.forge-loading" />
		);
	}
	const roles = [...detail.roles].sort((a, b) => a.position - b.position);
	const roleById = new Map(roles.map((role) => [role.id, role]));
	const replace = (member: Member) => {
		setMembers((list) => list?.map((item) => (item.person.id === member.person.id ? member : item)) ?? list);
		void ProjectStore.refresh();
	};
	const remove = (member: Member) =>
		run(`remove:${member.person.id}`, async () => {
			await removeMember(slug, member.person.id);
			if (member.person.id === meId) {
				ProjectsStore.remove(slug);
				openForgeView({kind: 'home'}, 'replace');
				return;
			}
			setMembers((list) => list?.filter((item) => item.person.id !== member.person.id) ?? list);
			void ProjectStore.refresh();
		});
	return (
		<div className={styles.tab} data-flx="forge.projects.settings.members-tab.tab">
			<SettingsSection
				title={i18n._(SETTINGS_TAB_TEXT.members)}
				data-flx="forge.projects.settings.members-tab.settings-section"
			>
				<ul className={styles.list} data-flx="forge.projects.settings.members-tab.list">
					{members.map((member) => {
						const self = member.person.id === meId;
						return (
							<li
								key={member.person.id}
								className={styles.listRow}
								data-flx="forge.projects.settings.members-tab.list-row"
							>
								<div className={styles.grow} data-flx="forge.projects.settings.members-tab.grow">
									<PersonLabel
										person={member.person}
										suffix={self ? i18n._(SETTINGS_TEXT.you) : undefined}
										data-flx="forge.projects.settings.members-tab.person-label"
									/>
									<div className={styles.chips} data-flx="forge.projects.settings.members-tab.chips">
										{member.roles.length === 0 && (
											<span className={styles.muted} data-flx="forge.projects.settings.members-tab.muted">
												{i18n._(MEMBERS_TEXT.noRoles)}
											</span>
										)}
										{member.roles.map((id) => {
											const role = roleById.get(id);
											return role ? (
												<RoleChip
													key={id}
													name={role.name}
													color={role.color}
													data-flx="forge.projects.settings.members-tab.role-chip"
												/>
											) : null;
										})}
									</div>
									<p className={styles.rowDetail} data-flx="forge.projects.settings.members-tab.row-detail">
										{i18n._(MEMBERS_TEXT.joined, {date: formatWhen(member.joined_at, false)})}
									</p>
								</div>
								<span className={styles.rowButtons} data-flx="forge.projects.settings.members-tab.row-buttons">
									{manage && (
										<Button
											variant="secondary"
											small
											disabled={busy !== null}
											onClick={() => openMemberRolesModal(slug, member, roles, replace)}
											data-flx="forge.projects.settings.members-tab.button.open-member-roles-modal"
										>
											{i18n._(MEMBERS_TEXT.changeRoles)}
										</Button>
									)}
									{self ? (
										<ConfirmButton
											label={i18n._(MEMBERS_TEXT.leave)}
											question={i18n._(MEMBERS_TEXT.leaveConfirm)}
											busy={busy === `remove:${member.person.id}`}
											disabled={busy !== null}
											onConfirm={() => void remove(member)}
											data-flx="forge.projects.settings.members-tab.confirm-button"
										/>
									) : (
										manage && (
											<ConfirmButton
												label={i18n._(MEMBERS_TEXT.remove)}
												question={i18n._(MEMBERS_TEXT.removeConfirm, {name: nameOf(i18n, member.person)})}
												busy={busy === `remove:${member.person.id}`}
												disabled={busy !== null}
												onConfirm={() => void remove(member)}
												data-flx="forge.projects.settings.members-tab.confirm-button--2"
											/>
										)
									)}
								</span>
							</li>
						);
					})}
				</ul>
				<ErrorText error={error} data-flx="forge.projects.settings.members-tab.error-text" />
			</SettingsSection>
		</div>
	);
});
