// SPDX-License-Identifier: AGPL-3.0-or-later

import {dropBefore} from '@app/features/forge/board/BoardHelpers';
import {openCardModal} from '@app/features/forge/board/BoardModals';
import BoardStore from '@app/features/forge/board/BoardStore';
import {BOARD_TEXT} from '@app/features/forge/board/BoardText';
import {CARD_DRAG_TYPE, CardTile} from '@app/features/forge/board/CardTile';
import styles from '@app/features/forge/board/ForgeBoard.module.css';
import type {CardSummary, Stage} from '@app/features/forge/projects/ProjectTypes';
import {useLingui} from '@lingui/react/macro';
import {clsx} from 'clsx';
import {observer} from 'mobx-react-lite';
import type React from 'react';
import {useState} from 'react';

/** Where a dragged card would land: above this card number, at the end (null), or nowhere yet (undefined). */
type DropSpot = number | null | undefined;

function spotOf(event: React.DragEvent, cards: ReadonlyArray<CardSummary>): number | null {
	const tile = (event.target as HTMLElement | null)?.closest?.('[data-card-number]') as HTMLElement | null;
	if (!tile) return null;
	const number = Number(tile.dataset.cardNumber);
	const rect = tile.getBoundingClientRect();
	return dropBefore(cards, number, event.clientY < rect.top + rect.height / 2);
}

export const BoardLane = observer(function BoardLane({
	slug,
	stage,
	color,
	cards,
	canCreate,
	canMove,
	draggingNumber,
	onDragState,
}: {
	slug: string;
	stage: Stage;
	color: string;
	cards: Array<CardSummary>;
	canCreate: boolean;
	canMove: boolean;
	draggingNumber: number | null;
	onDragState: (number: number | null) => void;
}) {
	const {i18n} = useLingui();
	const [spot, setSpot] = useState<DropSpot>(undefined);
	const acceptsDrag = (event: React.DragEvent) => canMove && event.dataTransfer.types.includes(CARD_DRAG_TYPE);
	const indicator = <span className={styles.dropLine} aria-hidden data-flx="forge.board.board-lane.drop-line" />;
	return (
		<section
			className={clsx(styles.lane, spot !== undefined && styles.laneDropTarget)}
			style={{'--lane-color': color} as React.CSSProperties}
			aria-label={stage.name}
			onDragOver={(event) => {
				if (!acceptsDrag(event)) return;
				event.preventDefault();
				event.dataTransfer.dropEffect = 'move';
				const next = spotOf(event, cards);
				if (next !== spot) setSpot(next);
			}}
			onDragLeave={(event) => {
				if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setSpot(undefined);
			}}
			onDrop={(event) => {
				const before = spotOf(event, cards);
				setSpot(undefined);
				const number = Number(event.dataTransfer.getData(CARD_DRAG_TYPE));
				if (!acceptsDrag(event) || !Number.isInteger(number) || number <= 0) return;
				event.preventDefault();
				onDragState(null);
				void BoardStore.move(number, stage.id, before);
			}}
			data-flx="forge.board.board-lane.lane"
		>
			<h3 className={styles.laneHeading} data-flx="forge.board.board-lane.lane-heading">
				<span data-flx="forge.board.board-lane.span">{stage.name}</span>
				<span className={styles.laneCount} data-flx="forge.board.board-lane.lane-count">
					{cards.length}
				</span>
			</h3>
			<div className={styles.laneCards} data-flx="forge.board.board-lane.lane-cards">
				{cards.length === 0 && spot === undefined && (
					<p className={styles.laneEmpty} data-flx="forge.board.board-lane.lane-empty">
						{i18n._(BOARD_TEXT.emptyLane)}
					</p>
				)}
				{cards.map((card) => (
					<div key={card.id} className={styles.tileSlot} data-flx="forge.board.board-lane.tile-slot">
						{spot === card.number && indicator}
						<CardTile
							card={card}
							draggable={canMove}
							dragging={draggingNumber === card.number}
							onOpen={() => openCardModal({slug, number: card.number})}
							onDragState={onDragState}
							data-flx="forge.board.board-lane.card-tile"
						/>
					</div>
				))}
				{spot === null && indicator}
			</div>
			{canCreate && (
				<button
					type="button"
					className={styles.laneAdd}
					aria-label={i18n._(BOARD_TEXT.addCardToLaneLabel, {stage: stage.name})}
					onClick={() => openCardModal({slug, preset: {stage: stage.id, area: BoardStore.filter.area}})}
					data-flx="forge.board.board-lane.lane-add.open-card-modal.button"
				>
					{i18n._(BOARD_TEXT.addCardToLane)}
				</button>
			)}
		</section>
	);
});
