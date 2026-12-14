// SPDX-License-Identifier: AGPL-3.0-or-later

import * as Modal from '@app/features/app/components/dialogs/Modal';
import {boardFailureOf, createArea} from '@app/features/forge/board/BoardCommands';
import BoardStore from '@app/features/forge/board/BoardStore';
import {AREA_TEXT, CARD_TEXT, failureText} from '@app/features/forge/board/BoardText';
import {BOARD_LIMITS} from '@app/features/forge/board/BoardTypes';
import {CANCEL_DESCRIPTOR} from '@app/features/i18n/utils/CommonMessageDescriptors';
import {Button} from '@app/features/ui/button/Button';
import * as ModalCommands from '@app/features/ui/commands/ModalCommands';
import {Input} from '@app/features/ui/components/form/FormInput';
import {useLingui} from '@lingui/react/macro';
import {observer} from 'mobx-react-lite';
import type React from 'react';
import {useState} from 'react';

export const AreaCreateModal = observer(function AreaCreateModal() {
	const {i18n} = useLingui();
	const [name, setName] = useState('');
	const [error, setError] = useState<string | null>(null);
	const [submitting, setSubmitting] = useState(false);
	const submit = async (event?: React.FormEvent) => {
		event?.preventDefault();
		const trimmed = name.trim();
		if (!trimmed) return setError(i18n._(AREA_TEXT.nameMissing));
		if (BoardStore.areas.some((area) => area.toLocaleLowerCase() === trimmed.toLocaleLowerCase())) {
			return setError(i18n._(AREA_TEXT.exists));
		}
		setSubmitting(true);
		setError(null);
		try {
			const created = await createArea(trimmed);
			await BoardStore.refresh();
			BoardStore.setArea(created.name);
			ModalCommands.pop();
		} catch (failure) {
			setError(failureText(i18n, boardFailureOf(failure), CARD_TEXT.saveFailed));
		} finally {
			setSubmitting(false);
		}
	};
	return (
		<Modal.Root size="small" centered data-flx="forge.board.area-create-modal.modal-root">
			<form onSubmit={submit} style={{display: 'contents'}} data-flx="forge.board.area-create-modal.form.submit">
				<Modal.Header title={i18n._(AREA_TEXT.title)} data-flx="forge.board.area-create-modal.modal-header" />
				<Modal.Content data-flx="forge.board.area-create-modal.modal-content">
					<Modal.ContentLayout data-flx="forge.board.area-create-modal.modal-content-layout">
						<Input
							label={i18n._(AREA_TEXT.name)}
							value={name}
							maxLength={BOARD_LIMITS.area}
							onChange={(event) => setName(event.target.value)}
							error={error}
							autoFocus
							data-flx="forge.board.area-create-modal.input.set-name"
						/>
					</Modal.ContentLayout>
				</Modal.Content>
				<Modal.Footer data-flx="forge.board.area-create-modal.modal-footer">
					<Button variant="secondary" onClick={ModalCommands.pop} data-flx="forge.board.area-create-modal.button.pop">
						{i18n._(CANCEL_DESCRIPTOR)}
					</Button>
					<Button
						variant="primary"
						type="submit"
						submitting={submitting}
						data-flx="forge.board.area-create-modal.button.submit"
					>
						{i18n._(AREA_TEXT.create)}
					</Button>
				</Modal.Footer>
			</form>
		</Modal.Root>
	);
});
