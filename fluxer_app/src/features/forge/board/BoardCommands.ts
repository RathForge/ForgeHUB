// SPDX-License-Identifier: AGPL-3.0-or-later

import {projectPath} from '@app/features/forge/projects/ProjectCommands';
import type {BoardResponse, Card, CardInput, Comment} from '@app/features/forge/projects/ProjectTypes';
import {http} from '@app/features/platform/transport/RestTransport';

/** A project's board and cards, served by forge-bridge under /forge/projects/:project. */
const cardPath = (slug: string, number: number) => `${projectPath(slug)}/cards/${number}`;

export async function fetchBoard(slug: string): Promise<BoardResponse> {
	return (await http.get<BoardResponse>(`${projectPath(slug)}/board`)).body;
}

export async function fetchCard(slug: string, number: number): Promise<Card> {
	return (await http.get<Card>(cardPath(slug, number))).body;
}

export async function createCard(slug: string, input: CardInput): Promise<Card> {
	return (await http.post<Card>(`${projectPath(slug)}/cards`, {body: input})).body;
}

/** Fails with 409 `conflict` when `revision` isn't the card's current one. */
export async function updateCard(slug: string, number: number, input: CardInput & {revision: number}): Promise<Card> {
	return (await http.patch<Card>(cardPath(slug, number), {body: input})).body;
}

/** `before` is the card it lands above; null puts it at the end of the stage. */
export async function moveCard(slug: string, number: number, stage: string, before: number | null): Promise<Card> {
	return (await http.post<Card>(`${cardPath(slug, number)}/move`, {body: {stage, before}})).body;
}

/** Archives the card; the bridge keeps it. */
export async function archiveCard(slug: string, number: number): Promise<void> {
	await http.delete(cardPath(slug, number));
}

export async function addComment(slug: string, number: number, body: string): Promise<Comment> {
	return (await http.post<Comment>(`${cardPath(slug, number)}/comments`, {body: {body}})).body;
}

export async function deleteComment(slug: string, id: string): Promise<void> {
	await http.delete(`${projectPath(slug)}/comments/${encodeURIComponent(id)}`);
}
