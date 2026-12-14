// SPDX-License-Identifier: AGPL-3.0-or-later

import {addComment, deleteComment} from '@app/features/forge/board/BoardCommands';
import {CARD_LIMITS} from '@app/features/forge/board/BoardHelpers';
import {CARD_TEXT, COMMENT_TEXT, failureText} from '@app/features/forge/board/BoardText';
import styles from '@app/features/forge/board/CardEditModal.module.css';
import {forgeFailureOf} from '@app/features/forge/projects/ProjectCommands';
import {canDeleteComment, type PermissionSet} from '@app/features/forge/projects/ProjectHelpers';
import {formatWhen, PersonLabel} from '@app/features/forge/projects/ProjectParts';
import type {Card, Comment} from '@app/features/forge/projects/ProjectTypes';
import {Button} from '@app/features/ui/button/Button';
import {Textarea} from '@app/features/ui/components/form/FormInput';
import {useLingui} from '@lingui/react/macro';
import {TrashIcon} from '@phosphor-icons/react';
import {useState} from 'react';

/** The sub-cards of a card, read only; each opens its own card. */
export function ChildrenSection({card, onOpen}: {card: Card; onOpen: (number: number) => void}) {
	const {i18n} = useLingui();
	if (card.children.length === 0) return null;
	return (
		<section className={styles.section} data-flx="forge.board.card-comments.children-section.section">
			<h3 className={styles.sectionTitle} data-flx="forge.board.card-comments.children-section.section-title">
				{i18n._(CARD_TEXT.children)}
			</h3>
			<ul className={styles.children} data-flx="forge.board.card-comments.children-section.children">
				{card.children.map((child) => (
					<li key={child.number} data-flx="forge.board.card-comments.children-section.li">
						<button
							type="button"
							className={styles.childButton}
							onClick={() => onOpen(child.number)}
							data-flx="forge.board.card-comments.children-section.child-button.open"
						>
							<span className={styles.ref} data-flx="forge.board.card-comments.children-section.ref">
								{child.ref}
							</span>
							<span data-flx="forge.board.card-comments.children-section.span">{child.title}</span>
						</button>
					</li>
				))}
			</ul>
		</section>
	);
}

export function CommentsSection({
	slug,
	card,
	comments,
	onChange,
	canComment,
	permissions,
	meId,
}: {
	slug: string;
	/** null while creating a card: comments open once it exists. */
	card: Card | null;
	comments: Array<Comment>;
	onChange: (update: (comments: Array<Comment>) => Array<Comment>) => void;
	canComment: boolean;
	permissions: PermissionSet;
	meId: string | null;
}) {
	const {i18n} = useLingui();
	const [body, setBody] = useState('');
	const [busy, setBusy] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	if (!card) {
		return (
			<section className={styles.section} data-flx="forge.board.card-comments.comments-section.section">
				<h3 className={styles.sectionTitle} data-flx="forge.board.card-comments.comments-section.section-title">
					{i18n._(COMMENT_TEXT.heading)}
				</h3>
				<p className={styles.hint} data-flx="forge.board.card-comments.comments-section.hint">
					{i18n._(COMMENT_TEXT.saveFirst)}
				</p>
			</section>
		);
	}
	const send = async () => {
		const text = body.trim();
		if (!text || busy) return;
		setBusy(':send');
		setError(null);
		try {
			const comment = await addComment(slug, card.number, text);
			onChange((list) => [...list, comment]);
			setBody('');
		} catch (failure) {
			setError(failureText(i18n, forgeFailureOf(failure), COMMENT_TEXT.failed));
		} finally {
			setBusy(null);
		}
	};
	const remove = async (id: string) => {
		setBusy(id);
		setError(null);
		try {
			await deleteComment(slug, id);
			onChange((list) => list.filter((comment) => comment.id !== id));
		} catch (failure) {
			setError(failureText(i18n, forgeFailureOf(failure), COMMENT_TEXT.failed));
		} finally {
			setBusy(null);
		}
	};
	return (
		<section className={styles.section} data-flx="forge.board.card-comments.comments-section.section--2">
			<h3 className={styles.sectionTitle} data-flx="forge.board.card-comments.comments-section.section-title--2">
				{i18n._(COMMENT_TEXT.heading)}
			</h3>
			{comments.length === 0 && (
				<p className={styles.hint} data-flx="forge.board.card-comments.comments-section.hint--2">
					{i18n._(COMMENT_TEXT.empty)}
				</p>
			)}
			<ul className={styles.comments} data-flx="forge.board.card-comments.comments-section.comments">
				{comments.map((comment) => (
					<li key={comment.id} className={styles.comment} data-flx="forge.board.card-comments.comments-section.comment">
						<div className={styles.commentHead} data-flx="forge.board.card-comments.comments-section.comment-head">
							<PersonLabel person={comment.author} data-flx="forge.board.card-comments.comments-section.person-label" />
							<span className={styles.hint} data-flx="forge.board.card-comments.comments-section.hint--3">
								{comment.edited_at
									? `${formatWhen(comment.created_at)} ${i18n._(COMMENT_TEXT.edited)}`
									: formatWhen(comment.created_at)}
							</span>
							{canDeleteComment(permissions, comment.author.id, meId) && (
								<Button
									variant="ghost"
									small
									square
									icon={<TrashIcon size={14} data-flx="forge.board.card-comments.comments-section.trash-icon" />}
									aria-label={i18n._(COMMENT_TEXT.delete)}
									submitting={busy === comment.id}
									disabled={busy !== null}
									onClick={() => void remove(comment.id)}
									data-flx="forge.board.card-comments.comments-section.button"
								/>
							)}
						</div>
						<p className={styles.commentBody} data-flx="forge.board.card-comments.comments-section.comment-body">
							{comment.body}
						</p>
					</li>
				))}
			</ul>
			{canComment && (
				<div className={styles.commentForm} data-flx="forge.board.card-comments.comments-section.comment-form">
					<Textarea
						label={i18n._(COMMENT_TEXT.placeholder)}
						value={body}
						maxLength={CARD_LIMITS.comment}
						minRows={2}
						maxRows={8}
						onChange={(event) => setBody(event.target.value)}
						onKeyDown={(event) => {
							if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
								event.preventDefault();
								void send();
							}
						}}
						data-flx="forge.board.card-comments.comments-section.textarea.set-body"
					/>
					<div className={styles.rowActions} data-flx="forge.board.card-comments.comments-section.row-actions">
						<Button
							variant="secondary"
							small
							submitting={busy === ':send'}
							disabled={!body.trim() || busy !== null}
							onClick={() => void send()}
							data-flx="forge.board.card-comments.comments-section.button--2"
						>
							{i18n._(COMMENT_TEXT.send)}
						</Button>
					</div>
				</div>
			)}
			{error && (
				<p className={styles.error} role="alert" data-flx="forge.board.card-comments.comments-section.error">
					{error}
				</p>
			)}
		</section>
	);
}
