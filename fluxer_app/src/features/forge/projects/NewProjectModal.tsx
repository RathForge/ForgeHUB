// SPDX-License-Identifier: AGPL-3.0-or-later

import * as Modal from '@app/features/app/components/dialogs/Modal';
import {failureText} from '@app/features/forge/board/BoardText';
import {openProject} from '@app/features/forge/components/ForgeNavigation';
import {createProject, forgeFailureOf} from '@app/features/forge/projects/ProjectCommands';
import {
	ProjectFieldsForm,
	projectDraft,
	projectFieldsOf,
	projectProblemText,
} from '@app/features/forge/projects/ProjectForm';
import {DEFAULT_PROJECT_COLOR, validateProjectFields} from '@app/features/forge/projects/ProjectHelpers';
import {ErrorLine} from '@app/features/forge/projects/ProjectParts';
import ProjectsStore from '@app/features/forge/projects/ProjectsStore';
import {NEW_PROJECT_TEXT, PROJECT_TEXT} from '@app/features/forge/projects/ProjectText';
import {CANCEL_DESCRIPTOR} from '@app/features/i18n/utils/CommonMessageDescriptors';
import {Button} from '@app/features/ui/button/Button';
import * as ModalCommands from '@app/features/ui/commands/ModalCommands';
import {modal} from '@app/features/ui/commands/ModalCommands';
import {useLingui} from '@lingui/react/macro';
import {observer} from 'mobx-react-lite';
import type React from 'react';
import {useState} from 'react';

const NewProjectModal = observer(function NewProjectModal() {
	const {i18n} = useLingui();
	const [draft, setDraft] = useState(() =>
		projectDraft({name: '', slug: '', key: '', color: DEFAULT_PROJECT_COLOR, servers: []}, true),
	);
	const [error, setError] = useState<string | null>(null);
	const [submitting, setSubmitting] = useState(false);
	const submit = async (event?: React.FormEvent) => {
		event?.preventDefault();
		if (submitting) return;
		const fields = projectFieldsOf(draft);
		const problem = validateProjectFields(fields);
		if (problem) return setError(projectProblemText(i18n, problem));
		setSubmitting(true);
		setError(null);
		try {
			const created = await createProject(fields);
			const {created_at: _createdAt, ...summary} = created.project;
			ProjectsStore.upsert(summary);
			ModalCommands.pop();
			openProject(created.project.slug);
		} catch (failure) {
			setError(failureText(i18n, forgeFailureOf(failure), PROJECT_TEXT.failed));
			setSubmitting(false);
		}
	};
	return (
		<Modal.Root size="medium" centered data-flx="forge.projects.new-project-modal.modal-root">
			<form
				onSubmit={submit}
				noValidate
				style={{display: 'contents'}}
				data-flx="forge.projects.new-project-modal.form.submit"
			>
				<Modal.Header title={i18n._(NEW_PROJECT_TEXT.title)} data-flx="forge.projects.new-project-modal.modal-header" />
				<Modal.Content data-flx="forge.projects.new-project-modal.modal-content">
					<Modal.ContentLayout data-flx="forge.projects.new-project-modal.modal-content-layout">
						<ProjectFieldsForm
							draft={draft}
							onChange={setDraft}
							data-flx="forge.projects.new-project-modal.project-fields-form.set-draft"
						/>
						{error && <ErrorLine data-flx="forge.projects.new-project-modal.error-line">{error}</ErrorLine>}
					</Modal.ContentLayout>
				</Modal.Content>
				<Modal.Footer data-flx="forge.projects.new-project-modal.modal-footer">
					<Button
						variant="secondary"
						onClick={ModalCommands.pop}
						data-flx="forge.projects.new-project-modal.button.pop"
					>
						{i18n._(CANCEL_DESCRIPTOR)}
					</Button>
					<Button
						variant="primary"
						type="submit"
						submitting={submitting}
						data-flx="forge.projects.new-project-modal.button.submit"
					>
						{i18n._(NEW_PROJECT_TEXT.create)}
					</Button>
				</Modal.Footer>
			</form>
		</Modal.Root>
	);
});

export function openNewProjectModal(): void {
	ModalCommands.push(
		modal(() => (
			<NewProjectModal data-flx="forge.projects.new-project-modal.open-new-project-modal.new-project-modal" />
		)),
	);
}
