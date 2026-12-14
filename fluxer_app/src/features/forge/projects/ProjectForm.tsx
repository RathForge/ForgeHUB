// SPDX-License-Identifier: AGPL-3.0-or-later

import {
	cleanProjectFields,
	colorToNumber,
	keyFromName,
	numberToColor,
	PROJECT_LIMITS,
	type ProjectFields,
	type ProjectProblem,
	slugFromName,
} from '@app/features/forge/projects/ProjectHelpers';
import styles from '@app/features/forge/projects/Projects.module.css';
import {NEW_PROJECT_TEXT} from '@app/features/forge/projects/ProjectText';
import type {GameServer} from '@app/features/forge/projects/ProjectTypes';
import {Button} from '@app/features/ui/button/Button';
import {ColorPickerField} from '@app/features/ui/components/form/ColorPickerField';
import {Input} from '@app/features/ui/components/form/FormInput';
import type {I18n} from '@lingui/core';
import {useLingui} from '@lingui/react/macro';
import {PlusIcon, TrashIcon} from '@phosphor-icons/react';

type ServerRow = GameServer & {key: number};

let nextRow = 1;

/** The new project dialog's and General settings' fields, as typed. */
export interface ProjectDraft {
	name: string;
	slug: string;
	key: string;
	color: string;
	servers: Array<ServerRow>;
	/** Until the person edits them, the address name and the card key follow the name. */
	follow: boolean;
}

export function projectDraft(fields: ProjectFields, follow: boolean): ProjectDraft {
	return {...fields, servers: fields.servers.map((server) => ({...server, key: nextRow++})), follow};
}

export function projectFieldsOf(draft: ProjectDraft): ProjectFields {
	return cleanProjectFields({
		name: draft.name,
		slug: draft.slug,
		key: draft.key,
		color: draft.color,
		servers: draft.servers.map(({code, name}) => ({code, name})),
	});
}

export function projectProblemText(i18n: I18n, problem: ProjectProblem): string {
	switch (problem) {
		case 'name_missing':
			return i18n._(NEW_PROJECT_TEXT.nameMissing);
		case 'slug_invalid':
			return i18n._(NEW_PROJECT_TEXT.slugInvalid);
		case 'key_invalid':
			return i18n._(NEW_PROJECT_TEXT.keyInvalid);
		case 'server_code_invalid':
			return i18n._(NEW_PROJECT_TEXT.serverCodeInvalid);
		case 'server_repeated':
			return i18n._(NEW_PROJECT_TEXT.serverRepeated);
	}
}

export function ProjectFieldsForm({
	draft,
	onChange,
	readOnly = false,
	slugNote,
}: {
	draft: ProjectDraft;
	onChange: (update: (draft: ProjectDraft) => ProjectDraft) => void;
	readOnly?: boolean;
	slugNote?: string;
}) {
	const {i18n} = useLingui();
	const updateServer = (key: number, change: Partial<GameServer>) =>
		onChange((d) => ({...d, servers: d.servers.map((row) => (row.key === key ? {...row, ...change} : row))}));
	return (
		<div className={styles.formGrid} data-flx="forge.projects.project-form.project-fields-form.form-grid">
			<Input
				label={i18n._(NEW_PROJECT_TEXT.name)}
				value={draft.name}
				maxLength={PROJECT_LIMITS.name}
				disabled={readOnly}
				onChange={(event) => {
					const name = event.target.value;
					onChange((d) => (d.follow ? {...d, name, slug: slugFromName(name), key: keyFromName(name)} : {...d, name}));
				}}
				data-flx="forge.projects.project-form.project-fields-form.input.change"
			/>
			<ColorPickerField
				label={i18n._(NEW_PROJECT_TEXT.color)}
				value={colorToNumber(draft.color)}
				disabled={readOnly}
				onChange={(value) => onChange((d) => ({...d, color: numberToColor(value)}))}
				data-flx="forge.projects.project-form.project-fields-form.color-picker-field.change"
			/>
			<Input
				label={i18n._(NEW_PROJECT_TEXT.slug)}
				value={draft.slug}
				maxLength={PROJECT_LIMITS.slug}
				disabled={readOnly}
				footer={
					<span className={styles.hint} data-flx="forge.projects.project-form.project-fields-form.hint">
						{slugNote ?? i18n._(NEW_PROJECT_TEXT.slugHint)}
					</span>
				}
				onChange={(event) => onChange((d) => ({...d, slug: event.target.value.toLowerCase(), follow: false}))}
				data-flx="forge.projects.project-form.project-fields-form.input.change--2"
			/>
			<Input
				label={i18n._(NEW_PROJECT_TEXT.key)}
				value={draft.key}
				maxLength={PROJECT_LIMITS.key}
				disabled={readOnly}
				footer={
					<span className={styles.hint} data-flx="forge.projects.project-form.project-fields-form.hint--2">
						{i18n._(NEW_PROJECT_TEXT.keyHint, {example: `${draft.key.trim().toUpperCase() || 'CRXBRA'}-12`})}
					</span>
				}
				onChange={(event) => onChange((d) => ({...d, key: event.target.value.toUpperCase(), follow: false}))}
				data-flx="forge.projects.project-form.project-fields-form.input.change--3"
			/>
			<section className={styles.formWide} data-flx="forge.projects.project-form.project-fields-form.form-wide">
				<h3 className={styles.sectionTitle} data-flx="forge.projects.project-form.project-fields-form.section-title">
					{i18n._(NEW_PROJECT_TEXT.servers)}
				</h3>
				<p className={styles.hint} data-flx="forge.projects.project-form.project-fields-form.hint--3">
					{i18n._(NEW_PROJECT_TEXT.serversHint)}
				</p>
				{draft.servers.map((server) => (
					<div key={server.key} className={styles.row} data-flx="forge.projects.project-form.project-fields-form.row">
						<div className={styles.codeField} data-flx="forge.projects.project-form.project-fields-form.code-field">
							<Input
								value={server.code}
								maxLength={PROJECT_LIMITS.serverCode}
								placeholder={i18n._(NEW_PROJECT_TEXT.serverCode)}
								aria-label={i18n._(NEW_PROJECT_TEXT.serverCode)}
								disabled={readOnly}
								onChange={(event) => updateServer(server.key, {code: event.target.value.toUpperCase()})}
								data-flx="forge.projects.project-form.project-fields-form.input.update-server"
							/>
						</div>
						<div className={styles.rowGrow} data-flx="forge.projects.project-form.project-fields-form.row-grow">
							<Input
								value={server.name}
								maxLength={PROJECT_LIMITS.serverName}
								placeholder={i18n._(NEW_PROJECT_TEXT.serverName)}
								aria-label={i18n._(NEW_PROJECT_TEXT.serverName)}
								disabled={readOnly}
								onChange={(event) => updateServer(server.key, {name: event.target.value})}
								data-flx="forge.projects.project-form.project-fields-form.input.update-server--2"
							/>
						</div>
						{!readOnly && (
							<Button
								variant="ghost"
								small
								square
								icon={<TrashIcon size={16} data-flx="forge.projects.project-form.project-fields-form.trash-icon" />}
								aria-label={i18n._(NEW_PROJECT_TEXT.removeServer)}
								onClick={() => onChange((d) => ({...d, servers: d.servers.filter((row) => row.key !== server.key)}))}
								data-flx="forge.projects.project-form.project-fields-form.button.change"
							/>
						)}
					</div>
				))}
				{!readOnly && (
					<div data-flx="forge.projects.project-form.project-fields-form.div">
						<Button
							variant="secondary"
							small
							leftIcon={<PlusIcon size={14} data-flx="forge.projects.project-form.project-fields-form.plus-icon" />}
							disabled={draft.servers.length >= PROJECT_LIMITS.servers}
							onClick={() => onChange((d) => ({...d, servers: [...d.servers, {code: '', name: '', key: nextRow++}]}))}
							data-flx="forge.projects.project-form.project-fields-form.button.change--2"
						>
							{i18n._(NEW_PROJECT_TEXT.addServer)}
						</Button>
					</div>
				)}
			</section>
		</div>
	);
}
