// SPDX-License-Identifier: AGPL-3.0-or-later

// Run with: pnpm --filter fluxer_app exec tsx --test src/features/forge/staff/StaffHelpers.test.ts

import assert from 'node:assert/strict';
import {describe, test} from 'node:test';
import {
	accountCount,
	banState,
	canRetry,
	charactersView,
	cleanTicketSearch,
	defaultInboxFilter,
	fileKb,
	hasPermission,
	INBOX_CATEGORIES,
	inboxParams,
	messageTone,
	permissionScope,
	personIds,
	personKey,
	playersParams,
	SEARCH_GAP_MS,
	SEARCH_REPEAT_MS,
	type StaffAccessLike,
	searchAllowed,
	searchKey,
	sectionView,
	serverChoices,
	serverCode,
	serverState,
	shortCommit,
	sortedMessages,
	sortServers,
	ticketFlags,
	uptimeParts,
	validPlayerQuery,
	warningState,
} from '@app/features/forge/staff/StaffHelpers';
import type {
	PlayerSearchPerson,
	ServerDto,
	StaffMessageDto,
	StaffTicketSummary,
} from '@app/features/forge/staff/StaffTypes';

const HOUR = 3_600_000;

function access(overrides: Partial<StaffAccessLike> = {}): StaffAccessLike {
	return {
		servers: ['br', 'ita'],
		permissions: [
			{permission: 'tickets.read', servers: ['br']},
			{permission: 'server.view', servers: '*'},
			{permission: 'players.view', servers: []},
		],
		...overrides,
	};
}

function server(overrides: Partial<ServerDto>): ServerDto {
	return {
		id: 'br',
		name: 'Brasil',
		os: 'linux',
		channel: 'live',
		enabled: true,
		online: true,
		status: null,
		version: '1.2.3',
		...overrides,
	};
}

function row(overrides: Partial<StaffTicketSummary>): StaffTicketSummary {
	return {
		id: 1,
		serverId: 'br',
		category: 'support',
		status: 'open',
		subject: 'Help',
		openerDiscordId: '123',
		openerDisplay: 'Ana',
		claimedBy: null,
		closedAt: null,
		createdAt: 0,
		updatedAt: 0,
		waitingSince: null,
		claimedByDisplay: null,
		...overrides,
	};
}

function message(overrides: Partial<StaffMessageDto>): StaffMessageDto {
	return {
		id: 1,
		authorKind: 'player',
		authorUserId: null,
		authorDisplay: 'Ana',
		signature: null,
		internal: false,
		source: 'portal',
		body: 'Oi',
		at: 0,
		files: [],
		...overrides,
	};
}

function person(
	accounts: Array<[string, string]>,
	ids: Partial<PlayerSearchPerson['person']> = {},
): PlayerSearchPerson {
	return {
		person: {discordIds: [], steamIds: [], ...ids},
		accounts: accounts.map(([serverId, id]) => ({
			server: serverId,
			pii: false,
			account: {
				id,
				displayName: `p${id}`,
				discordId: null,
				steamId: null,
				epicId: null,
				lastSeenAt: 0,
				characterCount: 1,
			},
		})),
		match: null,
	};
}

describe('access', () => {
	test('a permission counts only when it covers at least one server', () => {
		assert.equal(hasPermission(access(), 'tickets.read'), true);
		assert.equal(hasPermission(access(), 'server.view'), true);
		assert.equal(hasPermission(access(), 'players.view'), false);
		assert.equal(hasPermission(access(), 'tickets.manage'), false);
		assert.equal(hasPermission(null, 'tickets.read'), false);
	});

	test('permissionScope gives the servers or *', () => {
		assert.deepEqual(permissionScope(access(), 'tickets.read'), ['br']);
		assert.equal(permissionScope(access(), 'server.view'), '*');
		assert.equal(permissionScope(access(), 'players.view'), null);
	});

	test('serverChoices: the granted servers, else the person’s servers, else the known ones', () => {
		const known = [server({id: 'br', name: 'Brasil'}), server({id: 'ita', name: 'Italia'})];
		assert.deepEqual(serverChoices(['br'], '*', known), [{id: 'br', name: 'Brasil'}]);
		assert.deepEqual(serverChoices('*', ['ita', 'lab'], known), [
			{id: 'ita', name: 'Italia'},
			{id: 'lab', name: 'LAB'},
		]);
		assert.deepEqual(serverChoices('*', '*', known), [
			{id: 'br', name: 'Brasil'},
			{id: 'ita', name: 'Italia'},
		]);
		assert.deepEqual(serverChoices('*', '*', []), []);
		assert.deepEqual(serverChoices(null, ['br'], known), []);
		assert.deepEqual(serverChoices(['br', 'br'], '*', []), [{id: 'br', name: 'BR'}]);
	});

	test('serverCode upper-cases the id', () => {
		assert.equal(serverCode('ita'), 'ITA');
	});
});

describe('errors', () => {
	test('retry is offered when asking again can help', () => {
		for (const code of [null, 'rate_limited', 'server_unreachable', 'panel_unavailable', 'panel_error']) {
			assert.equal(canRetry(code), true, String(code));
		}
		for (const code of ['needs_discord', 'no_role', 'not_allowed', 'not_found', 'invalid', 'feature_off']) {
			assert.equal(canRetry(code), false, code);
		}
	});
});

describe('inbox query', () => {
	test('the default filter asks for the active queue, first page', () => {
		assert.equal(inboxParams(defaultInboxFilter()).toString(), 'status=active&page=1');
	});

	test('every filter is passed on; defaults are left out', () => {
		const params = inboxParams({
			status: 'waiting',
			server: 'br',
			category: 'bug',
			claimed: 'me',
			q: '  #12 lag  ',
			sort: 'newest',
			page: 3,
		});
		assert.equal(
			params.toString(),
			'status=waiting&server=br&category=bug&claimedBy=me&q=%2312+lag&sort=newest&page=3',
		);
	});

	test('status all sends no status; claimed any and sort queue are left out', () => {
		const params = inboxParams({...defaultInboxFilter(), status: 'all', claimed: 'none'});
		assert.equal(params.get('status'), null);
		assert.equal(params.get('claimedBy'), 'none');
		assert.equal(params.get('sort'), null);
	});

	test('a bad page reads as the first', () => {
		assert.equal(inboxParams({...defaultInboxFilter(), page: 0}).get('page'), '1');
		assert.equal(inboxParams({...defaultInboxFilter(), page: Number.NaN}).get('page'), '1');
	});

	test('search text is trimmed, cleaned of control characters and capped at 100', () => {
		assert.equal(cleanTicketSearch('  a\u0000b  '), 'a b');
		assert.equal(cleanTicketSearch('x'.repeat(150)).length, 100);
		assert.equal(cleanTicketSearch('   '), '');
		assert.equal(inboxParams({...defaultInboxFilter(), q: '   '}).get('q'), null);
	});

	test('appeals are never offered as a category', () => {
		assert.equal(INBOX_CATEGORIES.includes('appeal'), false);
		assert.equal(INBOX_CATEGORIES.includes('support'), true);
	});
});

describe('tickets', () => {
	test('late flags: open and unclaimed 2 h, waiting on the player 48 h', () => {
		const now = 100 * HOUR;
		assert.deepEqual(ticketFlags(row({createdAt: now - 2 * HOUR}), now), ['unclaimed_late']);
		assert.deepEqual(ticketFlags(row({createdAt: now - HOUR}), now), []);
		assert.deepEqual(ticketFlags(row({createdAt: 0, claimedBy: 'u1'}), now), []);
		assert.deepEqual(ticketFlags(row({status: 'waiting', waitingSince: now - 48 * HOUR}), now), ['waiting_late']);
		assert.deepEqual(ticketFlags(row({status: 'waiting', waitingSince: now - 47 * HOUR}), now), []);
		assert.deepEqual(ticketFlags(row({status: 'closed', createdAt: 0}), now), []);
	});

	test('message tones: player, staff, internal note, system', () => {
		assert.equal(messageTone({authorKind: 'player', internal: false}), 'player');
		assert.equal(messageTone({authorKind: 'staff', internal: false}), 'staff');
		assert.equal(messageTone({authorKind: 'staff', internal: true}), 'note');
		assert.equal(messageTone({authorKind: 'system', internal: false}), 'system');
	});

	test('messages are sorted oldest first, then by id', () => {
		const sorted = sortedMessages([message({id: 3, at: 5}), message({id: 2, at: 1}), message({id: 1, at: 5})]);
		assert.deepEqual(
			sorted.map((m) => m.id),
			[2, 1, 3],
		);
	});

	test('file sizes in whole KB, at least 1', () => {
		assert.equal(fileKb(0), 1);
		assert.equal(fileKb(1536), 2);
		assert.equal(fileKb(10 * 1024), 10);
	});
});

describe('servers', () => {
	test('state from the agent and the process', () => {
		assert.equal(serverState(server({online: false})), 'offline');
		assert.equal(serverState(server({status: null})), 'waiting');
		const status = {
			pid: 1,
			uptimeS: 1,
			gameDb: 'up' as const,
			deployedCommit: null,
			players: null,
			hardStop: false,
			clockSkewMs: null,
		};
		assert.equal(serverState(server({status: {...status, process: 'running'}})), 'up');
		assert.equal(serverState(server({status: {...status, process: 'stopped'}})), 'down');
		assert.equal(serverState(server({status: {...status, process: 'starting'}})), 'starting');
		assert.equal(serverState(server({status: {...status, process: 'unknown'}})), 'starting');
	});

	test('sorted: enabled first, then live, staging, lab, then by name', () => {
		const sorted = sortServers([
			server({id: 'lab', name: 'Lab', channel: 'lab'}),
			server({id: 'off', name: 'Old', enabled: false}),
			server({id: 'ita', name: 'Italia'}),
			server({id: 'br', name: 'Brasil'}),
			server({id: 'stg', name: 'Staging', channel: 'staging'}),
		]);
		assert.deepEqual(
			sorted.map((s) => s.id),
			['br', 'ita', 'stg', 'lab', 'off'],
		);
	});

	test('uptime in days, hours and minutes', () => {
		assert.deepEqual(uptimeParts(0), {days: 0, hours: 0, minutes: 0});
		assert.deepEqual(uptimeParts(3 * 86_400 + 4 * 3600 + 5 * 60 + 59), {days: 3, hours: 4, minutes: 5});
		assert.deepEqual(uptimeParts(-5), {days: 0, hours: 0, minutes: 0});
	});

	test('short commit', () => {
		assert.equal(shortCommit('0123456789abcdef'), '0123456');
		assert.equal(shortCommit(null), '');
	});
});

describe('players', () => {
	test('query rule: 1 to 64 characters after trimming, no control or format characters', () => {
		assert.equal(validPlayerQuery('Ana'), true);
		assert.equal(validPlayerQuery('  '), false);
		assert.equal(validPlayerQuery('x'.repeat(64)), true);
		assert.equal(validPlayerQuery('x'.repeat(65)), false);
		assert.equal(validPlayerQuery('a\u0007b'), false);
		assert.equal(validPlayerQuery('a​b'), false);
	});

	test('search params: server or all, trimmed query', () => {
		assert.equal(playersParams('br', ' Ana ').toString(), 'server=br&q=Ana');
		assert.equal(playersParams('', 'Ana').toString(), 'server=all&q=Ana');
	});

	test('rationing: no search sooner than the gap; the same answered search not again within 10 s', () => {
		const key = searchKey('all', 'ana');
		assert.equal(searchAllowed(null, key, 0), true);
		const last = {key, at: 1000, failed: false};
		assert.equal(searchAllowed(last, searchKey('all', 'bia'), 1000 + SEARCH_GAP_MS - 1), false);
		assert.equal(searchAllowed(last, searchKey('all', 'bia'), 1000 + SEARCH_GAP_MS), true);
		assert.equal(searchAllowed(last, key, 1000 + SEARCH_GAP_MS), false);
		assert.equal(searchAllowed(last, key, 1000 + SEARCH_REPEAT_MS), true);
		assert.equal(searchAllowed({...last, failed: true}, key, 1000 + SEARCH_GAP_MS), true);
		assert.equal(searchKey('', ' ana '), searchKey('all', 'ana'));
	});

	test('people: key, ids and account count', () => {
		const a = person(
			[
				['br', '1'],
				['ita', '7'],
			],
			{discordIds: ['d1'], steamIds: ['s1']},
		);
		const b = person([['br', '2']]);
		assert.equal(personKey(a), 'br:1|ita:7');
		assert.deepEqual(personIds(a), [
			{kind: 'discord', id: 'd1'},
			{kind: 'steam', id: 's1'},
		]);
		assert.deepEqual(personIds(b), []);
		assert.equal(accountCount([a, b]), 3);
	});

	test('sections: rows, or the error', () => {
		assert.deepEqual(sectionView({rows: [1, 2], truncated: true}), {state: 'ok', rows: [1, 2], truncated: true});
		assert.deepEqual(sectionView({error: 'agent.timeout'}), {state: 'error', error: 'agent.timeout', rows: []});
	});

	test('characters fall back to the brief list on error', () => {
		const brief = [{id: '1', uuid: 'u', slot: 1, name: 'Hermione', status: 'active', groups: []}];
		assert.deepEqual(charactersView({error: 'gamedb.timeout', brief}), {
			state: 'error',
			error: 'gamedb.timeout',
			rows: brief,
		});
		assert.equal(charactersView({rows: [], truncated: false}).state, 'ok');
	});

	test('ban and warning states', () => {
		assert.equal(banState({revokedAt: 5, expiresAt: null}, 10), 'lifted');
		assert.equal(banState({revokedAt: null, expiresAt: 5}, 10), 'expired');
		assert.equal(banState({revokedAt: null, expiresAt: 50}, 10), 'active');
		assert.equal(banState({revokedAt: null, expiresAt: null}, 10), 'active');
		assert.equal(warningState({revokedAt: 5, expiresAt: null}, 10), 'revoked');
		assert.equal(warningState({revokedAt: null, expiresAt: 10}, 10), 'expired');
		assert.equal(warningState({revokedAt: null, expiresAt: null}, 10), 'active');
	});
});
