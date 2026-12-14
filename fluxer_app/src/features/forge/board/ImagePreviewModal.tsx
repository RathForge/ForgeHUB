// SPDX-License-Identifier: AGPL-3.0-or-later

import * as Modal from '@app/features/app/components/dialogs/Modal';
import styles from '@app/features/forge/board/CardEditModal.module.css';
import {CLOSE_DESCRIPTOR} from '@app/features/i18n/utils/CommonMessageDescriptors';
import {Button} from '@app/features/ui/button/Button';
import * as ModalCommands from '@app/features/ui/commands/ModalCommands';
import {modal} from '@app/features/ui/commands/ModalCommands';
import {useLingui} from '@lingui/react/macro';

function ImagePreviewModal({src, alt}: {src: string; alt: string}) {
	const {i18n} = useLingui();
	return (
		<Modal.Root size="large" centered data-flx="forge.board.image-preview-modal.modal-root">
			<Modal.Header title={alt} data-flx="forge.board.image-preview-modal.modal-header" />
			<Modal.Content data-flx="forge.board.image-preview-modal.modal-content">
				<img
					className={styles.previewImage}
					src={src}
					alt={alt}
					referrerPolicy="no-referrer"
					data-flx="forge.board.image-preview-modal.preview-image"
				/>
			</Modal.Content>
			<Modal.Footer data-flx="forge.board.image-preview-modal.modal-footer">
				<Button variant="secondary" onClick={ModalCommands.pop} data-flx="forge.board.image-preview-modal.button.pop">
					{i18n._(CLOSE_DESCRIPTOR)}
				</Button>
			</Modal.Footer>
		</Modal.Root>
	);
}

export function openImagePreview(src: string, alt: string): void {
	ModalCommands.push(
		modal(() => (
			<ImagePreviewModal
				src={src}
				alt={alt}
				data-flx="forge.board.image-preview-modal.open-image-preview.image-preview-modal"
			/>
		)),
	);
}
