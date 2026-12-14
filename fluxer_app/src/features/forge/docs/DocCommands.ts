// SPDX-License-Identifier: AGPL-3.0-or-later

import type {
	ArchivedPage,
	PageAccess,
	PageAccessInput,
	PageCard,
	PageCreateInput,
	PageDetail,
	PageFile,
	PageMoveInput,
	PageNode,
	PageRenameInput,
	PageSaved,
	PageSaveInput,
	PagesResponse,
	SearchResponse,
} from '@app/features/forge/docs/DocTypes';
import {projectPath} from '@app/features/forge/projects/ProjectCommands';
import type {Person} from '@app/features/forge/projects/ProjectTypes';
import {http} from '@app/features/platform/transport/RestTransport';
import {HttpError} from '@app/features/platform/types/EndpointError';

/** A project's pages, served by forge-bridge under /forge/projects/:project, like the board. */
const pagesPath = (slug: string) => `${projectPath(slug)}/pages`;
const pagePath = (slug: string, page: string) => `${pagesPath(slug)}/${encodeURIComponent(page)}`;

export async function fetchPages(slug: string): Promise<PagesResponse> {
	return (await http.get<PagesResponse>(pagesPath(slug))).body;
}

export async function createPage(slug: string, input: PageCreateInput): Promise<PageNode> {
	return (await http.post<PageNode>(pagesPath(slug), {body: input})).body;
}

export async function fetchPage(slug: string, page: string): Promise<PageDetail> {
	return (await http.get<PageDetail>(pagePath(slug, page))).body;
}

/** The whole document. Fails with 409 `conflict` (and who saved) when `revision` isn't the page's current one. */
export async function savePage(slug: string, page: string, input: PageSaveInput): Promise<PageSaved> {
	return (await http.put<PageSaved>(pagePath(slug, page), {body: input})).body;
}

/** A new title (which moves the revision) and/or a new icon (which doesn't). */
export async function renamePage(slug: string, page: string, input: PageRenameInput): Promise<PageSaved> {
	return (await http.patch<PageSaved>(pagePath(slug, page), {body: input})).body;
}

/** Archives the page and its sub-pages; the bridge keeps them. */
export async function archivePage(slug: string, page: string): Promise<void> {
	await http.delete(pagePath(slug, page));
}

export async function movePageTo(slug: string, page: string, input: PageMoveInput): Promise<PagesResponse> {
	return (await http.post<PagesResponse>(`${pagePath(slug, page)}/move`, {body: input})).body;
}

export async function fetchArchivedPages(slug: string): Promise<Array<ArchivedPage>> {
	return (await http.get<{pages: Array<ArchivedPage>}>(`${projectPath(slug)}/archived-pages`)).body.pages;
}

export async function restorePage(slug: string, page: string): Promise<PageNode> {
	return (await http.post<PageNode>(`${pagePath(slug, page)}/restore`, {body: {}})).body;
}

export async function setPageAccess(slug: string, page: string, input: PageAccessInput): Promise<PageAccess> {
	return (await http.put<PageAccess>(`${pagePath(slug, page)}/access`, {body: input})).body;
}

/** An image the app has shrunk, as a data: URL (at most 700,000 characters). */
export async function uploadPageFile(slug: string, page: string, data: string): Promise<PageFile> {
	return (await http.post<PageFile>(`${pagePath(slug, page)}/files`, {body: {data}})).body;
}

/** An uploaded image's bytes. Needs the auth header, which an <img src> can't send. */
export async function fetchPageFile(slug: string, file: string): Promise<Blob> {
	return (await http.get<Blob>(`${projectPath(slug)}/files/${encodeURIComponent(file)}`, {parse: 'binary'})).body;
}

export async function linkCard(slug: string, page: string, number: number): Promise<Array<PageCard>> {
	return (await http.put<{cards: Array<PageCard>}>(`${pagePath(slug, page)}/cards/${number}`, {body: {}})).body.cards;
}

export async function unlinkCard(slug: string, page: string, number: number): Promise<Array<PageCard>> {
	return (await http.delete<{cards: Array<PageCard>}>(`${pagePath(slug, page)}/cards/${number}`)).body.cards;
}

/** Pages and cards across the projects the person can see; with `project`, only that one. */
export async function search(query: string, project?: string): Promise<SearchResponse> {
	const params: Record<string, string> = {q: query};
	if (project) params.project = project;
	return (await http.get<SearchResponse>('/forge/search', {query: params})).body;
}

/** What a 409 `conflict` on a save says about the save that got there first. */
export interface PageConflict {
	revision: number;
	updated_at: string;
	updated_by: Person | null;
}

export function pageConflictOf(error: unknown): PageConflict | null {
	if (!(error instanceof HttpError) || error.status !== 409) return null;
	const body = (typeof error.body === 'object' && error.body !== null ? error.body : {}) as Record<string, unknown>;
	if (body.code !== undefined && body.code !== 'conflict') return null;
	const person = body.updated_by;
	return {
		revision: typeof body.revision === 'number' ? body.revision : 0,
		updated_at: typeof body.updated_at === 'string' ? body.updated_at : '',
		updated_by: typeof person === 'object' && person !== null && 'id' in person ? (person as Person) : null,
	};
}
