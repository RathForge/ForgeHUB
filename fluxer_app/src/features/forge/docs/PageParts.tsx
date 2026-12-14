// SPDX-License-Identifier: AGPL-3.0-or-later

import {openCardModal} from '@app/features/forge/board/BoardModals';
import {failureText} from '@app/features/forge/board/BoardText';
import {linkCard, unlinkCard} from '@app/features/forge/docs/DocCommands';
import {parseCardNumber} from '@app/features/forge/docs/DocHelpers';
import {openDocs, pageHref} from '@app/features/forge/docs/DocNavigation';
import styles from '@app/features/forge/docs/Docs.module.css';
import {CARDS_TEXT, DOCS_TEXT, PAGE_TEXT} from '@app/features/forge/docs/DocsText';
import type {PageCard, PageRef} from '@app/features/forge/docs/DocTypes';
import {forgeFailureOf} from '@app/features/forge/projects/ProjectCommands';
import {ErrorLine, nameOf, PersonAvatar} from '@app/features/forge/projects/ProjectParts';
import {Button} from '@app/features/ui/button/Button';
import {Input} from '@app/features/ui/components/form/FormInput';
import {useLingui} from '@lingui/react/macro';
import {CaretRightIcon, FileTextIcon, LinkSimpleIcon, XIcon} from '@phosphor-icons/react';
import {clsx} from 'clsx';
import type React from 'react';
import {useState} from 'react';

/** A plain click opens the page here; with a modifier the browser does what it does with any link. */
export function PageLink({
	slug,
	page,
	className,
	children,
}: {
	slug: string;
	page: PageRef;
	className?: string;
	children?: React.ReactNode;
}) {
	const {i18n} = useLingui();
	return (
		<a
			href={pageHref(slug, page.id)}
			className={clsx(styles.pageLink, className)}
			onClick={(event) => {
				if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
				event.preventDefault();
				openDocs(slug, page.id);
			}}
			data-flx="forge.docs.page-parts.page-link.page-link.open-docs"
		>
			{children ?? (
				<>
					{page.icon ? (
						<span aria-hidden data-flx="forge.docs.page-parts.page-link.span">
							{page.icon}
						</span>
					) : (
						<FileTextIcon
							size={16}
							aria-hidden
							className={styles.mutedIcon}
							data-flx="forge.docs.page-parts.page-link.file-text-icon"
						/>
					)}
					<bdi data-flx="forge.docs.page-parts.page-link.bdi">{page.title || i18n._(DOCS_TEXT.untitled)}</bdi>
				</>
			)}
		</a>
	);
}

/** Where the page is: its ancestors (those the person may read), top level first. */
export function Breadcrumb({slug, path}: {slug: string; path: ReadonlyArray<PageRef>}) {
	const {i18n} = useLingui();
	if (path.length === 0) return null;
	return (
		<nav
			className={styles.breadcrumb}
			aria-label={i18n._(PAGE_TEXT.pathLabel)}
			data-flx="forge.docs.page-parts.breadcrumb.breadcrumb"
		>
			<ol className={styles.breadcrumbList} data-flx="forge.docs.page-parts.breadcrumb.breadcrumb-list">
				{path.map((page, index) => (
					<li
						key={page.id}
						className={styles.breadcrumbItem}
						data-flx="forge.docs.page-parts.breadcrumb.breadcrumb-item"
					>
						{index > 0 && (
							<CaretRightIcon
								size={12}
								aria-hidden
								className={styles.mutedIcon}
								data-flx="forge.docs.page-parts.breadcrumb.caret-right-icon"
							/>
						)}
						<PageLink slug={slug} page={page} data-flx="forge.docs.page-parts.breadcrumb.page-link" />
					</li>
				))}
			</ol>
		</nav>
	);
}

export function Section({title, children}: {title: string; children: React.ReactNode}) {
	return (
		<section className={styles.section} data-flx="forge.docs.page-parts.section.section">
			<h3 className={styles.sectionTitle} data-flx="forge.docs.page-parts.section.section-title">
				{title}
			</h3>
			{children}
		</section>
	);
}

/** Pages in a list: the page's sub-pages, or the pages that link to it. */
export function PageList({slug, title, pages}: {slug: string; title: string; pages: ReadonlyArray<PageRef>}) {
	if (pages.length === 0) return null;
	return (
		<Section title={title} data-flx="forge.docs.page-parts.page-list.section">
			<ul className={styles.pageList} data-flx="forge.docs.page-parts.page-list.page-list">
				{pages.map((page) => (
					<li key={page.id} data-flx="forge.docs.page-parts.page-list.li">
						<PageLink
							slug={slug}
							page={page}
							className={styles.pageListLink}
							data-flx="forge.docs.page-parts.page-list.page-link"
						/>
					</li>
				))}
			</ul>
		</Section>
	);
}

/** The cards linked to the page: open one, unlink one, link one by its number. */
export function LinkedCards({
	slug,
	pageId,
	projectKey,
	cards,
	canLink,
	onChange,
}: {
	slug: string;
	pageId: string;
	projectKey: string;
	cards: ReadonlyArray<PageCard>;
	canLink: boolean;
	onChange: (cards: Array<PageCard>) => void;
}) {
	const {i18n} = useLingui();
	const [text, setText] = useState('');
	const [busy, setBusy] = useState<number | 'link' | null>(null);
	const [error, setError] = useState<string | null>(null);
	const example = `${projectKey}-12`;
	const run = async (key: number | 'link', action: () => Promise<Array<PageCard>>) => {
		setBusy(key);
		setError(null);
		try {
			onChange(await action());
			if (key === 'link') setText('');
		} catch (thrown) {
			setError(failureText(i18n, forgeFailureOf(thrown), CARDS_TEXT.failed));
		} finally {
			setBusy(null);
		}
	};
	const submit = (event: React.FormEvent) => {
		event.preventDefault();
		const number = parseCardNumber(text, projectKey);
		if (number === null) return setError(i18n._(CARDS_TEXT.numberInvalid, {example}));
		void run('link', () => linkCard(slug, pageId, number));
	};
	return (
		<Section title={i18n._(CARDS_TEXT.title)} data-flx="forge.docs.page-parts.linked-cards.section">
			{cards.length === 0 ? (
				<p className={styles.muted} data-flx="forge.docs.page-parts.linked-cards.muted">
					{i18n._(CARDS_TEXT.none)}
				</p>
			) : (
				<ul className={styles.cardList} data-flx="forge.docs.page-parts.linked-cards.card-list">
					{cards.map((card) => (
						<li key={card.id} className={styles.cardRow} data-flx="forge.docs.page-parts.linked-cards.card-row">
							<button
								type="button"
								className={styles.cardOpen}
								aria-label={i18n._(CARDS_TEXT.open, {ref: card.ref})}
								onClick={() => openCardModal({slug, number: card.number})}
								data-flx="forge.docs.page-parts.linked-cards.card-open.open-card-modal.button"
							>
								<span
									className={clsx(styles.cardRef, card.blocked && styles.cardRefBlocked)}
									data-flx="forge.docs.page-parts.linked-cards.card-ref"
								>
									{card.ref}
								</span>
								<bdi className={styles.cardTitle} data-flx="forge.docs.page-parts.linked-cards.card-title">
									{card.title}
								</bdi>
								<span className={styles.cardMeta} data-flx="forge.docs.page-parts.linked-cards.card-meta">
									{card.blocked && (
										<span className={styles.blockedBadge} data-flx="forge.docs.page-parts.linked-cards.blocked-badge">
											{i18n._(CARDS_TEXT.blocked)}
										</span>
									)}
									<span data-flx="forge.docs.page-parts.linked-cards.span">{card.stage_name}</span>
									{card.assignee ? (
										<PersonAvatar
											person={card.assignee}
											size={18}
											label={nameOf(i18n, card.assignee)}
											data-flx="forge.docs.page-parts.linked-cards.person-avatar"
										/>
									) : (
										<span className={styles.muted} data-flx="forge.docs.page-parts.linked-cards.muted--2">
											{i18n._(CARDS_TEXT.unassigned)}
										</span>
									)}
								</span>
							</button>
							{canLink && (
								<Button
									variant="ghost"
									small
									square
									icon={<XIcon size={16} data-flx="forge.docs.page-parts.linked-cards.x-icon" />}
									aria-label={i18n._(CARDS_TEXT.unlinkLabel, {ref: card.ref})}
									submitting={busy === card.number}
									disabled={busy !== null && busy !== card.number}
									onClick={() => void run(card.number, () => unlinkCard(slug, pageId, card.number))}
									data-flx="forge.docs.page-parts.linked-cards.button.run"
								/>
							)}
						</li>
					))}
				</ul>
			)}
			{canLink && (
				<form
					className={styles.linkForm}
					onSubmit={submit}
					noValidate
					data-flx="forge.docs.page-parts.linked-cards.link-form.submit"
				>
					<Input
						value={text}
						aria-label={i18n._(CARDS_TEXT.numberLabel)}
						placeholder={i18n._(CARDS_TEXT.numberPlaceholder, {example})}
						leftIcon={<LinkSimpleIcon size={16} data-flx="forge.docs.page-parts.linked-cards.link-simple-icon" />}
						onChange={(event) => setText(event.target.value)}
						data-flx="forge.docs.page-parts.linked-cards.input.set-text"
					/>
					<Button
						variant="secondary"
						small
						type="submit"
						submitting={busy === 'link'}
						disabled={!text.trim() || (busy !== null && busy !== 'link')}
						data-flx="forge.docs.page-parts.linked-cards.button.submit"
					>
						{i18n._(CARDS_TEXT.link)}
					</Button>
				</form>
			)}
			{error && <ErrorLine data-flx="forge.docs.page-parts.linked-cards.error-line">{error}</ErrorLine>}
		</Section>
	);
}

/** A page whose content the editor can't open: why, and its text, drawn as text (never as markup). */
export function Unopenable({text}: {text: string | null}) {
	const {i18n} = useLingui();
	return (
		<div className={styles.unopenable} data-flx="forge.docs.page-parts.unopenable.unopenable">
			<p className={styles.note} role="alert" data-flx="forge.docs.page-parts.unopenable.note">
				{i18n._(PAGE_TEXT.unopenable)}
			</p>
			{text ? (
				<pre className={styles.plainText} data-flx="forge.docs.page-parts.unopenable.plain-text">
					{text}
				</pre>
			) : (
				<p className={styles.muted} data-flx="forge.docs.page-parts.unopenable.muted">
					{i18n._(PAGE_TEXT.noText)}
				</p>
			)}
		</div>
	);
}

/** The editor's place while its chunk loads: a few lines, and words for whoever can't see them. */
export function EditorPlaceholder() {
	const {i18n} = useLingui();
	return (
		<div
			className={styles.editorPlaceholder}
			aria-busy
			data-flx="forge.docs.page-parts.editor-placeholder.editor-placeholder"
		>
			<span className={styles.srOnly} data-flx="forge.docs.page-parts.editor-placeholder.sr-only">
				{i18n._(PAGE_TEXT.editorLoading)}
			</span>
			<span
				className={styles.placeholderLine}
				aria-hidden
				data-flx="forge.docs.page-parts.editor-placeholder.placeholder-line"
			/>
			<span
				className={styles.placeholderLine}
				aria-hidden
				data-flx="forge.docs.page-parts.editor-placeholder.placeholder-line--2"
			/>
			<span
				className={styles.placeholderLineShort}
				aria-hidden
				data-flx="forge.docs.page-parts.editor-placeholder.placeholder-line-short"
			/>
		</div>
	);
}
