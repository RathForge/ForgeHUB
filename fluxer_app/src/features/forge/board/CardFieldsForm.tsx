// SPDX-License-Identifier: AGPL-3.0-or-later

import {CARD_LIMITS, parentChoices} from '@app/features/forge/board/BoardHelpers';
import {CARD_TEXT, PRIORITY_TEXT, TYPE_TEXT} from '@app/features/forge/board/BoardText';
import type {Draft, SetDraft} from '@app/features/forge/board/CardDraft';
import styles from '@app/features/forge/board/CardEditModal.module.css';
import {nameOf} from '@app/features/forge/projects/ProjectParts';
import {
	type BoardResponse,
	CARD_TYPES,
	type Card,
	type CardType,
	PRIORITIES,
	type Priority,
} from '@app/features/forge/projects/ProjectTypes';
import {Checkbox} from '@app/features/ui/checkbox/Checkbox';
import {Combobox} from '@app/features/ui/components/form/FormCombobox';
import {Input, Textarea} from '@app/features/ui/components/form/FormInput';
import {Tooltip} from '@app/features/ui/tooltip/Tooltip';
import {useLingui} from '@lingui/react/macro';
import {clsx} from 'clsx';

/** The card's own fields, above its lists. */
export function CardFieldsForm({
	draft,
	setDraft,
	board,
	card,
	readOnly,
	canMove,
}: {
	draft: Draft;
	setDraft: SetDraft;
	board: BoardResponse;
	/** The card being edited; null while creating one. */
	card: Card | null;
	readOnly: boolean;
	canMove: boolean;
}) {
	const {i18n} = useLingui();
	const areas = [...board.areas];
	if (draft.area && !areas.includes(draft.area)) areas.unshift(draft.area);
	const people = [...board.people];
	if (card?.assignee && !people.some((person) => person.id === card.assignee?.id)) people.unshift(card.assignee);
	const parents = parentChoices(board.cards, card?.number ?? null).map((candidate) => ({
		value: String(candidate.number),
		label: `${candidate.ref} ${candidate.title}`,
	}));
	if (card?.parent && !parents.some((option) => option.value === String(card.parent?.number))) {
		parents.unshift({value: String(card.parent.number), label: `${card.parent.ref} ${card.parent.title}`});
	}
	const toggleServer = (code: string) =>
		setDraft((d) => ({
			...d,
			servers: d.servers.includes(code) ? d.servers.filter((server) => server !== code) : [...d.servers, code],
		}));
	return (
		<div className={styles.grid} data-flx="forge.board.card-fields-form.grid">
			<div className={styles.wide} data-flx="forge.board.card-fields-form.wide">
				<Input
					label={i18n._(CARD_TEXT.title)}
					value={draft.title}
					maxLength={CARD_LIMITS.title}
					disabled={readOnly}
					onChange={(event) => setDraft((d) => ({...d, title: event.target.value}))}
					autoFocus={!card}
					required
					data-flx="forge.board.card-fields-form.input.set-draft"
				/>
			</div>
			<Combobox<CardType>
				label={i18n._(CARD_TEXT.type)}
				value={draft.type}
				options={CARD_TYPES.map((type) => ({value: type, label: i18n._(TYPE_TEXT[type])}))}
				onChange={(type) => setDraft((d) => ({...d, type}))}
				disabled={readOnly}
				isSearchable={false}
				data-flx="forge.board.card-fields-form.combobox.set-draft"
			/>
			<Combobox<string>
				label={i18n._(CARD_TEXT.stage)}
				value={draft.stage}
				options={board.stages.map((stage) => ({value: stage.id, label: stage.name}))}
				onChange={(stage) => setDraft((d) => ({...d, stage}))}
				disabled={readOnly || (card != null && !canMove)}
				isSearchable={false}
				data-flx="forge.board.card-fields-form.combobox.set-draft--2"
			/>
			<Combobox<string>
				label={i18n._(CARD_TEXT.area)}
				value={draft.area}
				options={[{value: '', label: i18n._(CARD_TEXT.noArea)}, ...areas.map((area) => ({value: area, label: area}))]}
				onChange={(area) => setDraft((d) => ({...d, area}))}
				disabled={readOnly}
				isSearchable={false}
				data-flx="forge.board.card-fields-form.combobox.set-draft--3"
			/>
			<Combobox<Priority>
				label={i18n._(CARD_TEXT.priority)}
				value={draft.priority}
				options={PRIORITIES.map((priority) => ({value: priority, label: i18n._(PRIORITY_TEXT[priority])}))}
				onChange={(priority) => setDraft((d) => ({...d, priority}))}
				disabled={readOnly}
				isSearchable={false}
				data-flx="forge.board.card-fields-form.combobox.set-draft--4"
			/>
			<Combobox<string>
				label={i18n._(CARD_TEXT.assignee)}
				value={draft.assignee ?? ''}
				options={[
					{value: '', label: i18n._(CARD_TEXT.unassigned)},
					...people.map((person) => ({value: person.id, label: nameOf(i18n, person)})),
				]}
				onChange={(assignee) => setDraft((d) => ({...d, assignee: assignee || null}))}
				disabled={readOnly}
				data-flx="forge.board.card-fields-form.combobox.set-draft--5"
			/>
			<Input
				label={i18n._(CARD_TEXT.due)}
				type="date"
				value={draft.due}
				disabled={readOnly}
				onChange={(event) => setDraft((d) => ({...d, due: event.target.value}))}
				data-flx="forge.board.card-fields-form.input.set-draft.date"
			/>
			<Combobox<string>
				label={i18n._(CARD_TEXT.parent)}
				value={draft.parent == null ? '' : String(draft.parent)}
				options={[{value: '', label: i18n._(CARD_TEXT.noParent)}, ...parents]}
				onChange={(parent) => setDraft((d) => ({...d, parent: parent ? Number(parent) : null}))}
				disabled={readOnly}
				data-flx="forge.board.card-fields-form.combobox.set-draft--6"
			/>
			{board.servers.length > 0 && (
				<fieldset
					className={clsx(styles.wide, styles.chipField)}
					disabled={readOnly}
					data-flx="forge.board.card-fields-form.wide--2"
				>
					<legend className={styles.fieldLabel} data-flx="forge.board.card-fields-form.field-label">
						{i18n._(CARD_TEXT.servers)}
					</legend>
					<div className={styles.chips} data-flx="forge.board.card-fields-form.chips">
						{board.servers.map((server) => {
							const selected = draft.servers.includes(server.code);
							return (
								<Tooltip key={server.code} text={server.name} data-flx="forge.board.card-fields-form.tooltip">
									<button
										type="button"
										className={clsx(styles.chip, selected && styles.chipSelected)}
										aria-pressed={selected}
										aria-label={`${server.code} · ${server.name}`}
										onClick={() => toggleServer(server.code)}
										data-flx="forge.board.card-fields-form.chip.toggle-server.button"
									>
										{server.code}
									</button>
								</Tooltip>
							);
						})}
					</div>
				</fieldset>
			)}
			<div className={clsx(styles.wide, styles.blockedRow)} data-flx="forge.board.card-fields-form.wide--3">
				<Checkbox
					checked={draft.blocked}
					disabled={readOnly}
					onChange={(blocked) => setDraft((d) => ({...d, blocked}))}
					data-flx="forge.board.card-fields-form.checkbox.set-draft"
				>
					{i18n._(CARD_TEXT.blocked)}
				</Checkbox>
				{draft.blocked && (
					<div className={styles.rowGrow} data-flx="forge.board.card-fields-form.row-grow">
						<Input
							value={draft.blockedReason}
							maxLength={CARD_LIMITS.blockedReason}
							placeholder={i18n._(CARD_TEXT.blockedReason)}
							aria-label={i18n._(CARD_TEXT.blockedReason)}
							disabled={readOnly}
							onChange={(event) => setDraft((d) => ({...d, blockedReason: event.target.value}))}
							data-flx="forge.board.card-fields-form.input.set-draft--2"
						/>
					</div>
				)}
			</div>
			<div className={styles.wide} data-flx="forge.board.card-fields-form.wide--4">
				<Textarea
					label={i18n._(CARD_TEXT.notes)}
					value={draft.notes}
					maxLength={CARD_LIMITS.notes}
					showCharacterCount={!readOnly}
					minRows={3}
					maxRows={14}
					disabled={readOnly}
					onChange={(event) => setDraft((d) => ({...d, notes: event.target.value}))}
					data-flx="forge.board.card-fields-form.textarea.set-draft"
				/>
			</div>
			<div className={styles.wide} data-flx="forge.board.card-fields-form.wide--5">
				<Input
					label={i18n._(CARD_TEXT.tags)}
					value={draft.tags}
					disabled={readOnly}
					onChange={(event) => setDraft((d) => ({...d, tags: event.target.value}))}
					data-flx="forge.board.card-fields-form.input.set-draft--3"
				/>
			</div>
		</div>
	);
}
