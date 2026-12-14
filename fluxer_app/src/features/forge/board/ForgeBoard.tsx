// SPDX-License-Identifier: AGPL-3.0-or-later

import {AreaTabs, BoardControls} from '@app/features/forge/board/BoardControls';
import {stageColor} from '@app/features/forge/board/BoardHelpers';
import {BoardLane} from '@app/features/forge/board/BoardLane';
import {openCardModal} from '@app/features/forge/board/BoardModals';
import BoardStore from '@app/features/forge/board/BoardStore';
import {BOARD_TEXT, failureText} from '@app/features/forge/board/BoardText';
import styles from '@app/features/forge/board/ForgeBoard.module.css';
import {can} from '@app/features/forge/projects/ProjectHelpers';
import {ForgeError, ForgeLoading} from '@app/features/forge/projects/ProjectParts';
import ProjectStore from '@app/features/forge/projects/ProjectStore';
import {Button} from '@app/features/ui/button/Button';
import {useLingui} from '@lingui/react/macro';
import {PlusIcon} from '@phosphor-icons/react';
import {clsx} from 'clsx';
import {observer} from 'mobx-react-lite';
import type React from 'react';
import {useEffect, useState} from 'react';

/**
 * A project's board: a column per stage, drag and drop when the person may move cards, and + Card when they may create
 * them. The bridge still checks every change, so a refusal shows its message above the columns.
 */
export const ForgeBoard = observer(function ForgeBoard({slug}: {slug: string}) {
	const {i18n} = useLingui();
	const [draggingNumber, setDraggingNumber] = useState<number | null>(null);
	useEffect(() => BoardStore.watch(slug), [slug]);
	const board = BoardStore.slug === slug ? BoardStore.board : null;
	if (!board) {
		if (BoardStore.state === 'error') {
			return (
				<ForgeError
					title={BOARD_TEXT.loadFailed}
					failure={BoardStore.failure}
					onRetry={() => void BoardStore.refresh()}
					data-flx="forge.board.forge-board.forge-error"
				/>
			);
		}
		return <ForgeLoading label={BOARD_TEXT.loading} data-flx="forge.board.forge-board.forge-loading" />;
	}
	const permissions = ProjectStore.permissions;
	const canCreate = can(permissions, 'cards.create');
	const canMove = can(permissions, 'cards.move');
	const lanes = BoardStore.lanes;
	const firstStage = board.stages[0]?.id ?? '';
	return (
		<div className={styles.board} data-flx="forge.board.forge-board.board">
			<div className={styles.bar} data-flx="forge.board.forge-board.bar">
				<AreaTabs data-flx="forge.board.forge-board.area-tabs" />
				{canCreate && firstStage && (
					<Button
						variant="primary"
						small
						leftIcon={<PlusIcon size={16} weight="bold" data-flx="forge.board.forge-board.plus-icon" />}
						onClick={() => openCardModal({slug, preset: {stage: firstStage, area: BoardStore.filter.area}})}
						data-flx="forge.board.forge-board.button.open-card-modal"
					>
						{i18n._(BOARD_TEXT.newCard)}
					</Button>
				)}
			</div>
			<BoardControls data-flx="forge.board.forge-board.board-controls" />
			{BoardStore.moveFailure && (
				<div className={styles.alert} role="alert" data-flx="forge.board.forge-board.alert">
					<span data-flx="forge.board.forge-board.span">
						{failureText(i18n, BoardStore.moveFailure, BOARD_TEXT.moveFailed)}
					</span>
					<Button
						variant="ghost"
						small
						onClick={BoardStore.dismissMoveFailure}
						data-flx="forge.board.forge-board.button.dismiss-move-failure"
					>
						{i18n._(BOARD_TEXT.dismiss)}
					</Button>
				</div>
			)}
			{board.stages.length === 0 ? (
				<p className={styles.laneEmpty} data-flx="forge.board.forge-board.lane-empty">
					{i18n._(BOARD_TEXT.noStages)}
				</p>
			) : (
				<div
					className={clsx(styles.lanes, BoardStore.listView && styles.lanesList)}
					style={{'--lane-count': board.stages.length} as React.CSSProperties}
					data-flx="forge.board.forge-board.lanes"
				>
					{board.stages.map((stage, index) => (
						<BoardLane
							key={stage.id}
							slug={slug}
							stage={stage}
							color={stageColor(index, stage.closes)}
							cards={lanes.get(stage.id) ?? []}
							canCreate={canCreate}
							canMove={canMove}
							draggingNumber={draggingNumber}
							onDragState={setDraggingNumber}
							data-flx="forge.board.forge-board.board-lane"
						/>
					))}
				</div>
			)}
		</div>
	);
});
