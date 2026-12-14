// SPDX-License-Identifier: AGPL-3.0-or-later

import {openArchivedModal, openNewPageModal} from '@app/features/forge/docs/DocDialogs';
import {openDocs} from '@app/features/forge/docs/DocNavigation';
import styles from '@app/features/forge/docs/Docs.module.css';
import DocsStore from '@app/features/forge/docs/DocsStore';
import {DOCS_TEXT, TREE_TEXT} from '@app/features/forge/docs/DocsText';
import {PageSearch} from '@app/features/forge/docs/PageSearch';
import {PageTree} from '@app/features/forge/docs/PageTree';
import {PageView} from '@app/features/forge/docs/PageView';
import {ForgeError, ForgeLoading} from '@app/features/forge/projects/ProjectParts';
import {Button} from '@app/features/ui/button/Button';
import MobileLayout from '@app/features/ui/state/MobileLayout';
import {useLingui} from '@lingui/react/macro';
import {ArchiveIcon, ArrowLeftIcon, FilesIcon, PlusIcon} from '@phosphor-icons/react';
import {clsx} from 'clsx';
import {observer} from 'mobx-react-lite';
import {useEffect, useState} from 'react';

/**
 * A project's docs: the tree of pages on the left (with a search box and the archived pages), the open page on the
 * right. On a phone the two take turns: the tree until a page is open, then the page (its breadcrumb leads back).
 */
export const DocsPage = observer(function DocsPage({slug, pageId}: {slug: string; pageId: string | null}) {
	const {i18n} = useLingui();
	const [query, setQuery] = useState('');
	useEffect(() => DocsStore.watch(slug), [slug]);
	const ready = DocsStore.slug === slug && DocsStore.state === 'ready';

	if (!ready) {
		if (DocsStore.state === 'error') {
			return (
				<ForgeError
					title={DOCS_TEXT.loadFailed}
					failure={DocsStore.failure}
					onRetry={() => void DocsStore.refresh()}
					data-flx="forge.docs.docs-page.forge-error"
				/>
			);
		}
		return <ForgeLoading label={DOCS_TEXT.loading} data-flx="forge.docs.docs-page.forge-loading" />;
	}

	const empty = DocsStore.pages.length === 0;
	const canCreate = DocsStore.can.create;

	if (empty && !pageId) {
		return (
			<div className={styles.empty} data-flx="forge.docs.docs-page.empty">
				<FilesIcon
					size={40}
					weight="duotone"
					aria-hidden
					className={styles.mutedIcon}
					data-flx="forge.docs.docs-page.files-icon"
				/>
				<h2 className={styles.emptyTitle} data-flx="forge.docs.docs-page.empty-title">
					{i18n._(DOCS_TEXT.emptyTitle)}
				</h2>
				<p className={styles.muted} data-flx="forge.docs.docs-page.muted">
					{i18n._(canCreate ? DOCS_TEXT.emptyBody : DOCS_TEXT.emptyReadOnly)}
				</p>
				{canCreate && (
					<Button
						variant="primary"
						leftIcon={<PlusIcon size={16} weight="bold" data-flx="forge.docs.docs-page.plus-icon" />}
						onClick={() => openNewPageModal(slug)}
						data-flx="forge.docs.docs-page.button.open-new-page-modal"
					>
						{i18n._(DOCS_TEXT.createFirst)}
					</Button>
				)}
				{DocsStore.can.archive && (
					<Button
						variant="ghost"
						small
						leftIcon={<ArchiveIcon size={16} data-flx="forge.docs.docs-page.archive-icon" />}
						onClick={() => openArchivedModal(slug, true)}
						data-flx="forge.docs.docs-page.button.open-archived-modal"
					>
						{i18n._(TREE_TEXT.archived)}
					</Button>
				)}
			</div>
		);
	}

	const mobile = MobileLayout.enabled;
	const showTree = !mobile || !pageId;
	const showPage = !mobile || pageId != null;

	return (
		<div className={clsx(styles.docs, mobile && styles.docsMobile)} data-flx="forge.docs.docs-page.docs">
			{showTree && (
				<aside className={styles.side} data-flx="forge.docs.docs-page.side">
					<div className={styles.sideTop} data-flx="forge.docs.docs-page.side-top">
						<PageSearch slug={slug} query={query} onQuery={setQuery} data-flx="forge.docs.docs-page.page-search" />
						{canCreate && (
							<Button
								variant="ghost"
								small
								square
								icon={<PlusIcon size={16} weight="bold" data-flx="forge.docs.docs-page.plus-icon--2" />}
								aria-label={i18n._(TREE_TEXT.newPage)}
								onClick={() => openNewPageModal(slug)}
								data-flx="forge.docs.docs-page.button.open-new-page-modal--2"
							/>
						)}
					</div>
					{query.trim().length === 0 && (
						<PageTree
							slug={slug}
							openId={pageId}
							onAddInside={(parentId) => openNewPageModal(slug, DocsStore.byId.get(parentId) ?? null)}
							data-flx="forge.docs.docs-page.page-tree"
						/>
					)}
					{DocsStore.can.archive && (
						<button
							type="button"
							className={styles.sideLink}
							onClick={() => openArchivedModal(slug, true)}
							data-flx="forge.docs.docs-page.side-link.open-archived-modal.button"
						>
							<ArchiveIcon size={16} aria-hidden data-flx="forge.docs.docs-page.archive-icon--2" />
							{i18n._(TREE_TEXT.archived)}
						</button>
					)}
				</aside>
			)}
			{showPage && (
				<main className={styles.main} data-flx="forge.docs.docs-page.main">
					{mobile && pageId && (
						<Button
							variant="ghost"
							small
							fitContent
							leftIcon={<ArrowLeftIcon size={16} data-flx="forge.docs.docs-page.arrow-left-icon" />}
							onClick={() => openDocs(slug, null)}
							data-flx="forge.docs.docs-page.button.open-docs"
						>
							{i18n._(TREE_TEXT.label)}
						</Button>
					)}
					{pageId ? (
						<PageView key={pageId} slug={slug} pageId={pageId} data-flx="forge.docs.docs-page.page-view" />
					) : (
						<p className={styles.pick} data-flx="forge.docs.docs-page.pick">
							{i18n._(DOCS_TEXT.pickPage)}
						</p>
					)}
				</main>
			)}
		</div>
	);
});
