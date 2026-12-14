// SPDX-License-Identifier: AGPL-3.0-or-later

import {checklistProgress, formatDue, isOverdue} from '@app/features/forge/board/BoardHelpers';
import {BOARD_TEXT, PRIORITY_TEXT, TYPE_TEXT} from '@app/features/forge/board/BoardText';
import styles from '@app/features/forge/board/ForgeBoard.module.css';
import {nameOf, PersonAvatar} from '@app/features/forge/projects/ProjectParts';
import type {CardSummary, CardType} from '@app/features/forge/projects/ProjectTypes';
import {useLingui} from '@lingui/react/macro';
import {
	BugIcon,
	CalendarBlankIcon,
	ChatCircleIcon,
	CheckSquareOffsetIcon,
	ProhibitIcon,
	SparkleIcon,
} from '@phosphor-icons/react';
import {clsx} from 'clsx';
import {observer} from 'mobx-react-lite';
import type React from 'react';

export const CARD_DRAG_TYPE = 'application/x-forge-card';

export function TypeIcon({type, size = 14}: {type: CardType; size?: number}) {
	const {i18n} = useLingui();
	const label = i18n._(TYPE_TEXT[type]);
	const props = {size, weight: 'bold' as const, 'aria-label': label, className: styles.typeIcon, 'data-type': type};
	if (type === 'bug') return <BugIcon data-flx="forge.board.card-tile.type-icon.bug-icon" {...props} />;
	if (type === 'feature') return <SparkleIcon data-flx="forge.board.card-tile.type-icon.sparkle-icon" {...props} />;
	return <CheckSquareOffsetIcon data-flx="forge.board.card-tile.type-icon.check-square-offset-icon" {...props} />;
}

function todayIso(): string {
	const now = new Date();
	const pad = (n: number) => String(n).padStart(2, '0');
	return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const CardTile = observer(function CardTile({
	card,
	draggable,
	dragging,
	onOpen,
	onDragState,
}: {
	card: CardSummary;
	draggable: boolean;
	dragging: boolean;
	onOpen: () => void;
	onDragState: (number: number | null) => void;
}) {
	const {i18n} = useLingui();
	const progress = checklistProgress(card.checklist_done, card.checklist_total);
	const overdue = isOverdue(card.due, todayIso());
	return (
		<div
			role="button"
			tabIndex={0}
			draggable={draggable}
			data-card-number={card.number}
			className={clsx(styles.tile, dragging && styles.tileDragging, card.blocked && styles.tileBlocked)}
			onClick={onOpen}
			onKeyDown={(event: React.KeyboardEvent) => {
				if (event.key === 'Enter' || event.key === ' ') {
					event.preventDefault();
					onOpen();
				}
			}}
			onDragStart={(event) => {
				event.dataTransfer.setData(CARD_DRAG_TYPE, String(card.number));
				event.dataTransfer.setData('text/plain', `${card.ref} ${card.title}`);
				event.dataTransfer.effectAllowed = 'move';
				onDragState(card.number);
			}}
			onDragEnd={() => onDragState(null)}
			data-flx="forge.board.card-tile.tile.open"
		>
			<span className={styles.tileTop} data-flx="forge.board.card-tile.tile-top">
				<TypeIcon type={card.type} data-flx="forge.board.card-tile.type-icon" />
				<span className={styles.tileRef} data-flx="forge.board.card-tile.tile-ref">
					{card.ref}
				</span>
				{card.area && (
					<span className={styles.areaChip} data-flx="forge.board.card-tile.area-chip">
						{card.area}
					</span>
				)}
				{card.priority !== 'normal' && (
					<span
						className={clsx(
							styles.badge,
							card.priority === 'urgent' && styles.badgeUrgent,
							card.priority === 'high' && styles.badgeHigh,
						)}
						data-flx="forge.board.card-tile.badge"
					>
						{i18n._(PRIORITY_TEXT[card.priority])}
					</span>
				)}
				{card.blocked && (
					<span className={clsx(styles.badge, styles.badgeBlocked)} data-flx="forge.board.card-tile.badge--2">
						<ProhibitIcon size={12} weight="bold" aria-hidden data-flx="forge.board.card-tile.prohibit-icon" />
						{i18n._(BOARD_TEXT.blocked)}
					</span>
				)}
			</span>
			<span className={styles.tileTitle} data-flx="forge.board.card-tile.tile-title">
				{card.title}
			</span>
			<span className={styles.tileFoot} data-flx="forge.board.card-tile.tile-foot">
				{card.servers.map((code) => (
					<span key={code} className={styles.serverCode} data-flx="forge.board.card-tile.server-code">
						{code}
					</span>
				))}
				{card.due && (
					<span className={clsx(styles.meta, overdue && styles.metaOverdue)} data-flx="forge.board.card-tile.meta">
						<CalendarBlankIcon size={12} aria-hidden data-flx="forge.board.card-tile.calendar-blank-icon" />
						{i18n._(overdue ? BOARD_TEXT.overdue : BOARD_TEXT.due, {date: formatDue(card.due)})}
					</span>
				)}
				{card.checklist_total > 0 && (
					<span className={styles.meta} data-flx="forge.board.card-tile.meta--2">
						{i18n._(BOARD_TEXT.tasksBadge, {done: card.checklist_done, total: card.checklist_total})}
					</span>
				)}
				{card.comments > 0 && (
					<span className={styles.meta} data-flx="forge.board.card-tile.meta--3">
						<ChatCircleIcon size={12} aria-hidden data-flx="forge.board.card-tile.chat-circle-icon" />
						<span aria-hidden data-flx="forge.board.card-tile.span">
							{card.comments}
						</span>
						<span className={styles.srOnly} data-flx="forge.board.card-tile.sr-only">
							{i18n._(BOARD_TEXT.comments, {count: card.comments})}
						</span>
					</span>
				)}
				{card.assignee && (
					<span className={styles.tileAssignee} data-flx="forge.board.card-tile.tile-assignee">
						<PersonAvatar
							person={card.assignee}
							size={20}
							label={i18n._(BOARD_TEXT.assignedTo, {name: nameOf(i18n, card.assignee)})}
							data-flx="forge.board.card-tile.person-avatar"
						/>
					</span>
				)}
			</span>
			{card.checklist_total > 0 && (
				<span
					className={styles.progress}
					role="progressbar"
					aria-label={i18n._(BOARD_TEXT.checklistProgress)}
					aria-valuemin={0}
					aria-valuemax={card.checklist_total}
					aria-valuenow={card.checklist_done}
					data-flx="forge.board.card-tile.progress"
				>
					<span
						className={styles.progressFill}
						style={{width: `${progress * 100}%`}}
						data-flx="forge.board.card-tile.progress-fill"
					/>
				</span>
			)}
		</div>
	);
});
