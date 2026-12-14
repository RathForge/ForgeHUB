// SPDX-License-Identifier: AGPL-3.0-or-later

import {type ForgeView, forgeSubpath, forgeViewOf} from '@app/features/forge/projects/ProjectHelpers';
import Navigation from '@app/features/navigation/state/Navigation';
import {useLocation} from '@app/features/platform/components/router/RouterReact';

/** What the Forge page shows, from the address (/channels/@forge/p/chronix-br, /channels/@forge/tasks…). */
export function useForgeView(): ForgeView {
	return forgeViewOf(useLocation().pathname);
}

export function openForgeView(view: ForgeView, mode: 'push' | 'replace' = 'push'): void {
	Navigation.navigateToForge(mode, forgeSubpath(view));
}

export function openProject(slug: string, mode: 'push' | 'replace' = 'push'): void {
	openForgeView({kind: 'project', slug}, mode);
}
