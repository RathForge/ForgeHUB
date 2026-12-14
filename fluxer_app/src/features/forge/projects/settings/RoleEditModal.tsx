// SPDX-License-Identifier: AGPL-3.0-or-later

import * as Modal from '@app/features/app/components/dialogs/Modal';
import {failureText} from '@app/features/forge/board/BoardText';
import {createRole, forgeFailureOf, updateRole} from '@app/features/forge/projects/ProjectCommands';
import {
	colorToNumber,
	DEFAULT_PROJECT_COLOR,
	numberToColor,
	PERMISSION_GROUPS,
	togglePermission,
} from '@app/features/forge/projects/ProjectHelpers';
import {ErrorLine} from '@app/features/forge/projects/ProjectParts';
import ProjectStore from '@app/features/forge/projects/ProjectStore';
import {PERMISSION_AREA_TEXT, PERMISSION_TEXT, PROJECT_TEXT} from '@app/features/forge/projects/ProjectText';
import type {Permission, Role} from '@app/features/forge/projects/ProjectTypes';
import styles from '@app/features/forge/projects/settings/Settings.module.css';
import {ROLES_TEXT} from '@app/features/forge/projects/settings/SettingsText';
import {CANCEL_DESCRIPTOR} from '@app/features/i18n/utils/CommonMessageDescriptors';
import {Button} from '@app/features/ui/button/Button';
import {Checkbox} from '@app/features/ui/checkbox/Checkbox';
import * as ModalCommands from '@app/features/ui/commands/ModalCommands';
import {modal} from '@app/features/ui/commands/ModalCommands';
import {ColorPickerField} from '@app/features/ui/components/form/ColorPickerField';
import {Input} from '@app/features/ui/components/form/FormInput';
import {useLingui} from '@lingui/react/macro';
import {observer} from 'mobx-react-lite';
import type React from 'react';
import {useState} from 'react';

const ROLE_NAME_MAX = 40;

/** Creates a role, or changes one; a permission the person doesn't hold can't be ticked or unticked. */
const RoleEditModal = observer(function RoleEditModal({slug, role}: {slug: string; role: Role | null}) {
	const {i18n} = useLingui();
	const held = ProjectStore.permissions;
	const [name, setName] = useState(role?.name ?? '');
	const [color, setColor] = useState(role?.color ?? DEFAULT_PROJECT_COLOR);
	const [permissions, setPermissions] = useState<Array<Permission>>(role?.permissions ?? ['project.view']);
	const [error, setError] = useState<string | null>(null);
	const [submitting, setSubmitting] = useState(false);
	const submit = async (event?: React.FormEvent) => {
		event?.preventDefault();
		const trimmed = name.trim();
		if (!trimmed) return setError(i18n._(ROLES_TEXT.nameMissing));
		setSubmitting(true);
		setError(null);
		try {
			const fields = {name: trimmed, color, permissions};
			const detail = role ? await updateRole(slug, role.id, fields) : await createRole(slug, fields);
			ProjectStore.apply(detail);
			ModalCommands.pop();
		} catch (failure) {
			setError(failureText(i18n, forgeFailureOf(failure), PROJECT_TEXT.failed));
			setSubmitting(false);
		}
	};
	return (
		<Modal.Root size="medium" centered data-flx="forge.projects.settings.role-edit-modal.modal-root">
			<form
				onSubmit={submit}
				noValidate
				style={{display: 'contents'}}
				data-flx="forge.projects.settings.role-edit-modal.form.submit"
			>
				<Modal.Header
					title={role ? `${i18n._(ROLES_TEXT.editTitle)} · ${role.name}` : i18n._(ROLES_TEXT.newTitle)}
					data-flx="forge.projects.settings.role-edit-modal.modal-header"
				/>
				<Modal.Content data-flx="forge.projects.settings.role-edit-modal.modal-content">
					<Modal.ContentLayout data-flx="forge.projects.settings.role-edit-modal.modal-content-layout">
						<div className={styles.formRow} data-flx="forge.projects.settings.role-edit-modal.form-row">
							<div className={styles.grow} data-flx="forge.projects.settings.role-edit-modal.grow">
								<Input
									label={i18n._(ROLES_TEXT.name)}
									value={name}
									maxLength={ROLE_NAME_MAX}
									autoFocus
									onChange={(event) => setName(event.target.value)}
									data-flx="forge.projects.settings.role-edit-modal.input.set-name"
								/>
							</div>
							<ColorPickerField
								label={i18n._(ROLES_TEXT.color)}
								value={colorToNumber(color)}
								onChange={(value) => setColor(numberToColor(value))}
								data-flx="forge.projects.settings.role-edit-modal.color-picker-field.set-color"
							/>
						</div>
						<h3 className={styles.sectionTitle} data-flx="forge.projects.settings.role-edit-modal.section-title">
							{i18n._(ROLES_TEXT.permissions)}
						</h3>
						{PERMISSION_GROUPS.map((group) => (
							<fieldset
								key={group.area}
								className={styles.permissionGroup}
								data-flx="forge.projects.settings.role-edit-modal.permission-group"
							>
								<legend className={styles.groupLegend} data-flx="forge.projects.settings.role-edit-modal.group-legend">
									{i18n._(PERMISSION_AREA_TEXT[group.area])}
								</legend>
								{group.area === 'docs' && (
									<p className={styles.muted} data-flx="forge.projects.settings.role-edit-modal.muted">
										{i18n._(ROLES_TEXT.docsNote)}
									</p>
								)}
								{group.permissions.map((permission) => {
									const allowed = held.includes(permission);
									const text = PERMISSION_TEXT[permission];
									return (
										<div
											key={permission}
											className={styles.permission}
											data-flx="forge.projects.settings.role-edit-modal.permission"
										>
											<Checkbox
												checked={permissions.includes(permission)}
												disabled={!allowed}
												onChange={() => setPermissions((list) => togglePermission(list, permission))}
												data-flx="forge.projects.settings.role-edit-modal.checkbox.set-permissions"
											>
												<span
													className={styles.permissionText}
													data-flx="forge.projects.settings.role-edit-modal.permission-text"
												>
													<span
														className={styles.permissionName}
														data-flx="forge.projects.settings.role-edit-modal.permission-name"
													>
														{i18n._(text.name)}
													</span>
													<span className={styles.muted} data-flx="forge.projects.settings.role-edit-modal.muted--2">
														{i18n._(text.description)}
													</span>
													{!allowed && (
														<span className={styles.muted} data-flx="forge.projects.settings.role-edit-modal.muted--3">
															{i18n._(ROLES_TEXT.notHeld)}
														</span>
													)}
												</span>
											</Checkbox>
										</div>
									);
								})}
							</fieldset>
						))}
						{error && <ErrorLine data-flx="forge.projects.settings.role-edit-modal.error-line">{error}</ErrorLine>}
					</Modal.ContentLayout>
				</Modal.Content>
				<Modal.Footer data-flx="forge.projects.settings.role-edit-modal.modal-footer">
					<Button
						variant="secondary"
						onClick={ModalCommands.pop}
						data-flx="forge.projects.settings.role-edit-modal.button.pop"
					>
						{i18n._(CANCEL_DESCRIPTOR)}
					</Button>
					<Button
						variant="primary"
						type="submit"
						submitting={submitting}
						data-flx="forge.projects.settings.role-edit-modal.button.submit"
					>
						{i18n._(ROLES_TEXT.save)}
					</Button>
				</Modal.Footer>
			</form>
		</Modal.Root>
	);
});

export function openRoleEditModal(slug: string, role: Role | null): void {
	ModalCommands.push(
		modal(() => (
			<RoleEditModal
				slug={slug}
				role={role}
				data-flx="forge.projects.settings.role-edit-modal.open-role-edit-modal.role-edit-modal"
			/>
		)),
	);
}
