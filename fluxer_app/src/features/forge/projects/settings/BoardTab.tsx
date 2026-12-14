// SPDX-License-Identifier: AGPL-3.0-or-later

import {CARD_LIMITS} from '@app/features/forge/board/BoardHelpers';
import BoardStore from '@app/features/forge/board/BoardStore';
import {addArea, deleteArea, saveStages} from '@app/features/forge/projects/ProjectCommands';
import {can, moveItem} from '@app/features/forge/projects/ProjectHelpers';
import ProjectStore from '@app/features/forge/projects/ProjectStore';
import type {ProjectDetail} from '@app/features/forge/projects/ProjectTypes';
import styles from '@app/features/forge/projects/settings/Settings.module.css';
import {ErrorText, ReadOnlyNote, SettingsSection, useAction} from '@app/features/forge/projects/settings/SettingsParts';
import {BOARD_SETTINGS_TEXT, SETTINGS_TEXT} from '@app/features/forge/projects/settings/SettingsText';
import {Button} from '@app/features/ui/button/Button';
import {Checkbox} from '@app/features/ui/checkbox/Checkbox';
import {Input} from '@app/features/ui/components/form/FormInput';
import {useLingui} from '@lingui/react/macro';
import {ArrowDownIcon, ArrowUpIcon, PlusIcon, TrashIcon} from '@phosphor-icons/react';
import {observer} from 'mobx-react-lite';
import {useState} from 'react';

const STAGE_LIMITS = {name: 40, stages: 12} as const;

interface StageRow {
	key: number;
	/** Missing for a stage added here. */
	id?: string;
	name: string;
	closes: boolean;
}

let nextRow = 1;

function rowsOf(detail: ProjectDetail): Array<StageRow> {
	return detail.stages.map((stage) => ({key: nextRow++, id: stage.id, name: stage.name, closes: stage.closes}));
}

function applyDetail(detail: ProjectDetail): void {
	ProjectStore.apply(detail);
	BoardStore.refreshIfOpen(detail.project.slug);
}

const StagesSection = observer(function StagesSection({detail, readOnly}: {detail: ProjectDetail; readOnly: boolean}) {
	const {i18n} = useLingui();
	const [rows, setRows] = useState(() => rowsOf(detail));
	const [saved, setSaved] = useState(false);
	const {busy, error, setError, run} = useAction();
	const change = (update: (rows: Array<StageRow>) => Array<StageRow>) => {
		setSaved(false);
		setRows(update);
	};
	const save = async () => {
		const stages = rows.map(({id, name, closes}) => ({...(id ? {id} : {}), name: name.trim(), closes}));
		if (stages.some((stage) => !stage.name)) return setError(i18n._(BOARD_SETTINGS_TEXT.stageNameMissing));
		const ok = await run('stages', async () => applyDetail(await saveStages(detail.project.slug, stages)));
		if (ok) {
			setRows(rowsOf(ProjectStore.detail ?? detail));
			setSaved(true);
		}
	};
	return (
		<SettingsSection
			title={i18n._(BOARD_SETTINGS_TEXT.stages)}
			intro={i18n._(BOARD_SETTINGS_TEXT.stagesIntro)}
			data-flx="forge.projects.settings.board-tab.stages-section.settings-section"
		>
			<ol className={styles.list} data-flx="forge.projects.settings.board-tab.stages-section.list">
				{rows.map((row, index) => (
					<li
						key={row.key}
						className={styles.listRow}
						data-flx="forge.projects.settings.board-tab.stages-section.list-row"
					>
						<div className={styles.grow} data-flx="forge.projects.settings.board-tab.stages-section.grow">
							<Input
								value={row.name}
								maxLength={STAGE_LIMITS.name}
								placeholder={i18n._(BOARD_SETTINGS_TEXT.stageName)}
								aria-label={i18n._(BOARD_SETTINGS_TEXT.stageName)}
								disabled={readOnly}
								onChange={(event) =>
									change((list) =>
										list.map((item) => (item.key === row.key ? {...item, name: event.target.value} : item)),
									)
								}
								data-flx="forge.projects.settings.board-tab.stages-section.input.change"
							/>
						</div>
						<Checkbox
							checked={row.closes}
							disabled={readOnly}
							onChange={(closes) =>
								change((list) => list.map((item) => (item.key === row.key ? {...item, closes} : item)))
							}
							data-flx="forge.projects.settings.board-tab.stages-section.checkbox.change"
						>
							{i18n._(BOARD_SETTINGS_TEXT.closes)}
						</Checkbox>
						{!readOnly && (
							<span
								className={styles.rowButtons}
								data-flx="forge.projects.settings.board-tab.stages-section.row-buttons"
							>
								<Button
									variant="ghost"
									small
									square
									icon={
										<ArrowUpIcon size={16} data-flx="forge.projects.settings.board-tab.stages-section.arrow-up-icon" />
									}
									aria-label={i18n._(SETTINGS_TEXT.moveUp)}
									disabled={index === 0}
									onClick={() => change((list) => moveItem(list, index, -1))}
									data-flx="forge.projects.settings.board-tab.stages-section.button.change"
								/>
								<Button
									variant="ghost"
									small
									square
									icon={
										<ArrowDownIcon
											size={16}
											data-flx="forge.projects.settings.board-tab.stages-section.arrow-down-icon"
										/>
									}
									aria-label={i18n._(SETTINGS_TEXT.moveDown)}
									disabled={index === rows.length - 1}
									onClick={() => change((list) => moveItem(list, index, 1))}
									data-flx="forge.projects.settings.board-tab.stages-section.button.change--2"
								/>
								<Button
									variant="ghost"
									small
									square
									icon={<TrashIcon size={16} data-flx="forge.projects.settings.board-tab.stages-section.trash-icon" />}
									aria-label={i18n._(BOARD_SETTINGS_TEXT.deleteStage)}
									onClick={() => change((list) => list.filter((item) => item.key !== row.key))}
									data-flx="forge.projects.settings.board-tab.stages-section.button.change--3"
								/>
							</span>
						)}
					</li>
				))}
			</ol>
			<ErrorText error={error} data-flx="forge.projects.settings.board-tab.stages-section.error-text" />
			{!readOnly && (
				<div className={styles.actions} data-flx="forge.projects.settings.board-tab.stages-section.actions">
					<Button
						variant="secondary"
						small
						leftIcon={<PlusIcon size={14} data-flx="forge.projects.settings.board-tab.stages-section.plus-icon" />}
						disabled={rows.length >= STAGE_LIMITS.stages}
						onClick={() => change((list) => [...list, {key: nextRow++, name: '', closes: false}])}
						data-flx="forge.projects.settings.board-tab.stages-section.button.change--4"
					>
						{i18n._(BOARD_SETTINGS_TEXT.addStage)}
					</Button>
					<Button
						variant="primary"
						small
						submitting={busy === 'stages'}
						onClick={() => void save()}
						data-flx="forge.projects.settings.board-tab.stages-section.button"
					>
						{i18n._(BOARD_SETTINGS_TEXT.saveStages)}
					</Button>
					{saved && (
						<span className={styles.muted} data-flx="forge.projects.settings.board-tab.stages-section.muted">
							{i18n._(SETTINGS_TEXT.saved)}
						</span>
					)}
				</div>
			)}
		</SettingsSection>
	);
});

const AreasSection = observer(function AreasSection({detail, readOnly}: {detail: ProjectDetail; readOnly: boolean}) {
	const {i18n} = useLingui();
	const [name, setName] = useState('');
	const {busy, error, setError, run} = useAction();
	const slug = detail.project.slug;
	const add = async () => {
		const trimmed = name.trim();
		if (!trimmed) return;
		if (detail.areas.some((area) => area.toLocaleLowerCase() === trimmed.toLocaleLowerCase())) {
			return setError(i18n._(BOARD_SETTINGS_TEXT.areaExists));
		}
		if (await run('add', async () => applyDetail(await addArea(slug, trimmed)))) setName('');
	};
	return (
		<SettingsSection
			title={i18n._(BOARD_SETTINGS_TEXT.areas)}
			intro={i18n._(BOARD_SETTINGS_TEXT.areasIntro)}
			data-flx="forge.projects.settings.board-tab.areas-section.settings-section"
		>
			{detail.areas.length === 0 ? (
				<p className={styles.muted} data-flx="forge.projects.settings.board-tab.areas-section.muted">
					{i18n._(BOARD_SETTINGS_TEXT.noAreas)}
				</p>
			) : (
				<ul className={styles.chips} data-flx="forge.projects.settings.board-tab.areas-section.chips">
					{detail.areas.map((area) => (
						<li key={area} className={styles.chip} data-flx="forge.projects.settings.board-tab.areas-section.chip">
							<bdi data-flx="forge.projects.settings.board-tab.areas-section.bdi">{area}</bdi>
							{!readOnly && (
								<Button
									variant="ghost"
									small
									square
									icon={<TrashIcon size={14} data-flx="forge.projects.settings.board-tab.areas-section.trash-icon" />}
									aria-label={i18n._(BOARD_SETTINGS_TEXT.deleteArea, {name: area})}
									submitting={busy === `delete:${area}`}
									disabled={busy !== null}
									onClick={() => void run(`delete:${area}`, async () => applyDetail(await deleteArea(slug, area)))}
									data-flx="forge.projects.settings.board-tab.areas-section.button"
								/>
							)}
						</li>
					))}
				</ul>
			)}
			{!readOnly && (
				<form
					className={styles.inlineForm}
					onSubmit={(event) => {
						event.preventDefault();
						void add();
					}}
					data-flx="forge.projects.settings.board-tab.areas-section.inline-form.prevent-default"
				>
					<div className={styles.grow} data-flx="forge.projects.settings.board-tab.areas-section.grow">
						<Input
							value={name}
							maxLength={CARD_LIMITS.area}
							placeholder={i18n._(BOARD_SETTINGS_TEXT.newArea)}
							aria-label={i18n._(BOARD_SETTINGS_TEXT.newArea)}
							onChange={(event) => setName(event.target.value)}
							data-flx="forge.projects.settings.board-tab.areas-section.input.set-name"
						/>
					</div>
					<Button
						variant="secondary"
						small
						type="submit"
						disabled={!name.trim()}
						submitting={busy === 'add'}
						data-flx="forge.projects.settings.board-tab.areas-section.button.submit"
					>
						{i18n._(BOARD_SETTINGS_TEXT.addArea)}
					</Button>
				</form>
			)}
			<ErrorText error={error} data-flx="forge.projects.settings.board-tab.areas-section.error-text" />
		</SettingsSection>
	);
});

/** The board's stages (the columns) and areas; board.configure changes them. */
export const BoardTab = observer(function BoardTab({detail}: {detail: ProjectDetail}) {
	const readOnly = !can(detail.project.my_permissions, 'board.configure');
	return (
		<div className={styles.tab} data-flx="forge.projects.settings.board-tab.tab">
			{readOnly && <ReadOnlyNote data-flx="forge.projects.settings.board-tab.read-only-note" />}
			<StagesSection detail={detail} readOnly={readOnly} data-flx="forge.projects.settings.board-tab.stages-section" />
			<AreasSection detail={detail} readOnly={readOnly} data-flx="forge.projects.settings.board-tab.areas-section" />
		</div>
	);
});
