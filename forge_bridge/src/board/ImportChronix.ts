// SPDX-License-Identifier: AGPL-3.0-or-later

// Copies the areas and cards of the Chronix team board ("Fluxer da Chronix", a fluxer.sqlite file) onto the Forge
// board, once. The file is opened read-only. Cards keep their ids, so running it again adds nothing twice.

import {DatabaseSync} from 'node:sqlite';
import {
	type CardDetails,
	DEFAULT_AREAS,
	LIMITS,
	normalizeDetails,
	type Priority,
	type StageId,
} from './BoardModel';
import type {BoardStore} from './BoardStore';

const STAGES: Record<string, StageId> = {
	Ideias: 'ideas',
	Planejado: 'planned',
	'Em andamento': 'in_progress',
	'Em revisão': 'review',
	Concluído: 'done',
};

const PRIORITIES: Record<string, Priority> = {Baixa: 'low', Normal: 'normal', Alta: 'high', Urgente: 'urgent'};

export interface ImportReport {
	areas: number;
	cards: number;
	skipped: number;
	notes: Array<string>;
}

interface ChronixCard {
	id: string;
	title: string;
	area: string;
	stage: string;
	owner: string;
	due: string;
	notes: string;
	details?: string;
}

function details(raw: string | undefined, title: string, notes: Array<string>): CardDetails {
	let parsed: Record<string, unknown> = {};
	try {
		parsed = JSON.parse(raw ?? '{}') as Record<string, unknown>;
	} catch {
		notes.push(`"${title}": its details were not JSON, so only the title and text were copied`);
	}
	const input: Record<string, unknown> = {
		...parsed,
		priority: PRIORITIES[String(parsed.priority ?? 'Normal')] ?? 'normal',
	};
	try {
		return normalizeDetails(input);
	} catch {
		// Its board took images up to 400,000 characters; drop the ones over this board's limit.
		const images: Array<unknown> = Array.isArray(input.images) ? input.images : [];
		const kept = images.filter((image) => {
			const src = (image as {src?: unknown})?.src;
			return typeof src === 'string' && src.length <= LIMITS.dataImage;
		});
		try {
			const result = normalizeDetails({...input, images: kept});
			notes.push(`"${title}": ${images.length - kept.length} image(s) too big for the new board were left out`);
			return result;
		} catch {
			notes.push(`"${title}": its checklist, links or images didn't pass the checks and were left out`);
			return normalizeDetails({priority: input.priority, tags: []});
		}
	}
}

export function importChronixBoard(file: string, store: BoardStore, now: () => Date = () => new Date()): ImportReport {
	const source = new DatabaseSync(file, {readOnly: true});
	try {
		const report: ImportReport = {areas: 0, cards: 0, skipped: 0, notes: []};
		const extraAreas = (source.prepare('SELECT name FROM areas ORDER BY rowid').all() as Array<{name: string}>).map(
			(row) => row.name,
		);
		const before = store.areas().length;
		for (const area of [...DEFAULT_AREAS, ...extraAreas]) store.ensureArea(area);
		report.areas = store.areas().length - before;
		const columns = (source.prepare('PRAGMA table_info(cards)').all() as Array<{name: string}>).map((row) => row.name);
		const select = columns.includes('details')
			? 'SELECT id, title, area, stage, owner, due, notes, details FROM cards ORDER BY rowid'
			: 'SELECT id, title, area, stage, owner, due, notes FROM cards ORDER BY rowid';
		const stamp = now().toISOString();
		store.transaction(() => {
			for (const card of source.prepare(select).all() as unknown as Array<ChronixCard>) {
				const stage = STAGES[card.stage];
				if (!stage) report.notes.push(`"${card.title}": unknown stage "${card.stage}", put in Ideas`);
				store.ensureArea(card.area);
				const due = /^\d{4}-\d{2}-\d{2}$/.test(card.due) ? card.due : '';
				if (card.due && !due) report.notes.push(`"${card.title}": due date "${card.due}" left out`);
				const added = store.importCard({
					id: card.id,
					title: card.title.slice(0, LIMITS.title),
					area: card.area,
					stage: stage ?? 'ideas',
					owner: card.owner.slice(0, LIMITS.owner),
					due,
					notes: card.notes.slice(0, LIMITS.notes),
					details: details(card.details, card.title, report.notes),
					created_at: stamp,
					created_by: 'Fluxer da Chronix',
					updated_at: stamp,
					updated_by: 'Fluxer da Chronix',
				});
				if (added) report.cards += 1;
				else report.skipped += 1;
			}
		});
		return report;
	} finally {
		source.close();
	}
}
