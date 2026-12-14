// SPDX-License-Identifier: AGPL-3.0-or-later

import * as Modal from '@app/features/app/components/dialogs/Modal';
import {
	archiveCard,
	type BoardFailure,
	boardFailureOf,
	createCard,
	fetchCard,
	isConflict,
	updateCard,
} from '@app/features/forge/board/BoardCommands';
import {
	cleanFields,
	emptyDetails,
	httpAddress,
	imageDisplaySrc,
	parseTags,
	validateCard,
} from '@app/features/forge/board/BoardHelpers';
import {ImageFileError, imageFileToDataUrl} from '@app/features/forge/board/BoardImages';
import BoardStore from '@app/features/forge/board/BoardStore';
import {
	BOARD_TEXT,
	CARD_TEXT,
	cardProblemText,
	failureText,
	PRIORITY_TEXT,
	STAGE_TEXT,
} from '@app/features/forge/board/BoardText';
import {
	BOARD_LIMITS,
	type Card,
	type CardFields,
	type CardImage,
	type CardLink,
	type ChecklistItem,
	IMAGE_FILE_TYPES,
	PRIORITIES,
	type Priority,
	STAGES,
	type StageId,
} from '@app/features/forge/board/BoardTypes';
import styles from '@app/features/forge/board/CardEditModal.module.css';
import {openImagePreview} from '@app/features/forge/board/ImagePreviewModal';
import {CANCEL_DESCRIPTOR} from '@app/features/i18n/utils/CommonMessageDescriptors';
import {openExternalUrlWithWarning} from '@app/features/messaging/utils/ExternalLinkUtils';
import {Button} from '@app/features/ui/button/Button';
import {Checkbox} from '@app/features/ui/checkbox/Checkbox';
import * as ModalCommands from '@app/features/ui/commands/ModalCommands';
import {Combobox} from '@app/features/ui/components/form/FormCombobox';
import {Input, Textarea} from '@app/features/ui/components/form/FormInput';
import {Spinner} from '@app/features/ui/components/Spinner';
import type {I18n} from '@lingui/core';
import {useLingui} from '@lingui/react/macro';
import {ArrowSquareOutIcon, ImageIcon, PaperclipIcon, PlusIcon, TrashIcon} from '@phosphor-icons/react';
import {observer} from 'mobx-react-lite';
import type React from 'react';
import {useCallback, useEffect, useRef, useState} from 'react';

export interface CardModalTarget {
	/** Edit this card; without it the dialog creates one. */
	cardId?: string;
	/** Starting stage and area for a new card ('' area means the first one). */
	preset?: {stage: StageId; area: string};
}

type Keyed<T> = T & {key: number};

interface Draft {
	title: string;
	area: string;
	stage: StageId;
	owner: string;
	due: string;
	notes: string;
	priority: Priority;
	tags: string;
	checklist: Array<Keyed<ChecklistItem>>;
	links: Array<Keyed<CardLink>>;
	images: Array<Keyed<CardImage>>;
}

let nextRowKey = 1;
const keyed = <T extends object>(item: T): Keyed<T> => ({...item, key: nextRowKey++});

function draftFromCard(card: Card): Draft {
	const details = {...emptyDetails(), ...card.details};
	return {
		title: card.title,
		area: card.area,
		stage: card.stage,
		owner: card.owner,
		due: card.due,
		notes: card.notes,
		priority: details.priority,
		tags: details.tags.join(', '),
		checklist: details.checklist.map(keyed),
		links: details.links.map(keyed),
		images: details.images.map(keyed),
	};
}

function newDraft(preset: CardModalTarget['preset']): Draft {
	return {
		title: '',
		area: preset?.area || BoardStore.areas[0] || '',
		stage: preset?.stage ?? 'ideas',
		owner: '',
		due: '',
		notes: '',
		priority: 'normal',
		tags: '',
		checklist: [],
		links: [],
		images: [],
	};
}

const unkey = <T extends object>({key: _key, ...item}: Keyed<T>): T => item as unknown as T;

function fieldsFromDraft(draft: Draft): CardFields {
	return cleanFields({
		title: draft.title,
		area: draft.area,
		stage: draft.stage,
		owner: draft.owner,
		due: draft.due,
		notes: draft.notes,
		details: {
			priority: draft.priority,
			tags: parseTags(draft.tags),
			checklist: draft.checklist.map(unkey),
			links: draft.links.map(unkey),
			images: draft.images.map(unkey),
		},
	});
}

type Problem = {kind: 'text'; text: string} | {kind: 'conflict'};

function imageErrorText(i18n: I18n, error: unknown): string {
	if (error instanceof ImageFileError) {
		return i18n._(error.problem === 'unsupported' ? CARD_TEXT.imageUnsupported : CARD_TEXT.imageTooBig);
	}
	return i18n._(CARD_TEXT.imageReadFailed);
}

type SetDraft = (update: (draft: Draft) => Draft) => void;

function RemoveButton({onClick}: {onClick: () => void}) {
	const {i18n} = useLingui();
	return (
		<Button
			variant="ghost"
			small
			square
			icon={<TrashIcon size={16} data-flx="forge.board.card-edit-modal.remove-button.trash-icon" />}
			aria-label={i18n._(CARD_TEXT.remove)}
			onClick={onClick}
			data-flx="forge.board.card-edit-modal.remove-button.button.click"
		/>
	);
}

function ChecklistSection({draft, setDraft}: {draft: Draft; setDraft: SetDraft}) {
	const {i18n} = useLingui();
	const update = (key: number, change: Partial<ChecklistItem>) =>
		setDraft((d) => ({...d, checklist: d.checklist.map((item) => (item.key === key ? {...item, ...change} : item))}));
	return (
		<section className={styles.section} data-flx="forge.board.card-edit-modal.checklist-section.section">
			<h3 className={styles.sectionTitle} data-flx="forge.board.card-edit-modal.checklist-section.section-title">
				{i18n._(CARD_TEXT.checklist)}
			</h3>
			{draft.checklist.map((item) => (
				<div key={item.key} className={styles.row} data-flx="forge.board.card-edit-modal.checklist-section.row">
					<Checkbox
						checked={item.done}
						onChange={(done) => update(item.key, {done})}
						aria-label={i18n._(CARD_TEXT.taskDone)}
						data-flx="forge.board.card-edit-modal.checklist-section.checkbox.update"
					/>
					<div className={styles.rowGrow} data-flx="forge.board.card-edit-modal.checklist-section.row-grow">
						<Input
							value={item.text}
							maxLength={BOARD_LIMITS.checklistText}
							placeholder={i18n._(CARD_TEXT.task)}
							onChange={(event) => update(item.key, {text: event.target.value})}
							data-flx="forge.board.card-edit-modal.checklist-section.input.update"
						/>
					</div>
					<RemoveButton
						onClick={() => setDraft((d) => ({...d, checklist: d.checklist.filter((row) => row.key !== item.key)}))}
						data-flx="forge.board.card-edit-modal.checklist-section.remove-button.set-draft"
					/>
				</div>
			))}
			<div className={styles.rowActions} data-flx="forge.board.card-edit-modal.checklist-section.row-actions">
				<Button
					variant="secondary"
					small
					leftIcon={<PlusIcon size={14} data-flx="forge.board.card-edit-modal.checklist-section.plus-icon" />}
					disabled={draft.checklist.length >= BOARD_LIMITS.checklist}
					onClick={() => setDraft((d) => ({...d, checklist: [...d.checklist, keyed({text: '', done: false})]}))}
					data-flx="forge.board.card-edit-modal.checklist-section.button.set-draft"
				>
					{i18n._(CARD_TEXT.addTask)}
				</Button>
			</div>
		</section>
	);
}

function LinksSection({draft, setDraft}: {draft: Draft; setDraft: SetDraft}) {
	const {i18n} = useLingui();
	const update = (key: number, change: Partial<CardLink>) =>
		setDraft((d) => ({...d, links: d.links.map((link) => (link.key === key ? {...link, ...change} : link))}));
	return (
		<section className={styles.section} data-flx="forge.board.card-edit-modal.links-section.section">
			<h3 className={styles.sectionTitle} data-flx="forge.board.card-edit-modal.links-section.section-title">
				{i18n._(CARD_TEXT.links)}
			</h3>
			{draft.links.map((link) => {
				const address = httpAddress(link.url);
				return (
					<div key={link.key} className={styles.row} data-flx="forge.board.card-edit-modal.links-section.row">
						<div className={styles.rowGrow} data-flx="forge.board.card-edit-modal.links-section.row-grow">
							<Input
								value={link.label}
								maxLength={BOARD_LIMITS.linkLabel}
								placeholder={i18n._(CARD_TEXT.linkLabel)}
								onChange={(event) => update(link.key, {label: event.target.value})}
								data-flx="forge.board.card-edit-modal.links-section.input.update"
							/>
						</div>
						<div className={styles.rowGrow} data-flx="forge.board.card-edit-modal.links-section.row-grow--2">
							<Input
								type="url"
								value={link.url}
								maxLength={BOARD_LIMITS.linkUrl}
								placeholder={i18n._(CARD_TEXT.linkUrl)}
								onChange={(event) => update(link.key, {url: event.target.value})}
								data-flx="forge.board.card-edit-modal.links-section.input.update.url"
							/>
						</div>
						<Button
							variant="secondary"
							small
							disabled={!address}
							leftIcon={
								<ArrowSquareOutIcon
									size={14}
									data-flx="forge.board.card-edit-modal.links-section.arrow-square-out-icon"
								/>
							}
							onClick={() => openExternalUrlWithWarning(address)}
							data-flx="forge.board.card-edit-modal.links-section.button.open-external-url-with-warning"
						>
							{i18n._(CARD_TEXT.openLink)}
						</Button>
						<RemoveButton
							onClick={() => setDraft((d) => ({...d, links: d.links.filter((row) => row.key !== link.key)}))}
							data-flx="forge.board.card-edit-modal.links-section.remove-button.set-draft"
						/>
					</div>
				);
			})}
			<div className={styles.rowActions} data-flx="forge.board.card-edit-modal.links-section.row-actions">
				<Button
					variant="secondary"
					small
					leftIcon={<PlusIcon size={14} data-flx="forge.board.card-edit-modal.links-section.plus-icon" />}
					disabled={draft.links.length >= BOARD_LIMITS.links}
					onClick={() => setDraft((d) => ({...d, links: [...d.links, keyed({label: '', url: ''})]}))}
					data-flx="forge.board.card-edit-modal.links-section.button.set-draft"
				>
					{i18n._(CARD_TEXT.addLink)}
				</Button>
			</div>
		</section>
	);
}

function ImagesSection({
	draft,
	setDraft,
	processing,
	onFiles,
}: {
	draft: Draft;
	setDraft: SetDraft;
	processing: boolean;
	onFiles: (files: Array<File>) => void;
}) {
	const {i18n} = useLingui();
	const fileInputRef = useRef<HTMLInputElement | null>(null);
	const full = draft.images.length >= BOARD_LIMITS.images;
	const update = (key: number, change: Partial<CardImage>) =>
		setDraft((d) => ({...d, images: d.images.map((image) => (image.key === key ? {...image, ...change} : image))}));
	return (
		<section className={styles.section} data-flx="forge.board.card-edit-modal.images-section.section">
			<h3 className={styles.sectionTitle} data-flx="forge.board.card-edit-modal.images-section.section-title">
				{i18n._(CARD_TEXT.images)}
			</h3>
			{draft.images.map((image) => {
				const shown = imageDisplaySrc(image.src);
				const alt = image.caption.trim() || i18n._(CARD_TEXT.attachedImage);
				const attached = image.src.startsWith('data:');
				return (
					<div key={image.key} className={styles.row} data-flx="forge.board.card-edit-modal.images-section.row">
						{shown ? (
							<button
								type="button"
								className={styles.thumbButton}
								aria-label={`${i18n._(CARD_TEXT.enlarge)}: ${alt}`}
								onClick={() => openImagePreview(shown, alt)}
								data-flx="forge.board.card-edit-modal.images-section.thumb-button.open-image-preview"
							>
								<img
									className={styles.thumb}
									src={shown}
									alt=""
									loading="lazy"
									referrerPolicy="no-referrer"
									data-flx="forge.board.card-edit-modal.images-section.thumb"
								/>
							</button>
						) : (
							<span
								className={styles.thumbButton}
								aria-hidden
								data-flx="forge.board.card-edit-modal.images-section.thumb-button"
							>
								<ImageIcon size={20} data-flx="forge.board.card-edit-modal.images-section.image-icon" />
							</span>
						)}
						{!attached && (
							<div className={styles.rowGrow} data-flx="forge.board.card-edit-modal.images-section.row-grow">
								<Input
									type="url"
									value={image.src}
									maxLength={BOARD_LIMITS.linkUrl}
									placeholder={i18n._(CARD_TEXT.imageUrl)}
									onChange={(event) => update(image.key, {src: event.target.value})}
									data-flx="forge.board.card-edit-modal.images-section.input.update.url"
								/>
							</div>
						)}
						<div className={styles.rowGrow} data-flx="forge.board.card-edit-modal.images-section.row-grow--2">
							<Input
								value={image.caption}
								maxLength={BOARD_LIMITS.imageCaption}
								placeholder={i18n._(CARD_TEXT.caption)}
								onChange={(event) => update(image.key, {caption: event.target.value})}
								data-flx="forge.board.card-edit-modal.images-section.input.update"
							/>
						</div>
						<RemoveButton
							onClick={() => setDraft((d) => ({...d, images: d.images.filter((row) => row.key !== image.key)}))}
							data-flx="forge.board.card-edit-modal.images-section.remove-button.set-draft"
						/>
					</div>
				);
			})}
			<div className={styles.rowActions} data-flx="forge.board.card-edit-modal.images-section.row-actions">
				<Button
					variant="secondary"
					small
					leftIcon={<PaperclipIcon size={14} data-flx="forge.board.card-edit-modal.images-section.paperclip-icon" />}
					disabled={full || processing}
					submitting={processing}
					onClick={() => fileInputRef.current?.click()}
					data-flx="forge.board.card-edit-modal.images-section.button.click"
				>
					{i18n._(CARD_TEXT.attachFiles)}
				</Button>
				<Button
					variant="secondary"
					small
					leftIcon={<PlusIcon size={14} data-flx="forge.board.card-edit-modal.images-section.plus-icon" />}
					disabled={full}
					onClick={() => setDraft((d) => ({...d, images: [...d.images, keyed({src: '', caption: ''})]}))}
					data-flx="forge.board.card-edit-modal.images-section.button.set-draft"
				>
					{i18n._(CARD_TEXT.addImageUrl)}
				</Button>
				{processing && (
					<span className={styles.hint} data-flx="forge.board.card-edit-modal.images-section.hint">
						{i18n._(CARD_TEXT.processingImages)}
					</span>
				)}
				<input
					ref={fileInputRef}
					type="file"
					accept={IMAGE_FILE_TYPES.join(',')}
					multiple
					hidden
					aria-hidden
					onChange={(event) => {
						const files = Array.from(event.target.files ?? []);
						event.target.value = '';
						if (files.length) onFiles(files);
					}}
					data-flx="forge.board.card-edit-modal.images-section.input.file"
				/>
			</div>
		</section>
	);
}

export const CardEditModal = observer(function CardEditModal({cardId, preset}: CardModalTarget) {
	const {i18n} = useLingui();
	const [card, setCard] = useState<Card | null>(null);
	const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>(cardId ? 'loading' : 'ready');
	const [loadFailure, setLoadFailure] = useState<BoardFailure | null>(null);
	const [draft, setDraftState] = useState<Draft>(() => newDraft(preset));
	const [problem, setProblem] = useState<Problem | null>(null);
	const [saving, setSaving] = useState(false);
	const [processingImages, setProcessingImages] = useState(false);
	const [confirmArchive, setConfirmArchive] = useState(false);
	const [archiving, setArchiving] = useState(false);
	const mounted = useRef(true);
	useEffect(
		() => () => {
			mounted.current = false;
		},
		[],
	);
	const setDraft: SetDraft = useCallback((update) => setDraftState(update), []);

	const load = useCallback(async () => {
		if (!cardId) return;
		setLoadState('loading');
		setProblem(null);
		try {
			const loaded = await fetchCard(cardId);
			if (!mounted.current) return;
			setCard(loaded);
			setDraftState(draftFromCard(loaded));
			setLoadState('ready');
		} catch (error) {
			if (!mounted.current) return;
			setLoadFailure(boardFailureOf(error));
			setLoadState('error');
		}
	}, [cardId]);
	useEffect(() => {
		void load();
	}, [load]);

	const addFiles = async (files: Array<File>) => {
		if (draft.images.length + files.length > BOARD_LIMITS.images) {
			setProblem({
				kind: 'text',
				text: cardProblemText(i18n, {code: 'too_many_images', max: BOARD_LIMITS.images}),
			});
			return;
		}
		setProcessingImages(true);
		setProblem(null);
		try {
			const added: Array<CardImage> = [];
			for (const file of files) {
				added.push({src: await imageFileToDataUrl(file), caption: file.name.slice(0, BOARD_LIMITS.imageCaption)});
			}
			if (!mounted.current) return;
			setDraft((d) => ({...d, images: [...d.images, ...added.map(keyed)].slice(0, BOARD_LIMITS.images)}));
		} catch (error) {
			if (mounted.current) setProblem({kind: 'text', text: imageErrorText(i18n, error)});
		} finally {
			if (mounted.current) setProcessingImages(false);
		}
	};

	const save = async (event?: React.FormEvent) => {
		event?.preventDefault();
		if (saving) return;
		if (processingImages) {
			setProblem({kind: 'text', text: i18n._(CARD_TEXT.waitForImages)});
			return;
		}
		const fields = fieldsFromDraft(draft);
		const invalid = validateCard(fields);
		if (invalid) {
			setProblem({kind: 'text', text: cardProblemText(i18n, invalid)});
			return;
		}
		setSaving(true);
		setProblem(null);
		try {
			if (card) await updateCard(card.id, {revision: card.revision, ...fields});
			else await createCard(fields);
			void BoardStore.refresh();
			ModalCommands.pop();
		} catch (error) {
			const failure = boardFailureOf(error);
			if (!mounted.current) return;
			setProblem(
				isConflict(failure)
					? {kind: 'conflict'}
					: {kind: 'text', text: failureText(i18n, failure, CARD_TEXT.saveFailed)},
			);
		} finally {
			if (mounted.current) setSaving(false);
		}
	};

	const archive = async () => {
		if (!card) return;
		setArchiving(true);
		setProblem(null);
		try {
			await archiveCard(card.id);
			void BoardStore.refresh();
			ModalCommands.pop();
		} catch (error) {
			if (!mounted.current) return;
			setProblem({kind: 'text', text: failureText(i18n, boardFailureOf(error), CARD_TEXT.saveFailed)});
			setConfirmArchive(false);
		} finally {
			if (mounted.current) setArchiving(false);
		}
	};

	const title = i18n._(cardId ? CARD_TEXT.editTitle : CARD_TEXT.newTitle);

	if (loadState !== 'ready') {
		return (
			<Modal.Root size="medium" centered data-flx="forge.board.card-edit-modal.modal-root">
				<Modal.Header title={title} data-flx="forge.board.card-edit-modal.modal-header" />
				<Modal.Content data-flx="forge.board.card-edit-modal.modal-content">
					<div
						className={styles.loading}
						aria-busy={loadState === 'loading'}
						data-flx="forge.board.card-edit-modal.loading"
					>
						{loadState === 'loading' ? (
							<>
								<Spinner data-flx="forge.board.card-edit-modal.spinner" />
								<span data-flx="forge.board.card-edit-modal.span">{i18n._(CARD_TEXT.loading)}</span>
							</>
						) : (
							<p className={styles.error} role="alert" data-flx="forge.board.card-edit-modal.error">
								{failureText(i18n, loadFailure, BOARD_TEXT.cardOpenFailed)}
							</p>
						)}
					</div>
				</Modal.Content>
				<Modal.Footer data-flx="forge.board.card-edit-modal.modal-footer">
					<Button variant="secondary" onClick={ModalCommands.pop} data-flx="forge.board.card-edit-modal.button.pop">
						{i18n._(CANCEL_DESCRIPTOR)}
					</Button>
					{loadState === 'error' && (
						<Button variant="primary" onClick={() => void load()} data-flx="forge.board.card-edit-modal.button">
							{i18n._(BOARD_TEXT.retry)}
						</Button>
					)}
				</Modal.Footer>
			</Modal.Root>
		);
	}

	const areaOptions = [...BoardStore.areas];
	if (draft.area && !areaOptions.includes(draft.area)) areaOptions.unshift(draft.area);
	return (
		<Modal.Root size="large" centered data-flx="forge.board.card-edit-modal.modal-root--2">
			<form className={styles.form} onSubmit={save} noValidate data-flx="forge.board.card-edit-modal.form.save">
				<Modal.Header title={title} data-flx="forge.board.card-edit-modal.modal-header--2" />
				<Modal.Content data-flx="forge.board.card-edit-modal.modal-content--2">
					<Modal.ContentLayout data-flx="forge.board.card-edit-modal.modal-content-layout">
						<div className={styles.grid} data-flx="forge.board.card-edit-modal.grid">
							<div className={styles.wide} data-flx="forge.board.card-edit-modal.wide">
								<Input
									label={i18n._(CARD_TEXT.title)}
									value={draft.title}
									maxLength={BOARD_LIMITS.title}
									onChange={(event) => setDraft((d) => ({...d, title: event.target.value}))}
									autoFocus={!cardId}
									required
									data-flx="forge.board.card-edit-modal.input.set-draft"
								/>
							</div>
							<Combobox<string>
								label={i18n._(CARD_TEXT.area)}
								value={draft.area}
								options={areaOptions.map((area) => ({value: area, label: area}))}
								onChange={(area) => setDraft((d) => ({...d, area}))}
								isSearchable={false}
								data-flx="forge.board.card-edit-modal.combobox.set-draft"
							/>
							<Combobox<StageId>
								label={i18n._(CARD_TEXT.stage)}
								value={draft.stage}
								options={STAGES.map((stage) => ({value: stage, label: i18n._(STAGE_TEXT[stage])}))}
								onChange={(stage) => setDraft((d) => ({...d, stage}))}
								isSearchable={false}
								data-flx="forge.board.card-edit-modal.combobox.set-draft--2"
							/>
							<Input
								label={i18n._(CARD_TEXT.owner)}
								value={draft.owner}
								maxLength={BOARD_LIMITS.owner}
								onChange={(event) => setDraft((d) => ({...d, owner: event.target.value}))}
								data-flx="forge.board.card-edit-modal.input.set-draft--2"
							/>
							<Input
								label={i18n._(CARD_TEXT.due)}
								type="date"
								value={draft.due}
								onChange={(event) => setDraft((d) => ({...d, due: event.target.value}))}
								data-flx="forge.board.card-edit-modal.input.set-draft.date"
							/>
							<div className={styles.wide} data-flx="forge.board.card-edit-modal.wide--2">
								<Textarea
									label={i18n._(CARD_TEXT.notes)}
									value={draft.notes}
									maxLength={BOARD_LIMITS.notes}
									showCharacterCount
									minRows={3}
									maxRows={12}
									onChange={(event) => setDraft((d) => ({...d, notes: event.target.value}))}
									data-flx="forge.board.card-edit-modal.textarea.set-draft"
								/>
							</div>
							<Combobox<Priority>
								label={i18n._(CARD_TEXT.priority)}
								value={draft.priority}
								options={PRIORITIES.map((priority) => ({value: priority, label: i18n._(PRIORITY_TEXT[priority])}))}
								onChange={(priority) => setDraft((d) => ({...d, priority}))}
								isSearchable={false}
								data-flx="forge.board.card-edit-modal.combobox.set-draft--3"
							/>
							<Input
								label={i18n._(CARD_TEXT.tags)}
								value={draft.tags}
								onChange={(event) => setDraft((d) => ({...d, tags: event.target.value}))}
								data-flx="forge.board.card-edit-modal.input.set-draft--3"
							/>
							<div className={styles.wide} data-flx="forge.board.card-edit-modal.wide--3">
								<ChecklistSection
									draft={draft}
									setDraft={setDraft}
									data-flx="forge.board.card-edit-modal.checklist-section"
								/>
							</div>
							<div className={styles.wide} data-flx="forge.board.card-edit-modal.wide--4">
								<LinksSection draft={draft} setDraft={setDraft} data-flx="forge.board.card-edit-modal.links-section" />
							</div>
							<div className={styles.wide} data-flx="forge.board.card-edit-modal.wide--5">
								<ImagesSection
									draft={draft}
									setDraft={setDraft}
									processing={processingImages}
									onFiles={(files) => void addFiles(files)}
									data-flx="forge.board.card-edit-modal.images-section"
								/>
							</div>
						</div>
						{problem && (
							<div className={styles.error} role="alert" data-flx="forge.board.card-edit-modal.error--2">
								{problem.kind === 'conflict' ? (
									<>
										<span data-flx="forge.board.card-edit-modal.span--2">{i18n._(CARD_TEXT.conflict)}</span>
										<Button
											variant="secondary"
											small
											onClick={() => void load()}
											data-flx="forge.board.card-edit-modal.button--2"
										>
											{i18n._(CARD_TEXT.reload)}
										</Button>
									</>
								) : (
									<span data-flx="forge.board.card-edit-modal.span--3">{problem.text}</span>
								)}
							</div>
						)}
					</Modal.ContentLayout>
				</Modal.Content>
				<Modal.Footer className={styles.footer} data-flx="forge.board.card-edit-modal.footer">
					{card &&
						(confirmArchive ? (
							<div className={styles.archiveConfirm} data-flx="forge.board.card-edit-modal.archive-confirm">
								<span data-flx="forge.board.card-edit-modal.span--4">{i18n._(CARD_TEXT.archiveConfirm)}</span>
								<Button
									variant="danger"
									small
									submitting={archiving}
									onClick={() => void archive()}
									data-flx="forge.board.card-edit-modal.button--3"
								>
									{i18n._(CARD_TEXT.archive)}
								</Button>
								<Button
									variant="ghost"
									small
									onClick={() => setConfirmArchive(false)}
									data-flx="forge.board.card-edit-modal.button.set-confirm-archive"
								>
									{i18n._(CANCEL_DESCRIPTOR)}
								</Button>
							</div>
						) : (
							<Button
								variant="ghost"
								onClick={() => setConfirmArchive(true)}
								data-flx="forge.board.card-edit-modal.button.set-confirm-archive--2"
							>
								{i18n._(CARD_TEXT.archive)}
							</Button>
						))}
					<div className={styles.footerEnd} data-flx="forge.board.card-edit-modal.footer-end">
						<Button
							variant="secondary"
							onClick={ModalCommands.pop}
							data-flx="forge.board.card-edit-modal.button.pop--2"
						>
							{i18n._(CANCEL_DESCRIPTOR)}
						</Button>
						<Button
							variant="primary"
							type="submit"
							submitting={saving}
							data-flx="forge.board.card-edit-modal.button.submit"
						>
							{i18n._(CARD_TEXT.save)}
						</Button>
					</div>
				</Modal.Footer>
			</form>
		</Modal.Root>
	);
});
