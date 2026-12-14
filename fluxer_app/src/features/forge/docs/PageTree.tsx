// SPDX-License-Identifier: AGPL-3.0-or-later

import {failureText} from '@app/features/forge/board/BoardText';
import {
	buildTree,
	type DropZone,
	dropPlace,
	dropZoneAt,
	pathTo,
	type TreeNode,
} from '@app/features/forge/docs/DocHelpers';
import {openPageMenu, treeRights} from '@app/features/forge/docs/DocMenu';
import {openDocs, pageHref} from '@app/features/forge/docs/DocNavigation';
import styles from '@app/features/forge/docs/Docs.module.css';
import DocsStore from '@app/features/forge/docs/DocsStore';
import {DOCS_TEXT, TREE_TEXT} from '@app/features/forge/docs/DocsText';
import {Button} from '@app/features/ui/button/Button';
import {useLingui} from '@lingui/react/macro';
import {CaretRightIcon, DotsThreeIcon, FileTextIcon, LockSimpleIcon, PlusIcon} from '@phosphor-icons/react';
import {clsx} from 'clsx';
import {observer} from 'mobx-react-lite';
import type React from 'react';
import {useEffect, useMemo, useState} from 'react';

const PAGE_DRAG_TYPE = 'application/x-forge-page';

/** Which rows are closed, per project, for the session: a tree opens as it was left. */
const closedByProject = new Map<string, Set<string>>();

/**
 * The project's pages as a tree: open and close a page's sub-pages, open a page, add a page inside one, its menu, and
 * (for whoever may move pages) drag a row above, below or onto another. A plain click on a row's title opens the page;
 * with a modifier the browser does what it does with any link.
 */
export const PageTree = observer(function PageTree({
	slug,
	openId,
	onAddInside,
}: {
	slug: string;
	openId: string | null;
	onAddInside: (parentId: string) => void;
}) {
	const {i18n} = useLingui();
	const [closed, setClosed] = useState<Set<string>>(() => closedByProject.get(slug) ?? new Set());
	const [dragging, setDragging] = useState<string | null>(null);
	const [drop, setDrop] = useState<{id: string; zone: DropZone} | null>(null);
	const pages = DocsStore.pages;
	const tree = useMemo(() => buildTree(pages), [pages]);
	const rights = treeRights();
	const canMove = DocsStore.can.archive;

	useEffect(() => {
		closedByProject.set(slug, closed);
	}, [slug, closed]);

	// The open page's ancestors open, so the open page shows in the tree.
	useEffect(() => {
		if (!openId) return;
		const above = pathTo(pages, openId).slice(0, -1);
		if (above.some((page) => closed.has(page.id))) {
			setClosed((was) => {
				const next = new Set(was);
				for (const page of above) next.delete(page.id);
				return next;
			});
		}
	}, [openId, pages, closed]);

	const toggle = (id: string) =>
		setClosed((was) => {
			const next = new Set(was);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return next;
		});

	const zoneOf = (event: React.DragEvent<HTMLElement>, hasOpenChildren: boolean): DropZone => {
		const rect = event.currentTarget.getBoundingClientRect();
		return dropZoneAt((event.clientY - rect.top) / Math.max(rect.height, 1), hasOpenChildren);
	};

	const finishDrop = (targetId: string, zone: DropZone, draggedId: string) => {
		const place = dropPlace(DocsStore.pages, draggedId, targetId, zone);
		if (!place) return;
		if (zone === 'inside' && closed.has(targetId)) toggle(targetId);
		void DocsStore.move(draggedId, place);
	};

	const renderLevel = (nodes: ReadonlyArray<TreeNode>, depth: number): React.ReactNode => (
		<ul
			className={depth === 0 ? styles.tree : styles.subtree}
			aria-label={depth === 0 ? i18n._(TREE_TEXT.label) : undefined}
			data-flx="forge.docs.page-tree.render-level.tree"
		>
			{nodes.map((node) => {
				const hasChildren = node.children.length > 0;
				const open = hasChildren && !closed.has(node.id);
				const title = node.title || i18n._(DOCS_TEXT.untitled);
				const selected = node.id === openId;
				const dropHere = drop?.id === node.id ? drop.zone : null;
				return (
					<li key={node.id} data-flx="forge.docs.page-tree.render-level.li">
						{/* biome-ignore lint/a11y/noStaticElementInteractions: dragging is a pointer shortcut; the row's menu moves pages from the keyboard (Move to, Move up, Move down) */}
						<div
							className={clsx(
								styles.treeRow,
								selected && styles.treeRowSelected,
								dragging === node.id && styles.treeRowDragging,
								dropHere === 'before' && styles.dropBefore,
								dropHere === 'after' && styles.dropAfter,
								dropHere === 'inside' && styles.dropInside,
							)}
							style={{paddingInlineStart: `${0.25 + depth * 0.875}rem`}}
							draggable={canMove}
							onDragStart={(event) => {
								if (!canMove) return;
								event.stopPropagation();
								event.dataTransfer.setData(PAGE_DRAG_TYPE, node.id);
								event.dataTransfer.effectAllowed = 'move';
								setDragging(node.id);
							}}
							onDragEnd={() => {
								setDragging(null);
								setDrop(null);
							}}
							onDragOver={(event) => {
								if (!canMove || !event.dataTransfer.types.includes(PAGE_DRAG_TYPE)) return;
								event.preventDefault();
								event.dataTransfer.dropEffect = 'move';
								const zone = zoneOf(event, open);
								if (drop?.id !== node.id || drop.zone !== zone) setDrop({id: node.id, zone});
							}}
							onDragLeave={(event) => {
								if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
									setDrop((was) => (was?.id === node.id ? null : was));
								}
							}}
							onDrop={(event) => {
								if (!canMove) return;
								const draggedId = event.dataTransfer.getData(PAGE_DRAG_TYPE);
								event.preventDefault();
								const zone = zoneOf(event, open);
								setDrop(null);
								setDragging(null);
								if (draggedId) finishDrop(node.id, zone, draggedId);
							}}
							data-flx="forge.docs.page-tree.render-level.tree-row"
						>
							{hasChildren ? (
								<button
									type="button"
									className={styles.treeCaret}
									aria-label={i18n._(open ? TREE_TEXT.collapse : TREE_TEXT.expand, {title})}
									aria-expanded={open}
									onClick={() => toggle(node.id)}
									data-flx="forge.docs.page-tree.tree-caret.toggle.button"
								>
									<CaretRightIcon
										size={12}
										weight="bold"
										className={clsx(styles.caretIcon, open && styles.caretIconOpen)}
										data-flx="forge.docs.page-tree.caret-icon"
									/>
								</button>
							) : (
								<span className={styles.treeCaret} aria-hidden data-flx="forge.docs.page-tree.tree-caret" />
							)}
							<a
								href={pageHref(slug, node.id)}
								className={styles.treeLink}
								aria-current={selected ? 'page' : undefined}
								draggable={false}
								onClick={(event) => {
									if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
									event.preventDefault();
									openDocs(slug, node.id);
								}}
								onKeyDown={(event) => {
									if (!hasChildren) return;
									if ((event.key === 'ArrowRight' && !open) || (event.key === 'ArrowLeft' && open)) {
										event.preventDefault();
										toggle(node.id);
									}
								}}
								data-flx="forge.docs.page-tree.tree-link.open-docs"
							>
								{node.icon ? (
									<span className={styles.treeIcon} aria-hidden data-flx="forge.docs.page-tree.tree-icon">
										{node.icon}
									</span>
								) : (
									<FileTextIcon
										size={16}
										className={styles.treeIconMuted}
										aria-hidden
										data-flx="forge.docs.page-tree.file-text-icon"
									/>
								)}
								<bdi className={styles.treeTitle} data-flx="forge.docs.page-tree.tree-title">
									{title}
								</bdi>
								{node.restricted && (
									<LockSimpleIcon
										size={14}
										className={styles.treeLock}
										aria-label={i18n._(DOCS_TEXT.restricted)}
										data-flx="forge.docs.page-tree.tree-lock"
									/>
								)}
							</a>
							<span className={styles.treeActions} data-flx="forge.docs.page-tree.tree-actions">
								<button
									type="button"
									className={styles.treeAction}
									aria-label={i18n._(TREE_TEXT.actions, {title})}
									onClick={(event) => openPageMenu(event, i18n, {slug, page: node, openId, rights})}
									data-flx="forge.docs.page-tree.tree-action.open-page-menu.button"
								>
									<DotsThreeIcon size={16} weight="bold" data-flx="forge.docs.page-tree.dots-three-icon" />
								</button>
								{rights.create && (
									<button
										type="button"
										className={styles.treeAction}
										aria-label={i18n._(TREE_TEXT.addInside, {title})}
										onClick={() => onAddInside(node.id)}
										data-flx="forge.docs.page-tree.tree-action.add-inside.button"
									>
										<PlusIcon size={14} weight="bold" data-flx="forge.docs.page-tree.plus-icon" />
									</button>
								)}
							</span>
						</div>
						{open && renderLevel(node.children, depth + 1)}
					</li>
				);
			})}
		</ul>
	);

	return (
		<div className={styles.treeWrap} data-flx="forge.docs.page-tree.tree-wrap">
			{renderLevel(tree, 0)}
			{DocsStore.moveFailure && (
				<div className={styles.alert} role="alert" data-flx="forge.docs.page-tree.alert">
					<span data-flx="forge.docs.page-tree.span">
						{failureText(i18n, DocsStore.moveFailure, TREE_TEXT.moveFailed)}
					</span>
					<Button
						variant="ghost"
						small
						onClick={DocsStore.dismissMoveFailure}
						data-flx="forge.docs.page-tree.button.dismiss-move-failure"
					>
						{i18n._(TREE_TEXT.dismiss)}
					</Button>
				</div>
			)}
		</div>
	);
});
