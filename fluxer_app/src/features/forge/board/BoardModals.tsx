// SPDX-License-Identifier: AGPL-3.0-or-later

import {CardEditModal, type CardModalTarget} from '@app/features/forge/board/CardEditModal';
import * as ModalCommands from '@app/features/ui/commands/ModalCommands';
import {modal} from '@app/features/ui/commands/ModalCommands';

/** Opens a card of a project (or a new one), from its board, My tasks or another card. */
export function openCardModal(target: Omit<CardModalTarget, 'onOpenCard'>): void {
	const onOpenCard = (number: number) => openCardModal({slug: target.slug, number});
	ModalCommands.push(
		modal(() => (
			<CardEditModal
				data-flx="forge.board.board-modals.open-card-modal.card-edit-modal"
				{...target}
				onOpenCard={onOpenCard}
			/>
		)),
	);
}
