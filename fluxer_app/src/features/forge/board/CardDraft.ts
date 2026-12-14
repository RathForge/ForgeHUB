// SPDX-License-Identifier: AGPL-3.0-or-later

import {type CardFields, cleanFields, parseTags} from '@app/features/forge/board/BoardHelpers';
import type {CardImage, CardLink, ChecklistItem} from '@app/features/forge/projects/ProjectTypes';

/** The card editor's state: the card's fields as typed, with a key on each row of its lists. */

export type Keyed<T> = T & {key: number};

let nextRowKey = 1;
export const keyed = <T extends object>(item: T): Keyed<T> => ({...item, key: nextRowKey++});
const unkey = <T extends object>({key: _key, ...item}: Keyed<T>): T => item as unknown as T;

export interface Draft
	extends Omit<CardFields, 'tags' | 'links' | 'checklist' | 'images' | 'pull_requests' | 'blocked_reason'> {
	tags: string;
	blocked: boolean;
	blockedReason: string;
	links: Array<Keyed<CardLink>>;
	checklist: Array<Keyed<ChecklistItem>>;
	images: Array<Keyed<CardImage>>;
	pullRequests: Array<Keyed<{url: string}>>;
}

export type SetDraft = (update: (draft: Draft) => Draft) => void;

export function draftOf(fields: CardFields): Draft {
	const {tags, links, checklist, images, pull_requests, blocked_reason, ...rest} = fields;
	return {
		...rest,
		tags: tags.join(', '),
		blocked: blocked_reason != null,
		blockedReason: blocked_reason ?? '',
		links: links.map(keyed),
		checklist: checklist.map(keyed),
		images: images.map(keyed),
		pullRequests: pull_requests.map((url) => keyed({url})),
	};
}

export function fieldsOf(draft: Draft): CardFields {
	const {tags, blocked, blockedReason, links, checklist, images, pullRequests, ...rest} = draft;
	return cleanFields({
		...rest,
		tags: parseTags(tags),
		blocked_reason: blocked ? blockedReason : null,
		links: links.map(unkey),
		checklist: checklist.map(unkey),
		images: images.map(unkey),
		pull_requests: pullRequests.map((row) => row.url),
	});
}
