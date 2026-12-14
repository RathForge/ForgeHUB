// SPDX-License-Identifier: AGPL-3.0-or-later

import * as Modal from '@app/features/app/components/dialogs/Modal';
import {failureText} from '@app/features/forge/board/BoardText';
import {forgeFailureOf, setMemberRoles} from '@app/features/forge/projects/ProjectCommands';
import {ColorDot, ErrorLine, nameOf} from '@app/features/forge/projects/ProjectParts';
import {PROJECT_TEXT} from '@app/features/forge/projects/ProjectText';
import type {Member, Role} from '@app/features/forge/projects/ProjectTypes';
import styles from '@app/features/forge/projects/settings/Settings.module.css';
import {MEMBERS_TEXT} from '@app/features/forge/projects/settings/SettingsText';
import {CANCEL_DESCRIPTOR} from '@app/features/i18n/utils/CommonMessageDescriptors';
import {Button} from '@app/features/ui/button/Button';
import {Checkbox} from '@app/features/ui/checkbox/Checkbox';
import * as ModalCommands from '@app/features/ui/commands/ModalCommands';
import {modal} from '@app/features/ui/commands/ModalCommands';
import {useLingui} from '@lingui/react/macro';
import {useState} from 'react';

function MemberRolesModal({
	slug,
	member,
	roles,
	onSaved,
}: {
	slug: string;
	member: Member;
	roles: Array<Role>;
	onSaved: (member: Member) => void;
}) {
	const {i18n} = useLingui();
	const [chosen, setChosen] = useState<Array<string>>(member.roles);
	const [error, setError] = useState<string | null>(null);
	const [submitting, setSubmitting] = useState(false);
	const save = async () => {
		setSubmitting(true);
		setError(null);
		try {
			const ordered = roles.map((role) => role.id).filter((id) => chosen.includes(id));
			onSaved(await setMemberRoles(slug, member.person.id, ordered));
			ModalCommands.pop();
		} catch (failure) {
			setError(failureText(i18n, forgeFailureOf(failure), PROJECT_TEXT.failed));
			setSubmitting(false);
		}
	};
	return (
		<Modal.Root size="small" centered data-flx="forge.projects.settings.member-roles-modal.modal-root">
			<Modal.Header
				title={i18n._(MEMBERS_TEXT.rolesTitle, {name: nameOf(i18n, member.person)})}
				data-flx="forge.projects.settings.member-roles-modal.modal-header"
			/>
			<Modal.Content data-flx="forge.projects.settings.member-roles-modal.modal-content">
				<Modal.ContentLayout data-flx="forge.projects.settings.member-roles-modal.modal-content-layout">
					{roles.map((role) => (
						<Checkbox
							key={role.id}
							checked={chosen.includes(role.id)}
							onChange={(checked) =>
								setChosen((list) => (checked ? [...list, role.id] : list.filter((id) => id !== role.id)))
							}
							data-flx="forge.projects.settings.member-roles-modal.checkbox.set-chosen"
						>
							<span className={styles.rowTitle} data-flx="forge.projects.settings.member-roles-modal.row-title">
								<ColorDot color={role.color} data-flx="forge.projects.settings.member-roles-modal.color-dot" />
								<bdi data-flx="forge.projects.settings.member-roles-modal.bdi">{role.name}</bdi>
							</span>
						</Checkbox>
					))}
					{error && <ErrorLine data-flx="forge.projects.settings.member-roles-modal.error-line">{error}</ErrorLine>}
				</Modal.ContentLayout>
			</Modal.Content>
			<Modal.Footer data-flx="forge.projects.settings.member-roles-modal.modal-footer">
				<Button
					variant="secondary"
					onClick={ModalCommands.pop}
					data-flx="forge.projects.settings.member-roles-modal.button.pop"
				>
					{i18n._(CANCEL_DESCRIPTOR)}
				</Button>
				<Button
					variant="primary"
					submitting={submitting}
					onClick={() => void save()}
					data-flx="forge.projects.settings.member-roles-modal.button"
				>
					{i18n._(MEMBERS_TEXT.saveRoles)}
				</Button>
			</Modal.Footer>
		</Modal.Root>
	);
}

export function openMemberRolesModal(
	slug: string,
	member: Member,
	roles: Array<Role>,
	onSaved: (member: Member) => void,
): void {
	ModalCommands.push(
		modal(() => (
			<MemberRolesModal
				slug={slug}
				member={member}
				roles={roles}
				onSaved={onSaved}
				data-flx="forge.projects.settings.member-roles-modal.open-member-roles-modal.member-roles-modal"
			/>
		)),
	);
}
