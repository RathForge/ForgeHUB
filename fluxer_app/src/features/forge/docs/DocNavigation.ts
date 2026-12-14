// SPDX-License-Identifier: AGPL-3.0-or-later

import {Routes} from '@app/app/Routes';
import {openForgeView} from '@app/features/forge/components/ForgeNavigation';
import {forgeSubpath} from '@app/features/forge/projects/ProjectHelpers';

/** A project's docs, or one of its pages: /channels/@forge/p/:slug/docs[/:page]. */
export function openDocs(slug: string, page: string | null = null, mode: 'push' | 'replace' = 'push'): void {
	openForgeView({kind: 'docs', slug, page}, mode);
}

/** The address of a page, for a link that opens in a new tab or is copied. */
export function pageHref(slug: string, page: string): string {
	return Routes.forgeSection(forgeSubpath({kind: 'docs', slug, page}) ?? '');
}
