// SPDX-License-Identifier: AGPL-3.0-or-later

import type {StaffFailure} from '@app/features/forge/staff/StaffCommands';
import type {
	BanState,
	InboxClaimed,
	InboxStatus,
	MessageTone,
	ServerState,
	TicketFlag,
	WarningState,
} from '@app/features/forge/staff/StaffHelpers';
import type {
	LastStopDto,
	ServerChannel,
	TicketCategory,
	TicketQueueSort,
	TicketSource,
	TicketStatus,
} from '@app/features/forge/staff/StaffTypes';
import type {I18n, MessageDescriptor} from '@lingui/core';
import {msg} from '@lingui/core/macro';

const FORGE = 'Forge is a product name; keep it untranslated.';
const INBOX = `In Forge's Inbox, the staff queue of player support tickets (read only). ${FORGE}`;
const TICKET = `In one ticket of Forge's Inbox, the staff view of a player support ticket (read only). ${FORGE}`;
const SERVERS = `In Forge's Servers section, one card per game server with its live status. ${FORGE}`;
const PLAYERS = `In Forge's Players section, a staff lookup of game accounts across game servers. ${FORGE}`;
const PLAYER = `On one game account's page in Forge's Players section (read only). ${FORGE}`;

export const STAFF_TEXT = {
	inbox: msg({
		message: 'Inbox',
		context: 'forge-section',
		comment: `Forge section with the staff queue of player tickets. ${FORGE}`,
	}),
	servers: msg({
		message: 'Servers',
		context: 'forge-section',
		comment: `Forge section with the status of the game servers. ${FORGE}`,
	}),
	players: msg({
		message: 'Players',
		context: 'forge-section',
		comment: `Forge section to look up players' game accounts. ${FORGE}`,
	}),
	allServers: msg({
		message: 'All servers',
		context: 'forge-staff',
		comment: `Option of a server filter that covers every game server the staff member can see. ${FORGE}`,
	}),
	serverFilterLabel: msg({
		message: 'Game server',
		comment: `Accessible label of a filter that picks one game server. ${FORGE}`,
	}),
	loadFailedBody: msg({
		message: 'The staff panel didn’t answer. Try again in a moment.',
		comment: `Shown when a Forge staff view couldn't load and the server sent no explanation. ${FORGE}`,
	}),
	openPanel: msg({
		message: 'Open the staff panel',
		comment: `Button that opens the staff panel website in the browser. ${FORGE}`,
	}),
	refreshing: msg({
		message: 'Refreshing…',
		context: 'forge-staff',
		comment: `Small note shown while a Forge staff view reloads its data in the background. ${FORGE}`,
	}),
	stale: msg({
		message: 'Not refreshed: {message}',
		comment: `Shown above data that a background refresh failed to update. {message} is the server's explanation. ${FORGE}`,
	}),
};

export const INBOX_TEXT = {
	loading: msg({message: 'Loading the inbox…', comment: `Shown while the ticket queue loads. ${INBOX}`}),
	loadFailed: msg({message: 'The inbox couldn’t load', comment: `Title when the ticket queue didn't load. ${INBOX}`}),
	searchLabel: msg({message: 'Search tickets', comment: `Accessible label of the queue's search box. ${INBOX}`}),
	searchPlaceholder: msg({
		message: 'Number, subject, player or Discord id',
		comment: `Placeholder of the queue's search box. Discord is a brand name. ${INBOX}`,
	}),
	statusLabel: msg({message: 'Filter by status', comment: `Accessible label of the ticket status filter. ${INBOX}`}),
	categoryLabel: msg({
		message: 'Filter by category',
		comment: `Accessible label of the ticket category filter. ${INBOX}`,
	}),
	anyCategory: msg({message: 'Any category', comment: `Category filter option that shows every category. ${INBOX}`}),
	claimedLabel: msg({
		message: 'Filter by who claimed it',
		comment: `Accessible label of the filter by the staff member who claimed the ticket. ${INBOX}`,
	}),
	sortLabel: msg({message: 'Order', context: 'forge-inbox', comment: `Accessible label of the queue order. ${INBOX}`}),
	columnTicket: msg({message: 'Ticket', comment: `Column heading: the ticket number and subject. ${INBOX}`}),
	columnPlayer: msg({
		message: 'Player',
		context: 'forge-inbox',
		comment: `Column heading and label: the player who opened the ticket. ${INBOX}`,
	}),
	columnServer: msg({
		message: 'Server',
		context: 'forge-inbox',
		comment: `Column heading: the game server of the ticket. ${INBOX}`,
	}),
	columnCategory: msg({
		message: 'Category',
		context: 'forge-inbox',
		comment: `Column heading: the ticket's category. ${INBOX}`,
	}),
	columnStatus: msg({
		message: 'Status',
		context: 'forge-inbox',
		comment: `Column heading: the ticket's status. ${INBOX}`,
	}),
	columnClaimed: msg({
		message: 'Claimed by',
		comment: `Column heading and label: the staff member handling the ticket. ${INBOX}`,
	}),
	columnAge: msg({
		message: 'Opened',
		context: 'forge-inbox',
		comment: `Column heading: how long ago the ticket was opened, such as 3h. ${INBOX}`,
	}),
	ticketNumber: msg({message: '#{id}', comment: `A ticket's number, such as #42. Keep the # sign. ${INBOX}`}),
	empty: msg({message: 'No ticket needs an answer.', comment: `Shown when the active queue is empty. ${INBOX}`}),
	emptyFiltered: msg({
		message: 'No ticket matches these filters.',
		comment: `Shown when no ticket matches the filters. ${INBOX}`,
	}),
	previousPage: msg({
		message: 'Previous',
		context: 'forge-inbox',
		comment: `Button that shows the previous page of tickets. ${INBOX}`,
	}),
	nextPage: msg({
		message: 'Next',
		context: 'forge-inbox',
		comment: `Button that shows the next page of tickets. ${INBOX}`,
	}),
	pageNumber: msg({message: 'Page {page}', comment: `Which page of the queue is shown. ${INBOX}`}),
	pick: msg({
		message: 'Pick a ticket from the queue.',
		comment: `Shown beside the queue when no ticket is open. ${INBOX}`,
	}),
};

export const TICKET_STATUS_TEXT: Record<InboxStatus, MessageDescriptor> = {
	active: msg({
		message: 'Active',
		context: 'forge-ticket-status',
		comment: `Status filter option: every ticket that isn't closed. ${INBOX}`,
	}),
	open: msg({
		message: 'Open',
		context: 'forge-ticket-status',
		comment: `Ticket status: opened and nobody claimed it. ${INBOX}`,
	}),
	claimed: msg({
		message: 'Claimed',
		context: 'forge-ticket-status',
		comment: `Ticket status: a staff member is handling it. ${INBOX}`,
	}),
	waiting: msg({
		message: 'Waiting on player',
		comment: `Ticket status: staff asked the player something and wait for the answer. ${INBOX}`,
	}),
	closed: msg({message: 'Closed', context: 'forge-ticket-status', comment: `Ticket status: closed. ${INBOX}`}),
	all: msg({
		message: 'All',
		context: 'forge-ticket-status',
		comment: `Status filter option: tickets of every status. ${INBOX}`,
	}),
};

export function ticketStatusText(status: TicketStatus): MessageDescriptor {
	return TICKET_STATUS_TEXT[status];
}

export const TICKET_CATEGORY_TEXT: Record<TicketCategory, MessageDescriptor> = {
	support: msg({message: 'General help', comment: `Ticket category: a general support request. ${INBOX}`}),
	report: msg({message: 'Player report', comment: `Ticket category: a report about another player. ${INBOX}`}),
	bug: msg({message: 'Bug', context: 'forge-ticket-category', comment: `Ticket category: a bug report. ${INBOX}`}),
	appeal: msg({message: 'Ban appeal', comment: `Ticket category: a request to lift a ban. ${INBOX}`}),
	staff_application: msg({
		message: 'Staff application',
		comment: `Ticket category: an application to join the staff. ${INBOX}`,
	}),
	community_manager: msg({
		message: 'Community manager',
		comment: `Ticket category: an application to the community team, for streamers and content creators. ${INBOX}`,
	}),
	donation: msg({message: 'Donations', comment: `Ticket category: about donations. ${INBOX}`}),
	role_application: msg({
		message: 'Role application',
		comment: `Ticket category: an application for an in-game role, such as a teacher. ${INBOX}`,
	}),
};

export const TICKET_CLAIMED_TEXT: Record<InboxClaimed, MessageDescriptor> = {
	any: msg({message: 'Claimed by anyone', comment: `Claimed-by filter option: every ticket. ${INBOX}`}),
	me: msg({message: 'Claimed by me', comment: `Claimed-by filter option: tickets the viewer claimed. ${INBOX}`}),
	none: msg({message: 'Unclaimed', comment: `Claimed-by filter option: tickets nobody claimed. ${INBOX}`}),
};

export const TICKET_SORT_TEXT: Record<TicketQueueSort, MessageDescriptor> = {
	queue: msg({
		message: 'Queue order',
		comment: `Queue order option: unclaimed tickets first, then the oldest. ${INBOX}`,
	}),
	newest: msg({
		message: 'Newest first',
		context: 'forge-inbox',
		comment: `Queue order option: the latest tickets first. ${INBOX}`,
	}),
	oldest: msg({
		message: 'Oldest first',
		context: 'forge-inbox',
		comment: `Queue order option: the first tickets first. ${INBOX}`,
	}),
};

export const TICKET_FLAG_TEXT: Record<TicketFlag, MessageDescriptor> = {
	unclaimed_late: msg({
		message: 'Unclaimed over 2 h',
		comment: `Warning badge on an open ticket nobody claimed for over 2 hours. ${INBOX}`,
	}),
	waiting_late: msg({
		message: 'No answer for 48 h',
		comment: `Warning badge on a ticket whose player hasn't answered for 48 hours. ${INBOX}`,
	}),
};

export const TICKET_TEXT = {
	back: msg({message: 'Back to the queue', comment: `Button that closes the ticket and shows the queue. ${TICKET}`}),
	loading: msg({message: 'Loading the ticket…', comment: `Shown while a ticket loads. ${TICKET}`}),
	loadFailed: msg({message: 'This ticket couldn’t be loaded.', comment: `Title when a ticket didn't load. ${TICKET}`}),
	replyOnPanel: msg({
		message: 'Reply on the panel',
		comment: `Button that opens the staff panel website, where staff reply to tickets. ${TICKET}`,
	}),
	readOnlyNote: msg({
		message: 'Forge shows tickets read only for now. Reply, claim or close this ticket on the staff panel.',
		comment: `Note beside the Reply on the panel button. ${TICKET}`,
	}),
	factPlayer: msg({message: 'Player', context: 'forge-ticket', comment: `Label of the player's name. ${TICKET}`}),
	factDiscord: msg({
		message: 'Discord id',
		comment: `Label of the player's Discord account id. Discord is a brand name. ${TICKET}`,
	}),
	factOpened: msg({
		message: 'Opened',
		context: 'forge-ticket',
		comment: `Label of when the ticket was opened. ${TICKET}`,
	}),
	factClosed: msg({
		message: 'Closed',
		context: 'forge-ticket',
		comment: `Label of when the ticket was closed. ${TICKET}`,
	}),
	factReopened: msg({
		message: 'Reopened',
		comment: `Label of how many times the ticket was reopened, followed by a number. ${TICKET}`,
	}),
	nobody: msg({message: 'Nobody', comment: `Shown as the claimer when nobody claimed the ticket. ${TICKET}`}),
	closeReason: msg({
		message: 'Close reason (visible to the player)',
		comment: `Label of the reason staff gave when closing the ticket. ${TICKET}`,
	}),
	autoClosed: msg({
		message: 'Closed on its own: the player didn’t answer.',
		comment: `Close reason when the ticket closed automatically after the player didn't answer. ${TICKET}`,
	}),
	answers: msg({
		message: 'Form answers',
		comment: `Heading of the answers the player gave in the ticket form. ${TICKET}`,
	}),
	conversation: msg({message: 'Conversation', comment: `Heading of the ticket's messages. ${TICKET}`}),
	noMessages: msg({message: 'No messages yet.', comment: `Shown when the ticket has no messages. ${TICKET}`}),
	system: msg({
		message: 'System',
		context: 'forge-ticket',
		comment: `Author of an automatic message in the ticket. ${TICKET}`,
	}),
	playerBadge: msg({
		message: 'Player',
		context: 'forge-ticket-author',
		comment: `Badge beside the author of a message written by the player. ${TICKET}`,
	}),
	staffBadge: msg({
		message: 'Staff',
		context: 'forge-ticket-author',
		comment: `Badge beside the author of a staff reply. ${TICKET}`,
	}),
	noteBadge: msg({
		message: 'Internal note',
		comment: `Badge beside the author of a staff note the player never sees. ${TICKET}`,
	}),
	signedName: msg({
		message: 'Player sees: {name} · Staff',
		comment: `Under a staff reply: how it is signed for the player. {name} is the staff member's name; keep "· Staff" in the language the player reads. ${TICKET}`,
	}),
	signedStaff: msg({
		message: 'Player sees: Staff',
		comment: `Under a staff reply signed only as Staff, without the staff member's name. ${TICKET}`,
	}),
	internal: msg({
		message: 'Internal note. The player never sees it.',
		comment: `Under a staff note that only staff can read. ${TICKET}`,
	}),
	fileSize: msg({message: '{size} KB', comment: `A file's size in kilobytes. ${TICKET}`}),
	filesNote: msg({
		message: 'Files open on the staff panel.',
		comment: `Note under the names of files attached to a message; they can't be downloaded in Forge. ${TICKET}`,
	}),
};

export const TICKET_SOURCE_TEXT: Record<TicketSource, MessageDescriptor> = {
	portal: msg({message: 'Portal', comment: `Where a message came from: the player portal website. ${TICKET}`}),
	panel: msg({message: 'Panel', comment: `Where a message came from: the staff panel. ${TICKET}`}),
	game: msg({message: 'In game', comment: `Where a message came from: inside the game. ${TICKET}`}),
	system: msg({
		message: 'System',
		context: 'forge-ticket-source',
		comment: `Where a message came from: written automatically. ${TICKET}`,
	}),
};

export const MESSAGE_TONE_TEXT: Record<Exclude<MessageTone, 'system'>, MessageDescriptor> = {
	player: TICKET_TEXT.playerBadge,
	staff: TICKET_TEXT.staffBadge,
	note: TICKET_TEXT.noteBadge,
};

export const SERVERS_TEXT = {
	loading: msg({message: 'Loading the servers…', comment: `Shown while the servers load. ${SERVERS}`}),
	loadFailed: msg({message: 'The servers couldn’t load', comment: `Title when the servers didn't load. ${SERVERS}`}),
	empty: msg({
		message: 'Your panel role doesn’t show any game server.',
		comment: `Shown when the staff member can see no game server. ${SERVERS}`,
	}),
	refreshNote: msg({
		message: 'Read only. Start, stop and restart stay on the staff panel.',
		comment: `Note at the top of the Servers section. ${SERVERS}`,
	}),
	disabled: msg({message: 'Disabled', context: 'forge-server', comment: `Badge on a server turned off. ${SERVERS}`}),
	hardStop: msg({
		message: 'Hard stop',
		comment: `Badge: stopping this server skips the clean shutdown. ${SERVERS}`,
	}),
	uptime: msg({message: 'Uptime', comment: `Label of how long the server has been running. ${SERVERS}`}),
	players: msg({
		message: 'Players',
		context: 'forge-server',
		comment: `Label of how many players are online. ${SERVERS}`,
	}),
	gameDb: msg({message: 'Game database', comment: `Label of whether the game's database answers. ${SERVERS}`}),
	gameDbUp: msg({message: 'Up', context: 'forge-game-db', comment: `The game database answers. ${SERVERS}`}),
	gameDbDown: msg({message: 'Down', context: 'forge-game-db', comment: `The game database doesn't answer. ${SERVERS}`}),
	commit: msg({message: 'Deployed', comment: `Label of the deployed code version (a commit id). ${SERVERS}`}),
	agent: msg({
		message: 'Agent',
		comment: `Label of the version of the agent program that runs on the server's host. ${SERVERS}`,
	}),
	processId: msg({message: 'Process id', comment: `Label of the game server's process id (PID). ${SERVERS}`}),
	clockSkew: msg({
		message: 'Clock off by {seconds} s',
		comment: `Warning: the host's clock differs from the panel's by this many seconds. ${SERVERS}`,
	}),
	lastStart: msg({message: 'Last start', comment: `Label of how the server last started. ${SERVERS}`}),
	lastStartOk: msg({
		message: '{time}: healthy',
		comment: `How the server last started: at {time} (a date and time), and it came up healthy. ${SERVERS}`,
	}),
	lastStartFailed: msg({
		message: '{time}: unhealthy',
		comment: `How the server last started: at {time} (a date and time), and it didn't come up healthy. ${SERVERS}`,
	}),
	uptimeDays: msg({
		message: '{days}d {hours}h {minutes}m',
		comment: `An uptime in days, hours and minutes, such as 2d 3h 15m. Keep it short. ${SERVERS}`,
	}),
	uptimeHours: msg({
		message: '{hours}h {minutes}m',
		comment: `An uptime in hours and minutes, such as 3h 15m. Keep it short. ${SERVERS}`,
	}),
	stoppedAt: msg({
		message: 'Stopped at {time}: {how}.',
		comment: `Sentence on a stopped server. {time} is a date and time; {how} is how it stopped, such as "a clean shutdown". ${SERVERS}`,
	}),
};

export const SERVER_STATE_TEXT: Record<ServerState, MessageDescriptor> = {
	offline: msg({message: 'Agent offline', comment: `Server badge: the agent on its host isn't connected. ${SERVERS}`}),
	waiting: msg({
		message: 'Waiting',
		context: 'forge-server',
		comment: `Server badge: no status received yet. ${SERVERS}`,
	}),
	up: msg({message: 'Up', context: 'forge-server', comment: `Server badge: the game server is running. ${SERVERS}`}),
	down: msg({
		message: 'Down',
		context: 'forge-server',
		comment: `Server badge: the game server is stopped. ${SERVERS}`,
	}),
	starting: msg({
		message: 'Starting',
		context: 'forge-server',
		comment: `Server badge: the game server is starting up. ${SERVERS}`,
	}),
};

export const SERVER_SENTENCE_TEXT: Partial<Record<ServerState, MessageDescriptor>> = {
	offline: msg({
		message: 'The agent on this host isn’t connected, so the panel can neither see nor control this server.',
		comment: `Sentence on a server whose agent is offline. ${SERVERS}`,
	}),
	waiting: msg({
		message: 'The agent is connected; its first status hasn’t arrived yet.',
		comment: `Sentence on a server whose agent hasn't reported yet. ${SERVERS}`,
	}),
	starting: msg({
		message: 'Starting up: the server isn’t ready yet.',
		comment: `Sentence on a server that is starting. ${SERVERS}`,
	}),
	down: msg({message: 'The process isn’t running.', comment: `Sentence on a stopped server. ${SERVERS}`}),
};

export const SERVER_STOP_TEXT: Record<LastStopDto['stop'], MessageDescriptor> = {
	clean: msg({message: 'a clean shutdown', comment: `How a server stopped, inside "Stopped at {time}: …". ${SERVERS}`}),
	forced: msg({
		message: 'forced',
		comment: `How a server stopped (killed without a clean shutdown), inside "Stopped at {time}: …". ${SERVERS}`,
	}),
	none: msg({
		message: 'no stop recorded',
		comment: `How a server stopped: not known, inside "Stopped at {time}: …". ${SERVERS}`,
	}),
};

export const SERVER_CHANNEL_TEXT: Record<ServerChannel, MessageDescriptor> = {
	live: msg({message: 'Live', context: 'forge-server-channel', comment: `Server badge: the public server. ${SERVERS}`}),
	staging: msg({
		message: 'Staging',
		context: 'forge-server-channel',
		comment: `Server badge: a test server for checking releases. ${SERVERS}`,
	}),
	lab: msg({
		message: 'Lab',
		context: 'forge-server-channel',
		comment: `Server badge: a development server. ${SERVERS}`,
	}),
};

export const PLAYERS_TEXT = {
	serverLabel: msg({message: 'Server to search', comment: `Accessible label of the server picker. ${PLAYERS}`}),
	searchLabel: msg({message: 'Search players', comment: `Accessible label of the search box. ${PLAYERS}`}),
	searchPlaceholder: msg({
		message: 'Name, Discord id or Steam id',
		comment: `Placeholder of the search box. Discord and Steam are brand names. ${PLAYERS}`,
	}),
	search: msg({message: 'Search', context: 'forge-players', comment: `Button that runs the search. ${PLAYERS}`}),
	hint: msg({
		message: 'Press Enter or Search to look up. The panel allows 20 searches a minute.',
		comment: `Hint under the search box. ${PLAYERS}`,
	}),
	invalid: msg({
		message: 'Type 1 to 64 characters, without control characters.',
		comment: `Error when the search text isn't accepted. ${PLAYERS}`,
	}),
	start: msg({
		message: 'Type a name or an id above. Results are grouped by person, with each server’s account under them.',
		comment: `Shown before the first search. ${PLAYERS}`,
	}),
	searching: msg({
		message: 'Searching for “{q}”…',
		comment: `Shown while a search runs. {q} is the search text. ${PLAYERS}`,
	}),
	failed: msg({message: 'The search didn’t finish', comment: `Title when the search failed. ${PLAYERS}`}),
	none: msg({
		message: 'No account matches “{q}”.',
		comment: `Shown when nothing matched. {q} is the search text. ${PLAYERS}`,
	}),
	noneHint: msg({
		message: 'Names match from their start; ids must be typed whole.',
		comment: `Hint under "No account matches". ${PLAYERS}`,
	}),
	count: msg({
		message:
			'{people, plural, one {# person} other {# people}} · {accounts, plural, one {# account} other {# accounts}}',
		comment: `How many people and game accounts the search found. ${PLAYERS}`,
	}),
	serverFailed: msg({
		message: '{server} couldn’t be searched ({error}).',
		comment: `Note when one game server didn't answer the search. {server} is its code, such as BR; {error} is a technical error key. ${PLAYERS}`,
	}),
	truncated: msg({
		message: 'More accounts match on {servers} than are shown. Narrow the search to see them all.',
		comment: `Note when some servers had more results than shown. {servers} is a list of server codes, such as BR, ITA. ${PLAYERS}`,
	}),
	resultsLabel: msg({message: 'Results, by person', comment: `Accessible label of the result list. ${PLAYERS}`}),
	matched: msg({
		message: 'Linked by the same Discord/Steam id, not verified',
		comment: `Badge on a person whose accounts on different servers were grouped by an id the game client reports itself. Discord and Steam are brand names. ${PLAYERS}`,
	}),
	matchedHint: msg({
		message:
			'The game client reports these ids itself. Treat the link as a claim, not proof, before acting on every account.',
		comment: `Explanation of the "Linked by the same Discord/Steam id" badge. ${PLAYERS}`,
	}),
	noIds: msg({
		message: 'No Discord or Steam id',
		comment: `Shown for a person with neither id. Discord and Steam are brand names. ${PLAYERS}`,
	}),
	discord: msg({
		message: 'Discord',
		context: 'forge-player-id',
		comment: `Kind of id: a Discord account. Brand name. ${PLAYERS}`,
	}),
	steam: msg({
		message: 'Steam',
		context: 'forge-player-id',
		comment: `Kind of id: a Steam account. Brand name. ${PLAYERS}`,
	}),
	characters: msg({
		message: '{count, plural, one {# character} other {# characters}}',
		comment: `How many characters a game account has. ${PLAYERS}`,
	}),
	lastSeen: msg({
		message: 'seen {when} ago',
		comment: `When the account last played. {when} is a short age, such as 3h or 2d. ${PLAYERS}`,
	}),
	open: msg({
		message: 'Open {name} on {server}',
		comment: `Accessible label of an account row. {name} is the account name, {server} a server code such as BR. ${PLAYERS}`,
	}),
	accountId: msg({message: 'Account {id}', comment: `A game account's number, such as Account 1042. ${PLAYERS}`}),
};

export const PLAYER_TEXT = {
	back: msg({message: 'Back to the results', comment: `Button that closes the account page. ${PLAYER}`}),
	loading: msg({message: 'Loading the account…', comment: `Shown while an account loads. ${PLAYER}`}),
	loadFailed: msg({
		message: 'This account couldn’t be loaded.',
		comment: `Title when an account didn't load. ${PLAYER}`,
	}),
	accountOn: msg({
		message: 'Account {id} on {server}',
		comment: `Under the account name: its number and server code, such as Account 1042 on BR. ${PLAYER}`,
	}),
	account: msg({message: 'Account', context: 'forge-player', comment: `Heading of the account's details. ${PLAYER}`}),
	accountIdLabel: msg({message: 'Account id', comment: `Label of the game account's number. ${PLAYER}`}),
	discordId: msg({message: 'Discord id', context: 'forge-player', comment: `Label of the Discord id. ${PLAYER}`}),
	steamId: msg({message: 'Steam id', comment: `Label of the Steam id. Steam is a brand name. ${PLAYER}`}),
	epicId: msg({message: 'Epic id', comment: `Label of the Epic Games id. Epic is a brand name. ${PLAYER}`}),
	locale: msg({message: 'Game language', comment: `Label of the language the player set in the game. ${PLAYER}`}),
	created: msg({
		message: 'Created',
		context: 'forge-player',
		comment: `Label of when the account was created. ${PLAYER}`,
	}),
	lastSeen: msg({message: 'Last seen', comment: `Label of when the account last played. ${PLAYER}`}),
	piiNote: msg({
		message: 'Hardware ids and IP addresses stay on the staff panel.',
		comment: `Note under the account details: some private details are never shown in Forge. ${PLAYER}`,
	}),
	characters: msg({message: 'Characters', comment: `Heading of the account's characters. ${PLAYER}`}),
	charactersFailed: msg({
		message: 'The character details couldn’t load ({error}).',
		comment: `Error in the characters section. {error} is a technical error key. ${PLAYER}`,
	}),
	charactersBrief: msg({
		message: 'Showing the short list the account itself carries.',
		comment: `Shown under the characters error when a shorter list is still available. ${PLAYER}`,
	}),
	noCharacters: msg({message: 'This account has no characters yet.', comment: `Empty characters section. ${PLAYER}`}),
	slot: msg({message: 'Slot {slot}', comment: `A character's slot number on the account, such as Slot 1. ${PLAYER}`}),
	characterIds: msg({
		message: 'id {id} · uuid {uuid}',
		comment: `A character's two technical ids. Keep "id" and "uuid" as they are. ${PLAYER}`,
	}),
	group: msg({
		message: '{group} · grade {grade}',
		comment: `A group a character is in, and its rank in it, such as "gryffindor · grade 2". ${PLAYER}`,
	}),
	noGroups: msg({message: 'No groups', comment: `Shown for a character that is in no group. ${PLAYER}`}),
	bans: msg({message: 'Bans', comment: `Heading of the account's bans. ${PLAYER}`}),
	bansFailed: msg({
		message: 'The bans couldn’t load ({error}).',
		comment: `Error in the bans section. {error} is a technical error key. ${PLAYER}`,
	}),
	noBans: msg({message: 'No ban was ever placed on this account.', comment: `Empty bans section. ${PLAYER}`}),
	banSubject: msg({
		message: 'Banned id: {provider} {subject}',
		comment: `What a ban applies to: the kind of id, such as discord, and the id. ${PLAYER}`,
	}),
	banPlaced: msg({message: 'Placed {time}', comment: `When a ban was placed. {time} is a date and time. ${PLAYER}`}),
	banEnds: msg({message: 'Ends {time}', comment: `When a ban ends. {time} is a date and time. ${PLAYER}`}),
	banNever: msg({message: 'Never ends', comment: `A ban without an end date. ${PLAYER}`}),
	banLifted: msg({message: 'Lifted {time}', comment: `When a ban was lifted. {time} is a date and time. ${PLAYER}`}),
	warnings: msg({message: 'Warnings', comment: `Heading of the account's warnings. ${PLAYER}`}),
	warningsFailed: msg({
		message: 'The warnings couldn’t load ({error}).',
		comment: `Error in the warnings section. {error} is a technical error key. ${PLAYER}`,
	}),
	noWarnings: msg({message: 'No warnings.', comment: `Empty warnings section. ${PLAYER}`}),
	warningGiven: msg({
		message: 'Given {time}',
		comment: `When a warning was given. {time} is a date and time. ${PLAYER}`,
	}),
	warningExpires: msg({message: 'Expires {time}', comment: `When a warning stops counting. ${PLAYER}`}),
	warningRevoked: msg({
		message: 'Revoked {time}',
		comment: `When a warning was revoked. {time} is a date and time. ${PLAYER}`,
	}),
	warningRevokedBy: msg({
		message: 'Revoked by {by} {time}',
		comment: `Who revoked a warning and when. {by} is a staff label; {time} a date and time. ${PLAYER}`,
	}),
	warningCharacter: msg({
		message: 'Character {id}',
		comment: `The character a warning was given to, by its id. ${PLAYER}`,
	}),
	more: msg({
		message: 'Showing the newest 25. Older ones are on the staff panel.',
		comment: `Shown when a section has more rows than shown. ${PLAYER}`,
	}),
};

export const BAN_STATE_TEXT: Record<BanState, MessageDescriptor> = {
	active: msg({message: 'In force', comment: `Ban state: the ban applies now. ${PLAYER}`}),
	expired: msg({message: 'Expired', context: 'forge-ban', comment: `Ban state: the ban ended. ${PLAYER}`}),
	lifted: msg({message: 'Lifted', comment: `Ban state: staff lifted the ban early. ${PLAYER}`}),
};

export const WARNING_STATE_TEXT: Record<WarningState, MessageDescriptor> = {
	active: msg({message: 'Counts', comment: `Warning state: the warning still counts. ${PLAYER}`}),
	expired: msg({
		message: 'Expired',
		context: 'forge-warning',
		comment: `Warning state: it stopped counting. ${PLAYER}`,
	}),
	revoked: msg({message: 'Revoked', context: 'forge-warning', comment: `Warning state: staff revoked it. ${PLAYER}`}),
};

/** The bridge's own message when it sent one, otherwise the fallback. */
export function staffFailureText(i18n: I18n, failure: StaffFailure | null, fallback: MessageDescriptor): string {
	return failure?.message || i18n._(fallback);
}
