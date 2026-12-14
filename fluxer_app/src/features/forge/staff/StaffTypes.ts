// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * The staff panel's read views as forge-bridge passes them through (forge_bridge/src/views). Copied from forge-platform
 * packages/contracts/panel (tickets.mts, api.mts); keep them in step with the panel's contracts by hand. Times are
 * epoch milliseconds; BIGINT ids are strings.
 */

// ---- Tickets (GET /forge/inbox, GET /forge/inbox/:id) ----------------------------------------------------------------

export const TICKET_CATEGORIES = [
	'support',
	'report',
	'bug',
	'appeal',
	'staff_application',
	'community_manager',
	'donation',
	'role_application',
] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];

/** open → claimed → waiting (staff asked the player) → closed. */
export const TICKET_STATUSES = ['open', 'claimed', 'waiting', 'closed'] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

/** `queue` (the default): unclaimed (open) first, then the oldest; `newest` and `oldest` by arrival. */
export const TICKET_QUEUE_SORTS = ['queue', 'newest', 'oldest'] as const;
export type TicketQueueSort = (typeof TICKET_QUEUE_SORTS)[number];

/** The queue's search box: at most this many characters. */
export const TICKET_SEARCH_MAX = 100;

/** An open ticket nobody claimed gets a staff reminder after this long. */
export const TICKET_UNCLAIMED_REMINDER_MS = 2 * 3_600_000;
/** A ticket waiting on the player gets a reminder after this long. */
export const TICKET_WAITING_REMINDER_MS = 48 * 3_600_000;

export interface TicketSummary {
	id: number;
	serverId: string;
	category: TicketCategory;
	status: TicketStatus;
	subject: string;
	openerDiscordId: string;
	openerDisplay: string;
	/** The claiming panel user's id. */
	claimedBy: string | null;
	closedAt: number | null;
	createdAt: number;
	updatedAt: number;
}

/** A queue row: the summary, when it started waiting on the player, and the claimer's panel display name. */
export interface StaffTicketSummary extends TicketSummary {
	waitingSince: number | null;
	claimedByDisplay: string | null;
}

/** One page (50 rows) of the queue. */
export interface TicketQueuePage {
	rows: Array<StaffTicketSummary>;
	page: number;
	more: boolean;
}

export type TicketAuthorKind = 'player' | 'staff' | 'system';
/** How a staff reply is signed to the player: "Name · Staff" or plain "Staff". */
export type TicketSignature = 'name' | 'staff';
export type TicketSource = 'portal' | 'panel' | 'game' | 'system';

export interface PortalFileDto {
	id: string;
	/** The client's name, cleaned; display only. */
	name: string;
	mime: string;
	size: number;
}

export interface StaffMessageDto {
	id: number;
	authorKind: TicketAuthorKind;
	/** The staff author's panel user id; null for the player and the system. */
	authorUserId: string | null;
	authorDisplay: string;
	signature: TicketSignature | null;
	/** A staff note the player never sees. */
	internal: boolean;
	source: TicketSource;
	body: string;
	at: number;
	files: Array<PortalFileDto>;
}

export interface StaffTicketDto {
	id: number;
	serverId: string;
	category: TicketCategory;
	status: TicketStatus;
	subject: string;
	/** The category form's answers, by field key. */
	answers: Record<string, string>;
	openerDiscordId: string;
	openerDisplay: string;
	claimedBy: string | null;
	waitingSince: number | null;
	remindedAt: number | null;
	closedAt: number | null;
	/** Staff-written, or a message key (`ticket.auto_closed`). */
	closeReason: string | null;
	reopenCount: number;
	createdAt: number;
	updatedAt: number;
	/** The claimer's panel display name; null when unclaimed (or the user is gone). */
	claimedByDisplay: string | null;
	messages: Array<StaffMessageDto>;
	linkedAccount: null;
}

// ---- Servers (GET /forge/servers) ------------------------------------------------------------------------------------

export interface LastStopDto {
	stop: 'clean' | 'forced' | 'none';
	at: number | null;
	action: string | null;
}

export interface LastStartDto {
	action: string | null;
	at: number | null;
	ok: boolean;
	judgement: {
		ok: boolean;
		started: number | null;
		expected: number | null;
		errors: number | null;
		why: string | null;
		at: number | null;
	} | null;
}

export type ServerProcess = 'running' | 'stopped' | 'starting' | 'unknown';

/** The agent's last status. */
export interface ServerStatusDto {
	process: ServerProcess;
	pid: number | null;
	uptimeS: number | null;
	gameDb: 'up' | 'down';
	deployedCommit: string | null;
	/** Players online from the live snapshot while it is fresh; null otherwise. */
	players: number | null;
	hardStop: boolean;
	clockSkewMs: number | null;
	details?: {lastStop?: LastStopDto | null; lastStart?: LastStartDto | null};
}

export type ServerChannel = 'live' | 'staging' | 'lab';

export interface ServerDto {
	id: string;
	name: string;
	os: 'linux' | 'windows';
	channel: ServerChannel;
	enabled: boolean;
	/** Whether the server's agent is connected. */
	online: boolean;
	/** Null until the agent has reported a status. */
	status: ServerStatusDto | null;
	/** The agent's version, or null if none has connected. */
	version: string | null;
}

// ---- Players (GET /forge/players, GET /forge/players/:server/:accountId) -------------------------------------------

/** A failed server of a multi-server request. The request itself still succeeds. */
export interface ServerFailure {
	server: string;
	error: string;
}

export interface PlayerSummaryDto {
	id: string;
	displayName: string;
	discordId: string | null;
	steamId: string | null;
	epicId: string | null;
	lastSeenAt: number;
	characterCount: number;
}

export interface PlayerSearchAccount {
	server: string;
	account: PlayerSummaryDto;
	pii: boolean;
}

export interface PlayerSearchPerson {
	person: {discordIds: Array<string>; steamIds: Array<string>};
	accounts: Array<PlayerSearchAccount>;
	/** `asserted_id`: grouped across servers by a Discord or Steam id the game client reports itself. */
	match: 'asserted_id' | null;
}

/** `q` is 1–64 characters; accounts are merged by `discordId`, then `steamId`. */
export interface PlayerSearchResponse {
	results: Array<PlayerSearchPerson>;
	failures: Array<ServerFailure>;
	/** Servers whose answer hit the limit. */
	truncated: Array<string>;
}

export interface PlayerAccountDto {
	id: string;
	displayName: string;
	discordId: string | null;
	steamId: string | null;
	epicId: string | null;
	/** Null without `players.pii` (always, here). */
	hardwareId: string | null;
	preferredLocale: string;
	createdAt: number;
	lastSeenAt: number;
}

export interface CharacterGroupDto {
	groupKey: string;
	grade: number;
	updatedAt: number;
}

export interface CharacterBriefDto {
	id: string;
	uuid: string;
	slot: number;
	name: string;
	status: string;
	groups: Array<CharacterGroupDto>;
}

export interface CharacterDto extends CharacterBriefDto {
	/** JSONB as stored, or null. */
	lastLocation: unknown;
	createdAt: number;
}

export interface BanDto {
	id: string;
	accountId: string | null;
	accountDisplayName: string | null;
	provider: string;
	/** Null without `players.pii` unless `provider` is `discord` or `steam`. */
	subject: string | null;
	trust: string;
	reason: string;
	expiresAt: number | null;
	revokedAt: number | null;
	adminAccountId: string | null;
	createdAt: number;
}

export interface WarningDto {
	id: string;
	accountId: string | null;
	accountDisplayName: string | null;
	characterId: string | null;
	reason: string;
	adminAccountId: string | null;
	createdAt: number;
	expiresAt: number | null;
	revokedAt: number | null;
	revokedBy: string | null;
}

/** One section of a player page: its rows, or the error key of the query that failed. */
export type PlayerSection<T> = {rows: Array<T>; truncated: boolean} | {error: string};

export interface PlayerDetailResponse {
	server: string;
	/** Always false through Forge. */
	pii: boolean;
	account: PlayerAccountDto;
	/** When `characters.byAccount` fails, `brief` still lists what `player.get` returned. */
	characters: {rows: Array<CharacterDto>; truncated: boolean} | {error: string; brief: Array<CharacterBriefDto>};
	bans: PlayerSection<BanDto>;
	warnings: PlayerSection<WarningDto>;
}

/** The permissions the staff views need, as the panel names them. */
export const STAFF_PERMISSIONS = {
	inbox: 'tickets.read',
	servers: 'server.view',
	players: 'players.view',
} as const;

export type StaffView = keyof typeof STAFF_PERMISSIONS;

/** The staff panel, where replying and every other change happens for now. */
export const PANEL_URL = 'https://panel.rathforge.com';
