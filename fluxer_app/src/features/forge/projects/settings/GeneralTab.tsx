// SPDX-License-Identifier: AGPL-3.0-or-later

import {openForgeView} from '@app/features/forge/components/ForgeNavigation';
import {updateProject} from '@app/features/forge/projects/ProjectCommands';
import {
	ProjectFieldsForm,
	projectDraft,
	projectFieldsOf,
	projectProblemText,
} from '@app/features/forge/projects/ProjectForm';
import {can, type ProjectFields, validateProjectFields} from '@app/features/forge/projects/ProjectHelpers';
import ProjectStore from '@app/features/forge/projects/ProjectStore';
import type {ProjectDetail} from '@app/features/forge/projects/ProjectTypes';
import {ServerSection} from '@app/features/forge/projects/settings/ServerSection';
import styles from '@app/features/forge/projects/settings/Settings.module.css';
import {ErrorText, ReadOnlyNote, useAction} from '@app/features/forge/projects/settings/SettingsParts';
import {SETTINGS_TEXT} from '@app/features/forge/projects/settings/SettingsText';
import {Button} from '@app/features/ui/button/Button';
import {useLingui} from '@lingui/react/macro';
import {observer} from 'mobx-react-lite';
import type React from 'react';
import {useState} from 'react';

function fieldsOfDetail(detail: ProjectDetail): ProjectFields {
	const {name, slug, key, color} = detail.project;
	return {name, slug, key, color, servers: detail.servers.map((server) => ({...server}))};
}

/** Only what changed, so a save never touches the rest. */
function projectChanges(before: ProjectFields, after: ProjectFields): Partial<ProjectFields> {
	const changes: Partial<ProjectFields> = {};
	for (const field of ['name', 'slug', 'key', 'color'] as const) {
		if (before[field] !== after[field]) changes[field] = after[field];
	}
	if (JSON.stringify(before.servers) !== JSON.stringify(after.servers)) changes.servers = after.servers;
	return changes;
}

export const GeneralTab = observer(function GeneralTab({detail}: {detail: ProjectDetail}) {
	const {i18n} = useLingui();
	const readOnly = !can(detail.project.my_permissions, 'project.settings');
	const [draft, setDraft] = useState(() => projectDraft(fieldsOfDetail(detail), false));
	const [saved, setSaved] = useState(false);
	const {busy, error, setError, run} = useAction();
	const save = async (event: React.FormEvent) => {
		event.preventDefault();
		const fields = projectFieldsOf(draft);
		const problem = validateProjectFields(fields);
		if (problem) return setError(projectProblemText(i18n, problem));
		const changes = projectChanges(fieldsOfDetail(detail), fields);
		if (Object.keys(changes).length === 0) return setSaved(true);
		const slug = detail.project.slug;
		await run('save', async () => {
			const updated = await updateProject(slug, changes);
			ProjectStore.apply(updated);
			setSaved(true);
			if (updated.project.slug !== slug) {
				openForgeView({kind: 'settings', slug: updated.project.slug, tab: 'general'}, 'replace');
			}
		});
	};
	return (
		<div className={styles.tab} data-flx="forge.projects.settings.general-tab.tab">
			<form className={styles.tab} onSubmit={save} noValidate data-flx="forge.projects.settings.general-tab.tab.save">
				{readOnly && <ReadOnlyNote data-flx="forge.projects.settings.general-tab.read-only-note" />}
				<ProjectFieldsForm
					draft={draft}
					onChange={(update) => {
						setSaved(false);
						setDraft(update);
					}}
					readOnly={readOnly}
					slugNote={i18n._(SETTINGS_TEXT.slugNote)}
					data-flx="forge.projects.settings.general-tab.project-fields-form.set-saved"
				/>
				<ErrorText error={error} data-flx="forge.projects.settings.general-tab.error-text" />
				{!readOnly && (
					<div className={styles.actions} data-flx="forge.projects.settings.general-tab.actions">
						<Button
							variant="primary"
							type="submit"
							submitting={busy === 'save'}
							data-flx="forge.projects.settings.general-tab.button.submit"
						>
							{i18n._(SETTINGS_TEXT.save)}
						</Button>
						{saved && (
							<span className={styles.muted} data-flx="forge.projects.settings.general-tab.muted">
								{i18n._(SETTINGS_TEXT.saved)}
							</span>
						)}
					</div>
				)}
			</form>
			<ServerSection detail={detail} data-flx="forge.projects.settings.general-tab.server-section" />
		</div>
	);
});
