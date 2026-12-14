// SPDX-License-Identifier: AGPL-3.0-or-later

import {can, type ForgeView, forgeSubpath, type SettingsTab} from '@app/features/forge/projects/ProjectHelpers';
import type {ProjectSummary} from '@app/features/forge/projects/ProjectTypes';

/**
 * Where a project's board and docs are shown, and so where every link inside them leads: the Forge tab
 * (/channels/@forge/p/:slug…) or the sidebar of the server the project is linked to (/channels/:guildId/projects/:slug…).
 * Pure helpers: no DOM, no i18n, so they run under node:test.
 */
export type ProjectPlace = {kind: 'forge'} | {kind: 'guild'; guildId: string};

export const FORGE_PLACE: ProjectPlace = {kind: 'forge'};

/** What a project's page shows under its header: the board, its docs (and the open page), or its settings. */
export type ProjectSection =
	| {kind: 'board'}
	| {kind: 'docs'; page: string | null}
	| {kind: 'settings'; tab: SettingsTab};

const FORGE_ROOT = '/channels/@forge';
/** The literal segment after the guild id; a channel id is a number, so it can't be mistaken for one. */
const GUILD_PROJECTS = 'projects';

/** Guild and channel ids are snowflakes: decimal numbers. */
export function isSnowflake(id: string): boolean {
	return /^\d{1,20}$/.test(id);
}

function decode(segment: string): string {
	try {
		return decodeURIComponent(segment);
	} catch {
		return segment;
	}
}

/** Where a project's pages start: /channels/@forge/p/:slug or /channels/:guildId/projects/:slug. */
export function projectBasePath(place: ProjectPlace, slug: string): string {
	const encoded = encodeURIComponent(slug);
	return place.kind === 'guild'
		? `/channels/${place.guildId}/${GUILD_PROJECTS}/${encoded}`
		: `${FORGE_ROOT}/p/${encoded}`;
}

/** The Forge tab's view of a project's section. */
function forgeViewOfSection(slug: string, section: ProjectSection): ForgeView {
	switch (section.kind) {
		case 'board':
			return {kind: 'project', slug};
		case 'docs':
			return {kind: 'docs', slug, page: section.page};
		case 'settings':
			return {kind: 'settings', slug, tab: section.tab};
	}
}

/** The address of a project's section. Settings always live on the Forge tab, wherever they are opened from. */
export function projectSectionPath(place: ProjectPlace, slug: string, section: ProjectSection): string {
	if (section.kind === 'settings' || place.kind === 'forge') {
		return `${FORGE_ROOT}/${forgeSubpath(forgeViewOfSection(slug, section))}`;
	}
	const base = projectBasePath(place, slug);
	if (section.kind === 'board') return base;
	return `${base}/docs${section.page ? `/${encodeURIComponent(section.page)}` : ''}`;
}

export interface GuildProjectRoute {
	guildId: string;
	slug: string;
	section: Extract<ProjectSection, {kind: 'board' | 'docs'}>;
}

/** Reads /channels/:guildId/projects/:slug[/docs[/:page]]; null for any other address. */
export function guildProjectRouteOf(pathname: string): GuildProjectRoute | null {
	const parts = pathname.split('/').filter(Boolean).map(decode);
	const [root, guildId, literal, slug, fifth, page] = parts;
	if (root !== 'channels' || !guildId || !isSnowflake(guildId) || literal !== GUILD_PROJECTS || !slug) return null;
	if (parts.length === 4) return {guildId, slug, section: {kind: 'board'}};
	if (fifth === 'docs' && parts.length <= 6) return {guildId, slug, section: {kind: 'docs', page: page ?? null}};
	return null;
}

/** The place an address shows a project in: a server's when it is under /channels/:guildId/projects, else Forge's. */
export function projectPlaceOf(pathname: string): ProjectPlace {
	const route = guildProjectRouteOf(pathname);
	return route ? {kind: 'guild', guildId: route.guildId} : FORGE_PLACE;
}

/** A project in a server's sidebar, with the entries the person may open. */
export interface GuildProjectEntry {
	project: ProjectSummary;
	board: boolean;
	docs: boolean;
}

/**
 * The projects a server's sidebar lists: linked to it, and the person holds project.view and can read the board or
 * the docs. The list holds only the projects the person can see, so nobody else's show.
 */
export function guildProjectsOf(projects: ReadonlyArray<ProjectSummary>, guildId: string): Array<GuildProjectEntry> {
	return projects
		.filter((project) => project.guild_id === guildId && can(project.my_permissions, 'project.view'))
		.map((project) => ({
			project,
			board: can(project.my_permissions, 'cards.read'),
			docs: can(project.my_permissions, 'docs.read'),
		}))
		.filter((entry) => entry.board || entry.docs)
		.sort((a, b) => a.project.name.localeCompare(b.project.name));
}

/** Whether a server's address may show this project's board or docs; otherwise the page says it isn't available. */
export function guildProjectShown(
	projects: ReadonlyArray<ProjectSummary>,
	guildId: string,
	slug: string,
	section: GuildProjectRoute['section'],
): boolean {
	const entry = guildProjectsOf(projects, guildId).find((candidate) => candidate.project.slug === slug);
	if (!entry) return false;
	return section.kind === 'board' ? entry.board : entry.docs;
}

export interface LinkableGuild {
	id: string;
	name: string;
	unavailable?: boolean;
	visiting?: boolean;
}

/**
 * The servers a project can be linked to by this person: servers they are in (not just previewing) and manage, as
 * `canManage` says (owner, Manage Server or Administrator), less the one it is linked to already. By name.
 */
export function linkableGuilds<G extends LinkableGuild>(
	guilds: ReadonlyArray<G>,
	canManage: (guild: G) => boolean,
	linkedGuildId: string | null,
): Array<G> {
	return guilds
		.filter((guild) => !guild.unavailable && !guild.visiting && guild.id !== linkedGuildId && canManage(guild))
		.sort((a, b) => a.name.localeCompare(b.name));
}

/** The bridge isn't set up for projects (or the Forge extension isn't there): outside the Forge tab, show nothing. */
export function isProjectsUnavailable(failure: {status: number | null; code: string | null} | null): boolean {
	if (!failure) return false;
	return failure.code === 'projects_unavailable' || failure.status === 404;
}
