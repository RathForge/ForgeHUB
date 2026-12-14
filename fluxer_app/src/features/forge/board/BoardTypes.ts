// SPDX-License-Identifier: AGPL-3.0-or-later

/** The staff board served by forge-bridge (forge_bridge/src/board). */

export type StageId = 'ideas' | 'planned' | 'in_progress' | 'review' | 'done';
export type Priority = 'low' | 'normal' | 'high' | 'urgent';

export const STAGES: ReadonlyArray<StageId> = ['ideas', 'planned', 'in_progress', 'review', 'done'];
/** In the order the priority filter lists them. */
export const PRIORITIES: ReadonlyArray<Priority> = ['urgent', 'high', 'normal', 'low'];

/** Lane top-border colours, the same as the team's original board in both themes. */
export const STAGE_COLORS: Readonly<Record<StageId, string>> = {
	ideas: '#9e8fb2',
	planned: '#84a1bd',
	in_progress: '#c9a16e',
	review: '#baa1cd',
	done: '#85b29e',
};

export interface CardLink {
	label: string;
	url: string;
}

export interface ChecklistItem {
	text: string;
	done: boolean;
}

export interface CardImage {
	caption: string;
	/** An https URL or data:image/(png|jpeg|webp);base64,… */
	src: string;
}

export interface CardDetails {
	priority: Priority;
	tags: Array<string>;
	links: Array<CardLink>;
	checklist: Array<ChecklistItem>;
	images: Array<CardImage>;
}

export interface CardSummary {
	id: string;
	title: string;
	area: string;
	stage: StageId;
	owner: string;
	/** 'YYYY-MM-DD' or '' */
	due: string;
	notes: string;
	revision: number;
	priority: Priority;
	tags: Array<string>;
	links: number;
	images: number;
	checklist_total: number;
	checklist_done: number;
	updated_at: string;
	updated_by: string;
}

export interface Board {
	stages: Array<StageId>;
	areas: Array<string>;
	/** In board order. */
	cards: Array<CardSummary>;
}

export interface Card {
	id: string;
	title: string;
	area: string;
	stage: StageId;
	owner: string;
	due: string;
	notes: string;
	details: CardDetails;
	revision: number;
	created_at: string;
	created_by: string;
	updated_at: string;
	updated_by: string;
}

export interface CardFields {
	title: string;
	area: string;
	stage: StageId;
	owner: string;
	due: string;
	notes: string;
	details: CardDetails;
}

export interface McpKeyStatus {
	exists: boolean;
	created_at: string | null;
	endpoint: string;
}

export interface McpKeyCreated {
	key: string;
	endpoint: string;
	created_at: string;
}

/** Limits the bridge enforces; the client checks them first so people see the problem before saving. */
export const BOARD_LIMITS = {
	title: 160,
	area: 160,
	owner: 160,
	notes: 4000,
	tags: 20,
	tag: 48,
	links: 40,
	linkLabel: 120,
	linkUrl: 2048,
	checklist: 120,
	checklistText: 250,
	images: 8,
	imageCaption: 160,
	imageDataUrl: 280_000,
	/** What the browser aims for when it re-encodes an attached file. */
	imageDataUrlTarget: 200_000,
	imageMaxSide: 1280,
	imageFileBytes: 12 * 1024 * 1024,
	detailsBytes: 700_000,
} as const;

export const IMAGE_FILE_TYPES: ReadonlyArray<string> = ['image/png', 'image/jpeg', 'image/webp'];
