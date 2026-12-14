// SPDX-License-Identifier: AGPL-3.0-or-later

import type {DocReferenceLookup} from '@app/features/forge/docs/DocEditorTypes';
import {DOCS_TEXT, EDITOR_TEXT} from '@app/features/forge/docs/DocsText';
import styles from '@app/features/forge/docs/editor/DocEditor.module.css';
import {useLingui} from '@lingui/react/macro';
import {FileTextIcon, ProhibitIcon} from '@phosphor-icons/react';
import {clsx} from 'clsx';
import {observer} from 'mobx-react-lite';
import type React from 'react';
import {createContext, useContext} from 'react';

/**
 * What a reference inside a page shows: a page on a line of its own (pageLink), a page or a card mentioned in a
 * sentence (pageMention, cardMention). The page stores only the id; the title, icon and stage are looked up as the
 * person reading may see them, and follow the tree and the board as they change.
 */

const ReferencesContext = createContext<DocReferenceLookup | null>(null);

export const ReferencesProvider = ReferencesContext.Provider;

/** A plain click opens the reference here; with a modifier the browser does what it does with any link. */
function opener(open: () => void) {
	return (event: React.MouseEvent) => {
		if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		event.stopPropagation();
		open();
	};
}

function Glyph({icon}: {icon: string | null}) {
	return icon ? (
		<span className={styles.glyph} aria-hidden data-flx="forge.docs.editor.doc-references.glyph.glyph">
			{icon}
		</span>
	) : (
		<FileTextIcon
			className={styles.glyphIcon}
			aria-hidden
			data-flx="forge.docs.editor.doc-references.glyph.glyph-icon"
		/>
	);
}

/** Words for a reference that leads nowhere this person may go: what kind of thing it was, nothing about it. */
function Unavailable({text, block}: {text: string; block?: boolean}) {
	return (
		<span
			className={clsx(block ? styles.rowUnavailable : styles.mentionUnavailable)}
			data-reference="unavailable"
			data-flx="forge.docs.editor.doc-references.unavailable.reference"
		>
			<ProhibitIcon
				className={styles.glyphIcon}
				aria-hidden
				data-flx="forge.docs.editor.doc-references.unavailable.prohibit-icon"
			/>
			<span data-flx="forge.docs.editor.doc-references.unavailable.span">{text}</span>
		</span>
	);
}

/** A page on a line of its own: its icon and title, opening it. */
export const PageLinkRow = observer(function PageLinkRow({pageId}: {pageId: string}) {
	const {i18n} = useLingui();
	const references = useContext(ReferencesContext);
	// Drawn outside a page (the editor copying its content): nothing of its own to show.
	if (!references) return <span data-reference="page" data-flx="forge.docs.editor.doc-references.page-link-row.span" />;
	const page = references.page(pageId);
	if (page.kind === 'missing') {
		return (
			<Unavailable
				block
				text={i18n._(page.reason === 'deleted' ? EDITOR_TEXT.deletedPage : EDITOR_TEXT.noAccess)}
				data-flx="forge.docs.editor.doc-references.page-link-row.unavailable"
			/>
		);
	}
	return (
		<a
			href={references.pageHref(pageId)}
			className={styles.row}
			data-reference="page"
			draggable={false}
			onClick={opener(() => references.openPage(pageId))}
			data-flx="forge.docs.editor.doc-references.page-link-row.row.opener"
		>
			<Glyph icon={page.icon} data-flx="forge.docs.editor.doc-references.page-link-row.glyph" />
			<span className={styles.rowTitle} data-flx="forge.docs.editor.doc-references.page-link-row.row-title">
				{page.title || i18n._(DOCS_TEXT.untitled)}
			</span>
		</a>
	);
});

/**
 * What a mention is drawn inside. The editor writes a mention's type and id on the outermost element when it copies
 * a line, and reads them back on paste; were that the link, a paste would keep the title as text.
 */
function Holder({children}: {children: React.ReactNode}) {
	return (
		<span className={styles.holder} data-flx="forge.docs.editor.doc-references.holder.holder">
			{children}
		</span>
	);
}

/** A page mentioned in a sentence: its icon and title as they are now, opening it. */
export const PageMentionChip = observer(function PageMentionChip({pageId}: {pageId: string}) {
	const {i18n} = useLingui();
	const references = useContext(ReferencesContext);
	if (!references)
		return <span data-reference="page" data-flx="forge.docs.editor.doc-references.page-mention-chip.span" />;
	const page = references.page(pageId);
	if (page.kind === 'missing') {
		return (
			<Unavailable
				text={i18n._(page.reason === 'deleted' ? EDITOR_TEXT.deletedPage : EDITOR_TEXT.noAccess)}
				data-flx="forge.docs.editor.doc-references.page-mention-chip.unavailable"
			/>
		);
	}
	return (
		<Holder data-flx="forge.docs.editor.doc-references.page-mention-chip.holder">
			<a
				href={references.pageHref(pageId)}
				className={styles.mention}
				data-reference="page"
				draggable={false}
				onClick={opener(() => references.openPage(pageId))}
				data-flx="forge.docs.editor.doc-references.page-mention-chip.mention.opener"
			>
				<Glyph icon={page.icon} data-flx="forge.docs.editor.doc-references.page-mention-chip.glyph" />
				<span
					className={styles.mentionTitle}
					data-flx="forge.docs.editor.doc-references.page-mention-chip.mention-title"
				>
					{page.title || i18n._(DOCS_TEXT.untitled)}
				</span>
			</a>
		</Holder>
	);
});

/** A card mentioned in a sentence: its reference, its title and its stage, opening it. */
export const CardMentionChip = observer(function CardMentionChip({cardId}: {cardId: string}) {
	const {i18n} = useLingui();
	const references = useContext(ReferencesContext);
	if (!references)
		return <span data-reference="card" data-flx="forge.docs.editor.doc-references.card-mention-chip.span" />;
	const card = references.card(cardId);
	if (card.kind === 'missing') {
		return (
			<Unavailable
				text={i18n._(EDITOR_TEXT.noAccess)}
				data-flx="forge.docs.editor.doc-references.card-mention-chip.unavailable"
			/>
		);
	}
	return (
		<Holder data-flx="forge.docs.editor.doc-references.card-mention-chip.holder">
			<button
				type="button"
				className={clsx(styles.card, card.blocked && styles.cardBlocked)}
				data-reference="card"
				onClick={opener(() => references.openCard(card.number))}
				data-flx="forge.docs.editor.doc-references.card-mention-chip.card.opener.button"
			>
				<span className={styles.cardRef} data-flx="forge.docs.editor.doc-references.card-mention-chip.card-ref">
					{card.ref}
				</span>
				<span className={styles.cardTitle} data-flx="forge.docs.editor.doc-references.card-mention-chip.card-title">
					{card.title}
				</span>
				<span className={styles.cardStage} data-flx="forge.docs.editor.doc-references.card-mention-chip.card-stage">
					{card.stageName}
				</span>
			</button>
		</Holder>
	);
});
