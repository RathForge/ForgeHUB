// SPDX-License-Identifier: AGPL-3.0-or-later

import {
	type BanDto,
	type CharacterBriefDto,
	type CharacterDto,
	type PlayerDetailResponse,
	type PlayerSearchPerson,
	type PlayerSection,
	type ServerDto,
	type StaffMessageDto,
	type StaffTicketSummary,
	TICKET_CATEGORIES,
	TICKET_SEARCH_MAX,
	TICKET_UNCLAIMED_REMINDER_MS,
	TICKET_WAITING_REMINDER_MS,
	type TicketCategory,
	type TicketQueueSort,
	type TicketStatus,
	type WarningDto,
} from '@app/features/forge/staff/StaffTypes';

/** Pure helpers for the staff views (inbox, servers, players): no DOM, no i18n, so they run under node:test. */

/**
 * - loading: the first load (nothing to show yet)
 * - ready: the last answer is on screen; later refreshes keep it while they run
 * - error: the load failed with nothing to show
 */
export type LoadState = 'idle' | 'loading' | 'ready' | 'error';

// ---- Access --------------------------------------------------------------------------------------------------------

export type ServerScope = Array<string> | '*';

export interface StaffAccessLike {
	servers: ServerScope;
	permissions: Array<{permission: string; servers: ServerScope}>;
}

/** The servers `permission` covers, or null when the person doesn't hold it (or holds it on no server). */
export function permissionScope(access: StaffAccessLike | null | undefined, permission: string): ServerScope | null {
	const held = access?.permissions.find((grant) => grant.permission === permission);
	if (!held) return null;
	if (held.servers !== '*' && held.servers.length === 0) return null;
	return held.servers;
}

export function hasPermission(access: StaffAccessLike | null | undefined, permission: string): boolean {
	return permissionScope(access, permission) !== null;
}

export interface ServerChoice {
	id: string;
	name: string;
}

/** The short code the panel names a server by (BR, ITA, LAB). */
export function serverCode(id: string): string {
	return id.toUpperCase();
}

/**
 * The servers a filter may offer for a permission: the ones it is granted on, else (granted on every server) the
 * person's own server list, else the servers Forge knows of. Named from `known` when it has them, else by code.
 */
export function serverChoices(
	scope: ServerScope | null,
	accessServers: ServerScope,
	known: ReadonlyArray<Pick<ServerDto, 'id' | 'name'>>,
): Array<ServerChoice> {
	if (scope === null) return [];
	let ids: ReadonlyArray<string>;
	if (scope !== '*') ids = scope;
	else if (accessServers !== '*') ids = accessServers;
	else ids = known.map((server) => server.id);
	const names = new Map(known.map((server) => [server.id, server.name]));
	const seen = new Set<string>();
	const choices: Array<ServerChoice> = [];
	for (const id of ids) {
		if (seen.has(id)) continue;
		seen.add(id);
		choices.push({id, name: names.get(id) ?? serverCode(id)});
	}
	return choices;
}

// ---- Errors --------------------------------------------------------------------------------------------------------

/** Codes where asking again can help: the panel, the bridge or a game server didn't answer, or a rate limit passed. */
const RETRYABLE = new Set(['rate_limited', 'server_unreachable', 'panel_unavailable', 'panel_error']);

/** Whether a failure deserves a Retry button. `null` is a network failure or an answer without a code. */
export function canRetry(code: string | null): boolean {
	return code === null || RETRYABLE.has(code);
}

// ---- Inbox ---------------------------------------------------------------------------------------------------------

/** `active` is every status but closed (the default); `all` sends no status. */
export type InboxStatus = 'active' | TicketStatus | 'all';
export const INBOX_STATUSES: ReadonlyArray<InboxStatus> = ['active', 'open', 'claimed', 'waiting', 'closed', 'all'];

export type InboxClaimed = 'any' | 'me' | 'none';
export const INBOX_CLAIMED: ReadonlyArray<InboxClaimed> = ['any', 'me', 'none'];

/** Appeals never come through to Forge, so the filter doesn't offer them. */
export const INBOX_CATEGORIES: ReadonlyArray<TicketCategory> = TICKET_CATEGORIES.filter(
	(category) => category !== 'appeal',
);

export interface InboxFilter {
	status: InboxStatus;
	/** '' for every server the person reads tickets on. */
	server: string;
	/** '' for every category. */
	category: TicketCategory | '';
	claimed: InboxClaimed;
	q: string;
	sort: TicketQueueSort;
	page: number;
}

export function defaultInboxFilter(): InboxFilter {
	return {status: 'active', server: '', category: '', claimed: 'any', q: '', sort: 'queue', page: 1};
}

/** The search box as the panel takes it: trimmed, at most 100 characters, no control characters. */
export function cleanTicketSearch(q: string): string {
	return Array.from(q.replace(/\p{Cc}/gu, ' ').trim())
		.slice(0, TICKET_SEARCH_MAX)
		.join('')
		.trim();
}

/** The `/forge/inbox` query for a filter; defaults are left out, except status and page. */
export function inboxParams(filter: InboxFilter): URLSearchParams {
	const params = new URLSearchParams();
	if (filter.status !== 'all') params.set('status', filter.status);
	if (filter.server) params.set('server', filter.server);
	if (filter.category) params.set('category', filter.category);
	if (filter.claimed !== 'any') params.set('claimedBy', filter.claimed);
	const q = cleanTicketSearch(filter.q);
	if (q) params.set('q', q);
	if (filter.sort !== 'queue') params.set('sort', filter.sort);
	params.set('page', String(Math.max(1, Math.floor(filter.page) || 1)));
	return params;
}

export type TicketFlag = 'unclaimed_late' | 'waiting_late';

/** What staff were already reminded about: open and unclaimed 2 h, waiting on the player 48 h. */
export function ticketFlags(
	ticket: Pick<StaffTicketSummary, 'status' | 'claimedBy' | 'createdAt' | 'waitingSince'>,
	now: number,
): Array<TicketFlag> {
	const flags: Array<TicketFlag> = [];
	if (ticket.status === 'open' && ticket.claimedBy === null && now - ticket.createdAt >= TICKET_UNCLAIMED_REMINDER_MS) {
		flags.push('unclaimed_late');
	}
	if (
		ticket.status === 'waiting' &&
		ticket.waitingSince !== null &&
		now - ticket.waitingSince >= TICKET_WAITING_REMINDER_MS
	) {
		flags.push('waiting_late');
	}
	return flags;
}

export type MessageTone = 'player' | 'staff' | 'note' | 'system';

/** A staff message the player never sees is a note; the rest go by who wrote them. */
export function messageTone(message: Pick<StaffMessageDto, 'authorKind' | 'internal'>): MessageTone {
	if (message.authorKind === 'staff') return message.internal ? 'note' : 'staff';
	return message.authorKind;
}

/** Oldest first; equal times by id. */
export function sortedMessages(messages: ReadonlyArray<StaffMessageDto>): Array<StaffMessageDto> {
	return [...messages].sort((a, b) => a.at - b.at || a.id - b.id);
}

/** A file's size in whole KB, at least 1. */
export function fileKb(bytes: number): number {
	return Math.max(1, Math.round(bytes / 1024));
}

/** A ticket id as the route takes it: a positive safe integer. */
export function isTicketId(id: number): boolean {
	return Number.isSafeInteger(id) && id > 0;
}

// ---- Servers -------------------------------------------------------------------------------------------------------

/**
 * - offline: the agent isn't connected, so nothing about the server is known
 * - waiting: the agent is connected but hasn't sent a status yet
 * - up / down / starting: from the process the agent reports
 */
export type ServerState = 'offline' | 'waiting' | 'up' | 'down' | 'starting';

export function serverState(server: Pick<ServerDto, 'online' | 'status'>): ServerState {
	if (!server.online) return 'offline';
	if (!server.status) return 'waiting';
	switch (server.status.process) {
		case 'running':
			return 'up';
		case 'stopped':
			return 'down';
		default:
			return 'starting';
	}
}

/** Enabled first, then live before staging before lab, then by name. */
export function sortServers(servers: ReadonlyArray<ServerDto>): Array<ServerDto> {
	const channel = {live: 0, staging: 1, lab: 2} as const;
	return [...servers].sort(
		(a, b) =>
			Number(b.enabled) - Number(a.enabled) ||
			(channel[a.channel] ?? 3) - (channel[b.channel] ?? 3) ||
			a.name.localeCompare(b.name) ||
			a.id.localeCompare(b.id),
	);
}

export interface UptimeParts {
	days: number;
	hours: number;
	minutes: number;
}

export function uptimeParts(seconds: number): UptimeParts {
	const total = Math.max(0, Math.floor(seconds));
	return {
		days: Math.floor(total / 86_400),
		hours: Math.floor((total % 86_400) / 3600),
		minutes: Math.floor((total % 3600) / 60),
	};
}

/** The first 7 characters of a deployed commit, or ''. */
export function shortCommit(commit: string | null): string {
	return commit ? commit.slice(0, 7) : '';
}

// ---- Players -------------------------------------------------------------------------------------------------------

export const PLAYER_QUERY_MAX = 64;

/** As the panel holds it: 1 to 64 characters after trimming, no control or format characters. */
export function validPlayerQuery(q: string): boolean {
	const text = q.trim();
	return text.length >= 1 && text.length <= PLAYER_QUERY_MAX && !/[\p{Cc}\p{Cf}]/u.test(text);
}

/** The `/forge/players` query. `server` is a server id or `all`. */
export function playersParams(server: string, q: string): URLSearchParams {
	return new URLSearchParams({server: server || 'all', q: q.trim()});
}

/** Searching is rationed (20 a minute): a repeat of the same search this soon is skipped. */
export const SEARCH_REPEAT_MS = 10_000;
/** Nor is any search sent sooner than this after the last one. */
export const SEARCH_GAP_MS = 1500;

export interface SearchAttempt {
	key: string;
	at: number;
	failed: boolean;
}

export function searchKey(server: string, q: string): string {
	return `${server || 'all'}\n${q.trim()}`;
}

/** Whether a search may go out now, given the last one sent. A failed search may be repeated after the gap. */
export function searchAllowed(last: SearchAttempt | null, key: string, now: number): boolean {
	if (!last) return true;
	const since = now - last.at;
	if (since < SEARCH_GAP_MS) return false;
	return !(last.key === key && !last.failed && since < SEARCH_REPEAT_MS);
}

/** A stable key for one person of the results: their accounts. */
export function personKey(person: PlayerSearchPerson): string {
	return person.accounts.map((entry) => `${entry.server}:${entry.account.id}`).join('|');
}

export function accountCount(results: ReadonlyArray<PlayerSearchPerson>): number {
	return results.reduce((count, person) => count + person.accounts.length, 0);
}

/** The person's identities: Discord ids first, then Steam ids. */
export function personIds(person: PlayerSearchPerson): Array<{kind: 'discord' | 'steam'; id: string}> {
	return [
		...person.person.discordIds.map((id) => ({kind: 'discord' as const, id})),
		...person.person.steamIds.map((id) => ({kind: 'steam' as const, id})),
	];
}

export type SectionView<T> =
	| {state: 'ok'; rows: Array<T>; truncated: boolean}
	| {state: 'error'; error: string; rows: Array<T>};

export function sectionView<T>(section: PlayerSection<T>): SectionView<T> {
	return 'error' in section
		? {state: 'error', error: section.error, rows: []}
		: {state: 'ok', rows: section.rows, truncated: section.truncated};
}

export type CharacterRow = CharacterBriefDto & Partial<Pick<CharacterDto, 'createdAt'>>;

/** The characters, or on failure the short list `player.get` returned, with the error. */
export function charactersView(characters: PlayerDetailResponse['characters']): SectionView<CharacterRow> {
	return 'error' in characters
		? {state: 'error', error: characters.error, rows: characters.brief}
		: {state: 'ok', rows: characters.rows, truncated: characters.truncated};
}

export type BanState = 'active' | 'expired' | 'lifted';

export function banState(ban: Pick<BanDto, 'revokedAt' | 'expiresAt'>, now: number): BanState {
	if (ban.revokedAt !== null) return 'lifted';
	if (ban.expiresAt !== null && ban.expiresAt <= now) return 'expired';
	return 'active';
}

export type WarningState = 'active' | 'expired' | 'revoked';

export function warningState(warning: Pick<WarningDto, 'revokedAt' | 'expiresAt'>, now: number): WarningState {
	if (warning.revokedAt != null) return 'revoked';
	if (warning.expiresAt != null && warning.expiresAt <= now) return 'expired';
	return 'active';
}
