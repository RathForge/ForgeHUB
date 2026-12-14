// SPDX-License-Identifier: AGPL-3.0-or-later

import {
	openAccessModal,
	openArchiveModal,
	openMoveModal,
	openNewPageModal,
	openRenameModal,
} from '@app/features/forge/docs/DocDialogs';
import {sharedPageHref} from '@app/features/forge/docs/DocNavigation';
import DocsStore from '@app/features/forge/docs/DocsStore';
import {PAGE_TEXT} from '@app/features/forge/docs/DocsText';
import type {PageAccess, PageNode} from '@app/features/forge/docs/DocTypes';
import {can} from '@app/features/forge/projects/ProjectHelpers';
import ProjectStore from '@app/features/forge/projects/ProjectStore';
import {MenuGroup} from '@app/features/ui/action_menu/MenuGroup';
import {MenuItem} from '@app/features/ui/action_menu/MenuItem';
import * as ContextMenuCommands from '@app/features/ui/commands/ContextMenuCommands';
import * as TextCopyCommands from '@app/features/ui/commands/TextCopyCommands';
import type {I18n} from '@lingui/core';
import {
	ArchiveIcon,
	ArrowDownIcon,
	ArrowsOutCardinalIcon,
	ArrowUpIcon,
	LinkIcon,
	LockSimpleIcon,
	PencilSimpleIcon,
	PlusIcon,
} from '@phosphor-icons/react';
import type React from 'react';

/** What the person may do to a page from its menu. The bridge checks each again. */
export interface PageMenuRights {
	edit: boolean;
	create: boolean;
	archive: boolean;
	restrict: boolean;
}

/** In the tree, before a page is opened: the person's project permissions and what the tree's answer said. */
export function treeRights(): PageMenuRights {
	const permissions = ProjectStore.permissions;
	return {
		edit: can(permissions, 'docs.edit'),
		create: DocsStore.can.create || can(permissions, 'docs.edit'),
		archive: DocsStore.can.archive,
		restrict: DocsStore.can.restrict,
	};
}

function siblingsOf(page: PageNode): Array<PageNode> {
	return DocsStore.pages
		.filter((candidate) => candidate.parent_id === page.parent_id)
		.sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
}

/** The page's menu (⋯ on its row in the tree, and beside its title), below the button that opened it. */
export function openPageMenu(
	event: React.MouseEvent,
	i18n: I18n,
	{
		slug,
		page,
		openId,
		rights,
		onAccessSaved,
	}: {
		slug: string;
		page: PageNode;
		openId: string | null;
		rights: PageMenuRights;
		onAccessSaved?: (access: PageAccess) => void;
	},
): void {
	const siblings = siblingsOf(page);
	const index = siblings.findIndex((candidate) => candidate.id === page.id);
	const icon = (Icon: typeof PlusIcon) => <Icon size={18} data-flx="forge.docs.doc-menu.open-page-menu.icon" />;
	ContextMenuCommands.openFromElementBottomRight(event, ({onClose}) => {
		const run = (action: () => void) => () => {
			onClose();
			action();
		};
		return (
			<>
				<MenuGroup data-flx="forge.docs.doc-menu.open-page-menu.menu-group">
					{rights.create && (
						<MenuItem
							icon={icon(PlusIcon)}
							onClick={run(() => openNewPageModal(slug, page))}
							data-flx="forge.docs.doc-menu.open-page-menu.menu-item.add-inside"
						>
							{i18n._(PAGE_TEXT.addInside)}
						</MenuItem>
					)}
					{rights.edit && (
						<MenuItem
							icon={icon(PencilSimpleIcon)}
							onClick={run(() => openRenameModal(slug, page))}
							data-flx="forge.docs.doc-menu.open-page-menu.menu-item.rename"
						>
							{i18n._(PAGE_TEXT.rename)}
						</MenuItem>
					)}
					<MenuItem
						icon={icon(LinkIcon)}
						onClick={run(
							() => void TextCopyCommands.copy(i18n, `${window.location.origin}${sharedPageHref(slug, page.id)}`),
						)}
						data-flx="forge.docs.doc-menu.open-page-menu.menu-item.copy-link"
					>
						{i18n._(PAGE_TEXT.copyLink)}
					</MenuItem>
				</MenuGroup>
				{rights.archive && (
					<MenuGroup data-flx="forge.docs.doc-menu.open-page-menu.menu-group--2">
						<MenuItem
							icon={icon(ArrowsOutCardinalIcon)}
							onClick={run(() => openMoveModal(slug, page))}
							data-flx="forge.docs.doc-menu.open-page-menu.menu-item.move-to"
						>
							{i18n._(PAGE_TEXT.moveTo)}
						</MenuItem>
						{index > 0 && (
							<MenuItem
								icon={icon(ArrowUpIcon)}
								onClick={run(() => void DocsStore.move(page.id, {parent_id: page.parent_id, position: index - 1}))}
								data-flx="forge.docs.doc-menu.open-page-menu.menu-item.move-up"
							>
								{i18n._(PAGE_TEXT.moveUp)}
							</MenuItem>
						)}
						{index >= 0 && index < siblings.length - 1 && (
							<MenuItem
								icon={icon(ArrowDownIcon)}
								onClick={run(() => void DocsStore.move(page.id, {parent_id: page.parent_id, position: index + 1}))}
								data-flx="forge.docs.doc-menu.open-page-menu.menu-item.move-down"
							>
								{i18n._(PAGE_TEXT.moveDown)}
							</MenuItem>
						)}
					</MenuGroup>
				)}
				{(rights.restrict || rights.archive) && (
					<MenuGroup data-flx="forge.docs.doc-menu.open-page-menu.menu-group--3">
						{rights.restrict && (
							<MenuItem
								icon={icon(LockSimpleIcon)}
								onClick={run(() => openAccessModal(slug, page, onAccessSaved))}
								data-flx="forge.docs.doc-menu.open-page-menu.menu-item.restrict"
							>
								{i18n._(PAGE_TEXT.restrict)}
							</MenuItem>
						)}
						{rights.archive && (
							<MenuItem
								icon={icon(ArchiveIcon)}
								danger
								onClick={run(() => openArchiveModal(slug, page, openId))}
								data-flx="forge.docs.doc-menu.open-page-menu.menu-item.archive"
							>
								{i18n._(PAGE_TEXT.archive)}
							</MenuItem>
						)}
					</MenuGroup>
				)}
			</>
		);
	});
}
