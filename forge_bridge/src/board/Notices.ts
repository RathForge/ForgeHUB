// SPDX-License-Identifier: AGPL-3.0-or-later

// Posts "card added" and "card moved" to a staff channel through one of its webhooks (FORGE_BOARD_WEBHOOK_URL). The
// notices wait in the board's file, so none is lost when the bridge restarts; a failed post is tried again later, and
// a crash right after the channel accepted one can post it twice.

import type {StageId} from './BoardModel';
import type {BoardStore, Notice} from './BoardStore';

const STAGE_NAMES: Record<StageId, string> = {
	ideas: 'Ideias',
	planned: 'Planejado',
	in_progress: 'Em andamento',
	review: 'Em revisão',
	done: 'Concluído',
};

const KIND_NAMES: Record<Notice['kind'], string> = {created: 'Novo cartão', moved: 'Cartão movido'};

/** A Fluxer (or Discord) channel webhook's execute address. */
export function checkWebhookUrl(value: string): string {
	const url = new URL(value);
	if (url.protocol !== 'https:' || !/^\/api\/(?:v\d+\/)?webhooks\/\d+\/[\w-]+$/.test(url.pathname) || url.search !== '') {
		throw new Error('FORGE_BOARD_WEBHOOK_URL must be a channel webhook address, https://<host>/api/webhooks/<id>/<token>');
	}
	return url.href;
}

export function noticeText(notice: Notice, boardUrl: string): string {
	return `**${KIND_NAMES[notice.kind]}** · ${notice.title}\n${notice.area} · ${STAGE_NAMES[notice.stage] ?? notice.stage} · ${notice.actor}\n${boardUrl}`;
}

export interface NoticeSenderOptions {
	store: BoardStore;
	webhookUrl: string;
	boardUrl: string;
	log?: (message: string, details?: Record<string, unknown>) => void;
	remote?: typeof fetch;
	now?: () => number;
}

export class NoticeSender {
	private sending = false;
	private nextAttempt = 0;
	private delayS = 5;

	constructor(private readonly options: NoticeSenderOptions) {}

	/** Sends the oldest waiting notice, if it is time to; called every few seconds. */
	async tick(): Promise<void> {
		const now = (this.options.now ?? Date.now)();
		if (this.sending || now < this.nextAttempt) return;
		const notice = this.options.store.nextNotice();
		if (!notice) return;
		this.sending = true;
		try {
			const response = await (this.options.remote ?? fetch)(this.options.webhookUrl, {
				method: 'POST',
				headers: {'Content-Type': 'application/json'},
				body: JSON.stringify({content: noticeText(notice, this.options.boardUrl), allowed_mentions: {parse: []}}),
				signal: AbortSignal.timeout(8000),
			});
			if (response.ok) {
				this.options.store.dropNotice(notice.id);
				this.delayS = 5;
				return;
			}
			const retryAfter = Number(response.headers.get('retry-after')) || 0;
			this.later(now, Math.max(retryAfter, this.delayS));
			this.options.log?.('board notice not posted', {status: response.status, retry_in_s: Math.max(retryAfter, this.delayS)});
		} catch (error) {
			this.later(now, this.delayS);
			this.options.log?.('board notice not posted', {error: String(error), retry_in_s: this.delayS});
		} finally {
			this.sending = false;
		}
	}

	private later(now: number, seconds: number): void {
		this.nextAttempt = now + seconds * 1000;
		this.delayS = Math.min(this.delayS * 2, 300);
	}
}
