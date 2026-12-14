// SPDX-License-Identifier: AGPL-3.0-or-later

import BoardStore from '@app/features/forge/board/BoardStore';
import {BOARD_TEXT, TYPE_TEXT} from '@app/features/forge/board/BoardText';
import styles from '@app/features/forge/board/ForgeBoard.module.css';
import {nameOf} from '@app/features/forge/projects/ProjectParts';
import {CARD_TYPES, type CardType} from '@app/features/forge/projects/ProjectTypes';
import {Button} from '@app/features/ui/button/Button';
import {Combobox} from '@app/features/ui/components/form/FormCombobox';
import {Input} from '@app/features/ui/components/form/FormInput';
import {useLingui} from '@lingui/react/macro';
import {ListBulletsIcon, MagnifyingGlassIcon, SquaresFourIcon, XIcon} from '@phosphor-icons/react';
import {clsx} from 'clsx';
import {observer} from 'mobx-react-lite';

export const AreaTabs = observer(function AreaTabs() {
	const {i18n} = useLingui();
	const areas = BoardStore.board?.areas ?? [];
	if (areas.length === 0) return null;
	const tabs = [{value: '', label: i18n._(BOARD_TEXT.allAreas)}, ...areas.map((area) => ({value: area, label: area}))];
	return (
		<nav
			className={styles.areas}
			aria-label={i18n._(BOARD_TEXT.areasLabel)}
			data-flx="forge.board.board-controls.area-tabs.areas"
		>
			{tabs.map((tab) => {
				const selected = BoardStore.filter.area === tab.value;
				return (
					<button
						key={tab.value || ':all'}
						type="button"
						className={clsx(styles.areaTab, selected && styles.areaTabSelected)}
						aria-pressed={selected}
						onClick={() => BoardStore.setFilter({area: tab.value})}
						data-flx="forge.board.board-controls.area-tabs.area-tab.set-filter.button"
					>
						{tab.label}
					</button>
				);
			})}
		</nav>
	);
});

export const BoardControls = observer(function BoardControls() {
	const {i18n} = useLingui();
	const board = BoardStore.board;
	const {filter} = BoardStore;
	const typeOptions: Array<{value: CardType | ''; label: string}> = [
		{value: '', label: i18n._(BOARD_TEXT.allTypes)},
		...CARD_TYPES.map((type) => ({value: type, label: i18n._(TYPE_TEXT[type])})),
	];
	const assigneeOptions = [
		{value: '', label: i18n._(BOARD_TEXT.anyone)},
		{value: ':me', label: i18n._(BOARD_TEXT.assignedToMe)},
		{value: ':nobody', label: i18n._(BOARD_TEXT.nobody)},
		...(board?.people ?? []).map((person) => ({value: person.id, label: nameOf(i18n, person)})),
	];
	const serverOptions = [
		{value: '', label: i18n._(BOARD_TEXT.allServers)},
		...(board?.servers ?? []).map((server) => ({value: server.code, label: `${server.code} · ${server.name}`})),
	];
	return (
		<div className={styles.controls} data-flx="forge.board.board-controls.controls">
			<div className={styles.search} data-flx="forge.board.board-controls.search">
				<Input
					type="search"
					value={filter.query}
					onChange={(event) => BoardStore.setFilter({query: event.target.value})}
					placeholder={i18n._(BOARD_TEXT.searchPlaceholder)}
					aria-label={i18n._(BOARD_TEXT.searchLabel)}
					leftIcon={<MagnifyingGlassIcon size={16} data-flx="forge.board.board-controls.magnifying-glass-icon" />}
					data-flx="forge.board.board-controls.input.set-filter.search"
				/>
			</div>
			<div className={styles.filter} data-flx="forge.board.board-controls.filter">
				<Combobox<CardType | ''>
					value={filter.type}
					options={typeOptions}
					onChange={(type) => BoardStore.setFilter({type})}
					isSearchable={false}
					aria-label={i18n._(BOARD_TEXT.typeFilterLabel)}
					data-flx="forge.board.board-controls.combobox.set-filter"
				/>
			</div>
			<div className={styles.filter} data-flx="forge.board.board-controls.filter--2">
				<Combobox<string>
					value={filter.assignee}
					options={assigneeOptions}
					onChange={(assignee) => BoardStore.setFilter({assignee})}
					aria-label={i18n._(BOARD_TEXT.assigneeFilterLabel)}
					data-flx="forge.board.board-controls.combobox.set-filter--2"
				/>
			</div>
			{serverOptions.length > 1 && (
				<div className={styles.filter} data-flx="forge.board.board-controls.filter--3">
					<Combobox<string>
						value={filter.server}
						options={serverOptions}
						onChange={(server) => BoardStore.setFilter({server})}
						isSearchable={false}
						aria-label={i18n._(BOARD_TEXT.serverFilterLabel)}
						data-flx="forge.board.board-controls.combobox.set-filter--3"
					/>
				</div>
			)}
			{BoardStore.filtering && (
				<Button
					variant="ghost"
					small
					leftIcon={<XIcon size={14} data-flx="forge.board.board-controls.x-icon" />}
					onClick={BoardStore.clearFilter}
					data-flx="forge.board.board-controls.button.clear-filter"
				>
					{i18n._(BOARD_TEXT.clearFilters)}
				</Button>
			)}
			<Button
				variant="secondary"
				small
				aria-pressed={BoardStore.listView}
				onClick={BoardStore.toggleListView}
				leftIcon={
					BoardStore.listView ? (
						<SquaresFourIcon size={16} data-flx="forge.board.board-controls.squares-four-icon" />
					) : (
						<ListBulletsIcon size={16} data-flx="forge.board.board-controls.list-bullets-icon" />
					)
				}
				data-flx="forge.board.board-controls.button.toggle-list-view"
			>
				{i18n._(BoardStore.listView ? BOARD_TEXT.boardView : BOARD_TEXT.listView)}
			</Button>
		</div>
	);
});
