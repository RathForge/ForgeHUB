// SPDX-License-Identifier: AGPL-3.0-or-later

import * as Modal from '@app/features/app/components/dialogs/Modal';
import {archiveCard, createCard, fetchBoard, fetchCard, updateCard} from '@app/features/forge/board/BoardCommands';
import {
	CARD_LIMITS,
	cardChanges,
	fieldsOfCard,
	newCardFields,
	validateCard,
} from '@app/features/forge/board/BoardHelpers';
import {ImageFileError, imageFileToDataUrl} from '@app/features/forge/board/BoardImages';
import BoardStore from '@app/features/forge/board/BoardStore';
import {BOARD_TEXT, CARD_TEXT, cardProblemText, failureText} from '@app/features/forge/board/BoardText';
import {ChildrenSection, CommentsSection} from '@app/features/forge/board/CardComments';
import {type Draft, draftOf, fieldsOf, keyed, type SetDraft} from '@app/features/forge/board/CardDraft';
import styles from '@app/features/forge/board/CardEditModal.module.css';
import {CardFieldsForm} from '@app/features/forge/board/CardFieldsForm';
import {
	ChecklistSection,
	ImagesSection,
	LinksSection,
	PagesSection,
	PullRequestsSection,
} from '@app/features/forge/board/CardSections';
import {
	type ForgeFailure,
	fetchProject,
	forgeFailureOf,
	isConflict,
} from '@app/features/forge/projects/ProjectCommands';
import {can, canEditCard} from '@app/features/forge/projects/ProjectHelpers';
import {formatWhen, nameOf} from '@app/features/forge/projects/ProjectParts';
import ProjectStore from '@app/features/forge/projects/ProjectStore';
import ProjectsStore from '@app/features/forge/projects/ProjectsStore';
import type {BoardResponse, Card, CardImage, Comment, Permission} from '@app/features/forge/projects/ProjectTypes';
import TasksStore from '@app/features/forge/projects/TasksStore';
import {CANCEL_DESCRIPTOR, CLOSE_DESCRIPTOR} from '@app/features/i18n/utils/CommonMessageDescriptors';
import {Button} from '@app/features/ui/button/Button';
import * as ModalCommands from '@app/features/ui/commands/ModalCommands';
import {Spinner} from '@app/features/ui/components/Spinner';
import type {I18n} from '@lingui/core';
import {useLingui} from '@lingui/react/macro';
import {observer} from 'mobx-react-lite';
import type React from 'react';
import {useCallback, useEffect, useRef, useState} from 'react';

export interface CardModalTarget {
	slug: string;
	/** Open this card; without it the dialog creates one. */
	number?: number;
	/** Starting stage and area for a new card. */
	preset?: {stage: string; area: string};
	/** Opens another card of the same project (a sub-card), on top of this one. */
	onOpenCard?: (number: number) => void;
}

interface CardContext {
	board: BoardResponse;
	permissions: ReadonlyArray<Permission>;
}

/** The board's stages, areas, servers and people for the pickers, and the person's permissions in the project. */
async function loadContext(slug: string): Promise<CardContext> {
	const board = BoardStore.slug === slug && BoardStore.board ? BoardStore.board : fetchBoard(slug);
	const known =
		ProjectStore.slug === slug && ProjectStore.detail
			? ProjectStore.permissions
			: ProjectsStore.summary(slug)?.my_permissions;
	const permissions = known ?? fetchProject(slug).then((detail) => detail.project.my_permissions);
	const [loadedBoard, loadedPermissions] = await Promise.all([board, permissions]);
	return {board: loadedBoard, permissions: loadedPermissions};
}

/** After a change: the board and My tasks show it. */
function cardsChanged(slug: string): void {
	BoardStore.refreshIfOpen(slug);
	TasksStore.refreshIfLoaded();
}

type Problem = {kind: 'text'; text: string} | {kind: 'conflict'};

function imageErrorText(i18n: I18n, error: unknown): string {
	if (error instanceof ImageFileError) {
		return i18n._(error.problem === 'unsupported' ? CARD_TEXT.imageUnsupported : CARD_TEXT.imageTooBig);
	}
	return i18n._(CARD_TEXT.imageReadFailed);
}

export const CardEditModal = observer(function CardEditModal({slug, number, preset, onOpenCard}: CardModalTarget) {
	const {i18n} = useLingui();
	const [context, setContext] = useState<CardContext | null>(null);
	const [card, setCard] = useState<Card | null>(null);
	const [comments, setComments] = useState<Array<Comment>>([]);
	const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
	const [loadFailure, setLoadFailure] = useState<ForgeFailure | null>(null);
	const [draft, setDraftState] = useState<Draft>(() => draftOf(newCardFields(preset?.stage ?? '', preset?.area ?? '')));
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
		setLoadState('loading');
		setProblem(null);
		try {
			const [loadedContext, loadedCard] = await Promise.all([
				loadContext(slug),
				number == null ? Promise.resolve(null) : fetchCard(slug, number),
			]);
			if (!mounted.current) return;
			setContext(loadedContext);
			setCard(loadedCard);
			if (loadedCard) {
				setDraftState(draftOf(fieldsOfCard(loadedCard)));
				setComments(loadedCard.comments);
			} else {
				setDraftState((d) => (d.stage ? d : {...d, stage: loadedContext.board.stages[0]?.id ?? ''}));
			}
			setLoadState('ready');
		} catch (error) {
			if (!mounted.current) return;
			setLoadFailure(forgeFailureOf(error));
			setLoadState('error');
		}
	}, [slug, number]);
	useEffect(() => {
		void load();
	}, [load]);

	const meId = ProjectsStore.meId;
	const permissions = context?.permissions ?? [];
	const canEdit = card ? canEditCard(permissions, card, meId) : can(permissions, 'cards.create');
	const readOnly = !canEdit;

	const addFiles = async (files: Array<File>) => {
		if (draft.images.length + files.length > CARD_LIMITS.images) {
			setProblem({kind: 'text', text: cardProblemText(i18n, {code: 'too_many_images', max: CARD_LIMITS.images})});
			return;
		}
		setProcessingImages(true);
		setProblem(null);
		try {
			const added: Array<CardImage> = [];
			for (const file of files) {
				added.push({src: await imageFileToDataUrl(file), caption: file.name.slice(0, CARD_LIMITS.caption)});
			}
			if (!mounted.current) return;
			setDraft((d) => ({...d, images: [...d.images, ...added.map(keyed)].slice(0, CARD_LIMITS.images)}));
		} catch (error) {
			if (mounted.current) setProblem({kind: 'text', text: imageErrorText(i18n, error)});
		} finally {
			if (mounted.current) setProcessingImages(false);
		}
	};

	const save = async (event?: React.FormEvent) => {
		event?.preventDefault();
		if (saving || readOnly) return;
		if (processingImages) {
			setProblem({kind: 'text', text: i18n._(CARD_TEXT.waitForImages)});
			return;
		}
		const fields = fieldsOf(draft);
		const invalid = validateCard(fields);
		if (invalid) {
			setProblem({kind: 'text', text: cardProblemText(i18n, invalid)});
			return;
		}
		setSaving(true);
		setProblem(null);
		try {
			if (card) {
				const changes = cardChanges(card, fields);
				if (Object.keys(changes).length > 0) {
					await updateCard(slug, card.number, {...changes, revision: card.revision});
				}
			} else {
				await createCard(slug, fields);
			}
			cardsChanged(slug);
			ModalCommands.pop();
		} catch (error) {
			const failure = forgeFailureOf(error);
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
			await archiveCard(slug, card.number);
			cardsChanged(slug);
			ModalCommands.pop();
		} catch (error) {
			if (!mounted.current) return;
			setProblem({kind: 'text', text: failureText(i18n, forgeFailureOf(error), CARD_TEXT.saveFailed)});
			setConfirmArchive(false);
		} finally {
			if (mounted.current) setArchiving(false);
		}
	};

	let headingText = CARD_TEXT.newTitle;
	if (number != null) headingText = canEdit ? CARD_TEXT.editTitle : CARD_TEXT.viewTitle;
	const heading = i18n._(headingText);
	const title = card ? `${card.ref} · ${heading}` : heading;

	if (loadState !== 'ready' || !context) {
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

	const sectionProps = {draft, setDraft, readOnly};
	return (
		<Modal.Root size="large" centered data-flx="forge.board.card-edit-modal.modal-root--2">
			<form className={styles.form} onSubmit={save} noValidate data-flx="forge.board.card-edit-modal.form.save">
				<Modal.Header title={title} data-flx="forge.board.card-edit-modal.modal-header--2" />
				<Modal.Content data-flx="forge.board.card-edit-modal.modal-content--2">
					<Modal.ContentLayout data-flx="forge.board.card-edit-modal.modal-content-layout">
						{readOnly && card && (
							<p className={styles.note} data-flx="forge.board.card-edit-modal.note">
								{i18n._(CARD_TEXT.readOnly)}
							</p>
						)}
						<CardFieldsForm
							draft={draft}
							setDraft={setDraft}
							board={context.board}
							card={card}
							readOnly={readOnly}
							canMove={can(permissions, 'cards.move')}
							data-flx="forge.board.card-edit-modal.card-fields-form"
						/>
						<ChecklistSection data-flx="forge.board.card-edit-modal.checklist-section" {...sectionProps} />
						<LinksSection data-flx="forge.board.card-edit-modal.links-section" {...sectionProps} />
						<PullRequestsSection data-flx="forge.board.card-edit-modal.pull-requests-section" {...sectionProps} />
						<ImagesSection
							data-flx="forge.board.card-edit-modal.images-section"
							{...sectionProps}
							processing={processingImages}
							onFiles={(files) => void addFiles(files)}
						/>
						{card && <PagesSection slug={slug} card={card} data-flx="forge.board.card-edit-modal.pages-section" />}
						{card && onOpenCard && (
							<ChildrenSection
								card={card}
								onOpen={onOpenCard}
								data-flx="forge.board.card-edit-modal.children-section"
							/>
						)}
						<CommentsSection
							slug={slug}
							card={card}
							comments={comments}
							onChange={setComments}
							canComment={can(permissions, 'cards.comment')}
							permissions={permissions}
							meId={meId}
							data-flx="forge.board.card-edit-modal.comments-section.set-comments"
						/>
						{card && (
							<p className={styles.hint} data-flx="forge.board.card-edit-modal.hint">
								{i18n._(CARD_TEXT.created, {name: nameOf(i18n, card.created_by), date: formatWhen(card.created_at)})}
							</p>
						)}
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
						can(permissions, 'cards.archive') &&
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
							{i18n._(readOnly ? CLOSE_DESCRIPTOR : CANCEL_DESCRIPTOR)}
						</Button>
						{!readOnly && (
							<Button
								variant="primary"
								type="submit"
								submitting={saving}
								data-flx="forge.board.card-edit-modal.button.submit"
							>
								{i18n._(CARD_TEXT.save)}
							</Button>
						)}
					</div>
				</Modal.Footer>
			</form>
		</Modal.Root>
	);
});
