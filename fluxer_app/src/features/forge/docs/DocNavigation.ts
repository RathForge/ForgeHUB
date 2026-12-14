// SPDX-License-Identifier: AGPL-3.0-or-later

import {openProjectSection, projectSectionHref} from '@app/features/forge/components/ForgeNavigation';
import {FORGE_PLACE} from '@app/features/forge/projects/ProjectPlace';

/**
 * A project's docs, or one of its pages, where the project is shown: /channels/@forge/p/:slug/docs[/:page] on the
 * Forge tab, /channels/:guildId/projects/:slug/docs[/:page] in a server's sidebar.
 */
export function openDocs(slug: string, page: string | null = null, mode: 'push' | 'replace' = 'push'): void {
	openProjectSection(slug, {kind: 'docs', page}, mode);
}

/** The address of a page where the project is shown, for a link that opens in a new tab. */
export function pageHref(slug: string, page: string): string {
	return projectSectionHref(slug, {kind: 'docs', page});
}

/** The address of a page to copy and send: the Forge tab's, which works for every member, in a server or not. */
export function sharedPageHref(slug: string, page: string): string {
	return projectSectionHref(slug, {kind: 'docs', page}, FORGE_PLACE);
}
