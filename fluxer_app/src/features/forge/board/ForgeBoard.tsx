// SPDX-License-Identifier: AGPL-3.0-or-later

import {checklistProgress, formatDue} from '@app/features/forge/board/BoardHelpers';
import {openAreaCreateModal, openCardModal, openMcpConnectModal} from '@app/features/forge/board/BoardModals';
import BoardStore from '@app/features/forge/board/BoardStore';
import {BOARD_TEXT, failureText, PRIORITY_TEXT, STAGE_TEXT} from '@app/features/forge/board/BoardText';
import {
	type CardSummary,
	PRIORITIES,
	type Priority,
	STAGE_COLORS,
	type StageId,
} from '@app/features/forge/board/BoardTypes';
import styles from '@app/features/forge/board/ForgeBoard.module.css';
import {Button} from '@app/features/ui/button/Button';
import {Combobox} from '@app/features/ui/components/form/FormCombobox';
import {Input} from '@app/features/ui/components/form/FormInput';
import {Spinner} from '@app/features/ui/components/Spinner';
import {useLingui} from '@lingui/react/macro';
import {
	ListBulletsIcon,
	MagnifyingGlassIcon,
	PlugsConnectedIcon,
	PlusIcon,
	SquaresFourIcon,
} from '@phosphor-icons/react';
import {clsx} from 'clsx';
import {observer} from 'mobx-react-lite';
import type React from 'react';
import {useEffect, useState} from 'react';

const DRAG_TYPE = 'application/x-forge-card';

const laneStyle = (stage: StageId) => ({'--lane-color': STAGE_COLORS[stage]}) as React.CSSProperties;

const CardTile = observer(function CardTile({
	card,
	dragging,
	onDragState,
}: {
	card: CardSummary;
	dragging: boolean;
	onDragState: (id: string | null) => void;
}) {
	const {i18n} = useLingui();
	const meta = [card.owner, card.due ? formatDue(card.due) : ''].filter(Boolean).join(' · ');
	const badges: Array<{key: string; text: string; className?: string}> = [];
	if (card.priority !== 'normal') {
		badges.push({
			key: 'priority',
			text: i18n._(PRIORITY_TEXT[card.priority]),
			className: clsx(card.priority === 'urgent' && styles.badgeUrgent, card.priority === 'high' && styles.badgeHigh),
		});
	}
	for (const tag of card.tags) badges.push({key: `tag:${tag}`, text: `#${tag}`});
	if (card.links) badges.push({key: 'links', text: i18n._(BOARD_TEXT.linksBadge, {count: card.links})});
	if (card.images) badges.push({key: 'images', text: i18n._(BOARD_TEXT.imagesBadge, {count: card.images})});
	if (card.checklist_total) {
		badges.push({
			key: 'tasks',
			text: i18n._(BOARD_TEXT.tasksBadge, {done: card.checklist_done, total: card.checklist_total}),
		});
	}
	const open = () => openCardModal({cardId: card.id});
	const progress = checklistProgress(card.checklist_done, card.checklist_total);
	return (
		<div
			role="button"
			tabIndex={0}
			draggable
			className={clsx(styles.tile, dragging && styles.tileDragging)}
			onClick={open}
			onKeyDown={(event) => {
				if (event.key === 'Enter' || event.key === ' ') {
					event.preventDefault();
					open();
				}
			}}
			onDragStart={(event) => {
				event.dataTransfer.setData(DRAG_TYPE, card.id);
				event.dataTransfer.setData('text/plain', card.title);
				event.dataTransfer.effectAllowed = 'move';
				onDragState(card.id);
			}}
			onDragEnd={() => onDragState(null)}
			data-flx="forge.board.forge-board.card-tile.tile.open"
		>
			<span className={styles.tileArea} data-flx="forge.board.forge-board.card-tile.tile-area">
				{card.area}
			</span>
			<span className={styles.tileTitle} data-flx="forge.board.forge-board.card-tile.tile-title">
				{card.title}
			</span>
			{meta && (
				<span className={styles.tileMeta} data-flx="forge.board.forge-board.card-tile.tile-meta">
					{meta}
				</span>
			)}
			{badges.length > 0 && (
				<span className={styles.badges} data-flx="forge.board.forge-board.card-tile.badges">
					{badges.map((badge) => (
						<span
							key={badge.key}
							className={clsx(styles.badge, badge.className)}
							data-flx="forge.board.forge-board.card-tile.badge"
						>
							{badge.text}
						</span>
					))}
				</span>
			)}
			{card.checklist_total > 0 && (
				<span
					className={styles.progress}
					role="progressbar"
					aria-label={i18n._(BOARD_TEXT.checklistProgress)}
					aria-valuemin={0}
					aria-valuemax={card.checklist_total}
					aria-valuenow={card.checklist_done}
					data-flx="forge.board.forge-board.card-tile.progress"
				>
					<span
						className={styles.progressFill}
						style={{width: `${progress * 100}%`, display: 'block'}}
						data-flx="forge.board.forge-board.card-tile.progress-fill"
					/>
				</span>
			)}
		</div>
	);
});

const Lane = observer(function Lane({
	stage,
	cards,
	draggingId,
	onDragState,
}: {
	stage: StageId;
	cards: Array<CardSummary>;
	draggingId: string | null;
	onDragState: (id: string | null) => void;
}) {
	const {i18n} = useLingui();
	const [dropTarget, setDropTarget] = useState(false);
	const stageName = i18n._(STAGE_TEXT[stage]);
	const acceptsDrag = (event: React.DragEvent) => event.dataTransfer.types.includes(DRAG_TYPE);
	return (
		<section
			className={clsx(styles.lane, dropTarget && styles.laneDropTarget)}
			style={laneStyle(stage)}
			aria-label={stageName}
			onDragOver={(event) => {
				if (!acceptsDrag(event)) return;
				event.preventDefault();
				event.dataTransfer.dropEffect = 'move';
				if (!dropTarget) setDropTarget(true);
			}}
			onDragLeave={(event) => {
				if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(false);
			}}
			onDrop={(event) => {
				setDropTarget(false);
				const id = event.dataTransfer.getData(DRAG_TYPE);
				if (!id) return;
				event.preventDefault();
				onDragState(null);
				void BoardStore.move(id, stage);
			}}
			data-flx="forge.board.forge-board.lane.lane"
		>
			<h3 className={styles.laneHeading} data-flx="forge.board.forge-board.lane.lane-heading">
				<span data-flx="forge.board.forge-board.lane.span">{stageName}</span>
				<span className={styles.laneCount} data-flx="forge.board.forge-board.lane.lane-count">
					{cards.length}
				</span>
			</h3>
			<div className={styles.laneCards} data-flx="forge.board.forge-board.lane.lane-cards">
				{cards.length === 0 ? (
					<p className={styles.laneEmpty} data-flx="forge.board.forge-board.lane.lane-empty">
						{i18n._(BOARD_TEXT.emptyLane)}
					</p>
				) : (
					cards.map((card) => (
						<CardTile
							key={card.id}
							card={card}
							dragging={draggingId === card.id}
							onDragState={onDragState}
							data-flx="forge.board.forge-board.lane.card-tile"
						/>
					))
				)}
			</div>
			<button
				type="button"
				className={styles.laneAdd}
				aria-label={i18n._(BOARD_TEXT.addCardToLaneLabel, {stage: stageName})}
				onClick={() => openCardModal({preset: {stage, area: BoardStore.area}})}
				data-flx="forge.board.forge-board.lane.lane-add.open-card-modal.button"
			>
				{i18n._(BOARD_TEXT.addCardToLane)}
			</button>
		</section>
	);
});

const AreaTabs = observer(function AreaTabs() {
	const {i18n} = useLingui();
	const tabs = [
		{value: '', label: i18n._(BOARD_TEXT.overview)},
		...BoardStore.areas.map((a) => ({value: a, label: a})),
	];
	return (
		<nav
			className={styles.areas}
			aria-label={i18n._(BOARD_TEXT.areasLabel)}
			data-flx="forge.board.forge-board.area-tabs.areas"
		>
			{tabs.map((tab) => {
				const selected = BoardStore.area === tab.value;
				return (
					<button
						key={tab.value || ':overview'}
						type="button"
						className={clsx(styles.areaTab, selected && styles.areaTabSelected)}
						aria-pressed={selected}
						onClick={() => BoardStore.setArea(tab.value)}
						data-flx="forge.board.forge-board.area-tabs.area-tab.set-area.button"
					>
						{tab.label}
					</button>
				);
			})}
			<button
				type="button"
				className={clsx(styles.areaTab, styles.areaAdd)}
				onClick={openAreaCreateModal}
				data-flx="forge.board.forge-board.area-tabs.area-tab.open-area-create-modal.button"
			>
				{i18n._(BOARD_TEXT.addArea)}
			</button>
		</nav>
	);
});

const Controls = observer(function Controls() {
	const {i18n} = useLingui();
	const priorityOptions: Array<{value: Priority | ''; label: string}> = [
		{value: '', label: i18n._(BOARD_TEXT.allPriorities)},
		...PRIORITIES.map((priority) => ({value: priority, label: i18n._(PRIORITY_TEXT[priority])})),
	];
	return (
		<div className={styles.controls} data-flx="forge.board.forge-board.controls.controls">
			<div className={styles.search} data-flx="forge.board.forge-board.controls.search">
				<Input
					type="search"
					value={BoardStore.query}
					onChange={(event) => BoardStore.setQuery(event.target.value)}
					placeholder={i18n._(BOARD_TEXT.searchPlaceholder)}
					aria-label={i18n._(BOARD_TEXT.searchLabel)}
					leftIcon={<MagnifyingGlassIcon size={16} data-flx="forge.board.forge-board.controls.magnifying-glass-icon" />}
					data-flx="forge.board.forge-board.controls.input.set-query.search"
				/>
			</div>
			<div className={styles.priorityFilter} data-flx="forge.board.forge-board.controls.priority-filter">
				<Combobox<Priority | ''>
					value={BoardStore.priority}
					options={priorityOptions}
					onChange={BoardStore.setPriority}
					isSearchable={false}
					aria-label={i18n._(BOARD_TEXT.priorityFilterLabel)}
					data-flx="forge.board.forge-board.controls.combobox.set-priority"
				/>
			</div>
			<Button
				variant="secondary"
				aria-pressed={BoardStore.listView}
				onClick={BoardStore.toggleListView}
				leftIcon={
					BoardStore.listView ? (
						<SquaresFourIcon size={16} data-flx="forge.board.forge-board.controls.squares-four-icon" />
					) : (
						<ListBulletsIcon size={16} data-flx="forge.board.forge-board.controls.list-bullets-icon" />
					)
				}
				data-flx="forge.board.forge-board.controls.button.toggle-list-view"
			>
				{i18n._(BoardStore.listView ? BOARD_TEXT.boardView : BOARD_TEXT.listView)}
			</Button>
		</div>
	);
});

export const ForgeBoard = observer(function ForgeBoard() {
	const {i18n} = useLingui();
	const [draggingId, setDraggingId] = useState<string | null>(null);
	useEffect(() => BoardStore.watch(), []);
	if (BoardStore.state === 'idle' || BoardStore.state === 'loading') {
		return (
			<div className={styles.status} aria-busy data-flx="forge.board.forge-board.status">
				<Spinner data-flx="forge.board.forge-board.spinner" />
				<p className={styles.statusBody} data-flx="forge.board.forge-board.status-body">
					{i18n._(BOARD_TEXT.loading)}
				</p>
			</div>
		);
	}
	if (BoardStore.state === 'error') {
		return (
			<div className={styles.status} data-flx="forge.board.forge-board.status--2">
				<h2 className={styles.statusTitle} data-flx="forge.board.forge-board.status-title">
					{i18n._(BOARD_TEXT.loadFailed)}
				</h2>
				<p className={styles.statusBody} data-flx="forge.board.forge-board.status-body--2">
					{failureText(i18n, BoardStore.failure, BOARD_TEXT.loadFailedBody)}
				</p>
				<Button variant="primary" onClick={() => void BoardStore.refresh()} data-flx="forge.board.forge-board.button">
					{i18n._(BOARD_TEXT.retry)}
				</Button>
			</div>
		);
	}
	const lanes = BoardStore.lanes;
	return (
		<div className={styles.board} data-flx="forge.board.forge-board.board">
			<AreaTabs data-flx="forge.board.forge-board.area-tabs" />
			<div className={styles.bar} data-flx="forge.board.forge-board.bar">
				<h2 className={styles.barTitle} data-flx="forge.board.forge-board.bar-title">
					{BoardStore.area || i18n._(BOARD_TEXT.allAreasTitle)}
				</h2>
				<div className={styles.barActions} data-flx="forge.board.forge-board.bar-actions">
					<Button
						variant="secondary"
						leftIcon={<PlugsConnectedIcon size={16} data-flx="forge.board.forge-board.plugs-connected-icon" />}
						onClick={openMcpConnectModal}
						data-flx="forge.board.forge-board.button.open-mcp-connect-modal"
					>
						{i18n._(BOARD_TEXT.connectAi)}
					</Button>
					<Button
						variant="primary"
						leftIcon={<PlusIcon size={16} weight="bold" data-flx="forge.board.forge-board.plus-icon" />}
						onClick={() => openCardModal({preset: {stage: 'ideas', area: BoardStore.area}})}
						data-flx="forge.board.forge-board.button.open-card-modal"
					>
						{i18n._(BOARD_TEXT.newCard)}
					</Button>
				</div>
			</div>
			<Controls data-flx="forge.board.forge-board.controls" />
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
			<div
				className={clsx(styles.lanes, BoardStore.listView && styles.lanesList)}
				data-flx="forge.board.forge-board.lanes"
			>
				{BoardStore.stages.map((stage) => (
					<Lane
						key={stage}
						stage={stage}
						cards={lanes.get(stage) ?? []}
						draggingId={draggingId}
						onDragState={setDraggingId}
						data-flx="forge.board.forge-board.lane"
					/>
				))}
			</div>
		</div>
	);
});
