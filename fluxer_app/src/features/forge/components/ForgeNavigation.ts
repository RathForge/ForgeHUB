// SPDX-License-Identifier: AGPL-3.0-or-later

import {type ForgeView, forgeSubpath, forgeViewOf} from '@app/features/forge/projects/ProjectHelpers';
import {
	type ProjectPlace,
	type ProjectSection,
	projectPlaceOf,
	projectSectionPath,
} from '@app/features/forge/projects/ProjectPlace';
import Navigation from '@app/features/navigation/state/Navigation';
import * as RouterUtils from '@app/features/navigation/utils/RouterUtils';
import {useLocation} from '@app/features/platform/components/router/RouterReact';

type Mode = 'push' | 'replace';

/** What the Forge page shows, from the address (/channels/@forge/p/chronix-br, /channels/@forge/tasks…). */
export function useForgeView(): ForgeView {
	return forgeViewOf(useLocation().pathname);
}

export function openForgeView(view: ForgeView, mode: Mode = 'push'): void {
	Navigation.navigateToForge(mode, forgeSubpath(view));
}

export function openProject(slug: string, mode: Mode = 'push'): void {
	openForgeView({kind: 'project', slug}, mode);
}

/**
 * Where the project on screen is shown: a server's sidebar or the Forge tab, read from the address. Links built
 * inside a project's board and docs (and the dialogs opened from them, which live outside the page) use it, so they
 * stay where the person opened the project.
 */
export function currentProjectPlace(): ProjectPlace {
	return projectPlaceOf(Navigation.pathname);
}

/** The same, for a component (it renders again when the address changes). */
export function useProjectPlace(): ProjectPlace {
	return projectPlaceOf(useLocation().pathname);
}

/** The address of a project's section, in the given place (by default the one on screen). */
export function projectSectionHref(
	slug: string,
	section: ProjectSection,
	place: ProjectPlace = currentProjectPlace(),
): string {
	return projectSectionPath(place, slug, section);
}

/** Opens a project's board, docs or settings, in the given place (by default the one on screen). */
export function openProjectSection(
	slug: string,
	section: ProjectSection,
	mode: Mode = 'push',
	place: ProjectPlace = currentProjectPlace(),
): void {
	const path = projectSectionPath(place, slug, section);
	if (mode === 'replace') RouterUtils.replaceWith(path);
	else RouterUtils.transitionTo(path);
}
