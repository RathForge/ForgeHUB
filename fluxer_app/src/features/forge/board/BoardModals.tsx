// SPDX-License-Identifier: AGPL-3.0-or-later

import {AreaCreateModal} from '@app/features/forge/board/AreaCreateModal';
import {CardEditModal, type CardModalTarget} from '@app/features/forge/board/CardEditModal';
import {McpConnectModal} from '@app/features/forge/board/McpConnectModal';
import * as ModalCommands from '@app/features/ui/commands/ModalCommands';
import {modal} from '@app/features/ui/commands/ModalCommands';

export function openCardModal(target: CardModalTarget): void {
	ModalCommands.push(
		modal(() => <CardEditModal data-flx="forge.board.board-modals.open-card-modal.card-edit-modal" {...target} />),
	);
}

export function openAreaCreateModal(): void {
	ModalCommands.push(
		modal(() => <AreaCreateModal data-flx="forge.board.board-modals.open-area-create-modal.area-create-modal" />),
	);
}

export function openMcpConnectModal(): void {
	ModalCommands.push(
		modal(() => <McpConnectModal data-flx="forge.board.board-modals.open-mcp-connect-modal.mcp-connect-modal" />),
	);
}
