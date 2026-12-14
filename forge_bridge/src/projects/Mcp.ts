// SPDX-License-Identifier: AGPL-3.0-or-later

// Forge's projects as an MCP server (streamable HTTP, JSON replies only), so Claude or Codex can read and change
// boards as the person whose key they hold, and only where that person's roles hold mcp.use. Tool names follow the
// Rath Forge Hub website's MCP server, which Forge HUB replaces.

import type {Reply} from '../Protocol';
import {Cards} from './Cards';
import type {ForgeData} from './ForgeData';
import {hashMcpKey, looksLikeMcpKey} from './McpKeys';
import type {Access, Actor} from './Projects';
import {CARD_TYPES, PRIORITIES} from './ProjectTypes';
import {LIMITS, notAllowed, Refusal} from './Validate';

const PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];

const str = (description: string, maxLength?: number) => ({
	type: 'string',
	description,
	...(maxLength ? {maxLength} : {}),
});
const strings = (description: string, maxItems: number) => ({
	type: 'array',
	maxItems,
	items: {type: 'string'},
	description,
});
const project = str('The project’s slug (projects_list gives it)', 40);
const card = str('The card, as KEY-number (CRX-12) or its number', 20);

const cardFields = {
	title: str('Card title', LIMITS.title),
	type: {type: 'string', enum: [...CARD_TYPES]},
	stage: str('A stage id of the project (cards_list gives the stages)', 40),
	area: str('Exact name of one of the board’s areas, or empty', LIMITS.area),
	priority: {type: 'string', enum: [...PRIORITIES]},
	assignee: {type: ['string', 'null'], description: 'A member’s user id (cards_list gives the people), or null'},
	due: str('Due date as YYYY-MM-DD, or empty', 10),
	notes: str('Description, Markdown', LIMITS.notes),
	tags: strings('Tags', LIMITS.tags),
	servers: strings('Game server codes of the project', LIMITS.servers),
	parent: {type: ['integer', 'null'], description: 'The parent card’s number, or null'},
	blocked_reason: {type: ['string', 'null'], description: 'Why the card is blocked, or null when it is not'},
	links: {
		type: 'array',
		maxItems: LIMITS.links,
		items: {
			type: 'object',
			additionalProperties: false,
			required: ['url'],
			properties: {label: str('Link name', LIMITS.linkLabel), url: str('http or https address', LIMITS.url)},
		},
	},
	checklist: {
		type: 'array',
		maxItems: LIMITS.checklist,
		items: {
			type: 'object',
			additionalProperties: false,
			required: ['text'],
			properties: {text: str('The task', LIMITS.checklistText), done: {type: 'boolean'}},
		},
	},
	pull_requests: strings('Pull request addresses', LIMITS.pullRequests),
};

interface Tool {
	name: string;
	description: string;
	inputSchema: {
		type: 'object';
		properties: Record<string, unknown>;
		required: Array<string>;
		additionalProperties: false;
	};
	run(args: Record<string, unknown>, data: ForgeData, actor: Actor): unknown;
}

function tool(
	name: string,
	description: string,
	properties: Record<string, unknown>,
	required: Array<string>,
	run: Tool['run'],
): Tool {
	return {name, description, inputSchema: {type: 'object', properties, required, additionalProperties: false}, run};
}

/** The project named in the arguments, where the key's owner holds mcp.use. */
function within(args: Record<string, unknown>, data: ForgeData, actor: Actor): Access {
	const access = data.projects.access(String(args.project ?? ''), actor);
	if (!access.permissions.includes('mcp.use'))
		throw notAllowed('Your roles in this project don’t allow Claude or Codex to work in it.');
	return access;
}

const TOOLS: Array<Tool> = [
	tool(
		'projects_list',
		'The projects you are a member of: slug, name, card key and what you may do in each.',
		{},
		[],
		(_args, data, actor) =>
			data.projects
				.list(actor)
				.filter((entry) => entry.my_permissions.includes('mcp.use'))
				.map(({slug, name, key, my_permissions}) => ({slug, name, key, permissions: my_permissions})),
	),
	tool(
		'cards_list',
		'A project’s board: its stages, areas, game servers, members and every card not archived (a summary of each). Filter by stage, area or assignee.',
		{
			project,
			stage: str('Only this stage id'),
			area: str('Only this area'),
			assignee: str('Only cards assigned to this user id'),
		},
		['project'],
		(args, data, actor) => {
			const board = data.cards.board(within(args, data, actor));
			return {
				...board,
				cards: board.cards.filter(
					(entry) =>
						(args.stage === undefined || entry.stage === args.stage) &&
						(args.area === undefined || entry.area === args.area) &&
						(args.assignee === undefined || entry.assignee?.id === args.assignee),
				),
			};
		},
	),
	tool(
		'cards_read',
		'One card in full: description, checklist, links, sub-cards, comments and revision.',
		{project, card},
		['project', 'card'],
		(args, data, actor) => data.cards.card(within(args, data, actor), Cards.number(args.card)),
	),
	tool(
		'cards_create',
		'Adds a card. The stage defaults to the board’s first.',
		{project, ...cardFields},
		['project', 'title'],
		(args, data, actor) => {
			const {project: _project, ...input} = args;
			return data.cards.create(within(args, data, actor), input);
		},
	),
	tool(
		'cards_update',
		'Changes the fields you send. Send the revision cards_read gave; if someone changed the card since, read it again.',
		{project, card, revision: {type: 'integer'}, ...cardFields},
		['project', 'card', 'revision'],
		(args, data, actor) => {
			const {project: _project, card: _card, ...input} = args;
			return data.cards.update(within(args, data, actor), Cards.number(args.card), input);
		},
	),
	tool(
		'cards_move',
		'Moves a card to another stage, at the end of it or just above another card.',
		{
			project,
			card,
			stage: str('A stage id of the project', 40),
			before: {type: ['integer', 'null'], description: 'Land above this card number'},
		},
		['project', 'card', 'stage'],
		(args, data, actor) =>
			data.cards.move(within(args, data, actor), Cards.number(args.card), {stage: args.stage, before: args.before}),
	),
	tool(
		'cards_comment',
		'Adds a comment (Markdown) to a card.',
		{project, card, body: str('The comment', LIMITS.comment)},
		['project', 'card', 'body'],
		(args, data, actor) => data.cards.comment(within(args, data, actor), Cards.number(args.card), args.body),
	),
	tool(
		'cards_archive',
		'Archives a card. Only a person can bring it back.',
		{project, card},
		['project', 'card'],
		(args, data, actor) => {
			data.cards.archive(within(args, data, actor), Cards.number(args.card));
			return {archived: true};
		},
	),
	tool('my_tasks', 'Your open cards across projects.', {}, [], (_args, data, actor) => data.cards.myTasks(actor)),
];

interface RpcMessage {
	jsonrpc?: unknown;
	id?: unknown;
	method?: unknown;
	params?: unknown;
}

function rpcResult(id: unknown, result: unknown): Reply {
	return {status: 200, body: {jsonrpc: '2.0', id, result}};
}

function rpcError(id: unknown, code: number, message: string, status = 200): Reply {
	return {status, body: {jsonrpc: '2.0', id: id ?? null, error: {code, message}}};
}

export interface McpDeps {
	data: ForgeData;
	admins: ReadonlySet<string>;
}

/** Answers one JSON-RPC message sent to POST /forge/mcp with the X-Forge-Key header. */
export function answerMcp(body: unknown, key: string | undefined, deps: McpDeps): Reply {
	const message = (body ?? {}) as RpcMessage;
	if (Array.isArray(body) || typeof body !== 'object' || body === null || message.jsonrpc !== '2.0') {
		return rpcError(null, -32600, 'Send one JSON-RPC 2.0 message.', 400);
	}
	if (!looksLikeMcpKey(key)) return rpcError(message.id, -32001, 'Send your Forge key in X-Forge-Key.', 403);
	const userId = deps.data.mcpKeyOwner(hashMcpKey(key));
	if (!userId) return rpcError(message.id, -32001, 'This Forge key was removed or replaced.', 403);
	const actor: Actor = {userId, admin: deps.admins.has(userId)};
	const isNotification = message.id === undefined;
	switch (message.method) {
		case 'initialize': {
			const asked = (message.params as {protocolVersion?: unknown} | undefined)?.protocolVersion;
			const version = typeof asked === 'string' && PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0];
			return rpcResult(message.id, {
				protocolVersion: version,
				capabilities: {tools: {}},
				serverInfo: {name: 'forge', title: 'Forge HUB projects', version: '2.0.0'},
				instructions:
					'Rath Forge’s projects in Forge HUB. Each project has a board of cards that move through its stages. Call projects_list first, then cards_list for a project.',
			});
		}
		case 'ping':
			return rpcResult(message.id, {});
		case 'tools/list':
			return rpcResult(message.id, {
				tools: TOOLS.map(({name, description, inputSchema}) => ({name, description, inputSchema})),
			});
		case 'tools/call': {
			const params = (message.params ?? {}) as {name?: unknown; arguments?: unknown};
			const found = TOOLS.find((entry) => entry.name === params.name);
			if (!found) return rpcError(message.id, -32602, `There is no tool ${String(params.name)}.`);
			const args = params.arguments;
			if (args !== undefined && (args === null || typeof args !== 'object' || Array.isArray(args))) {
				return rpcError(message.id, -32602, 'Tool arguments must be an object.');
			}
			try {
				const result = found.run((args ?? {}) as Record<string, unknown>, deps.data, actor);
				return rpcResult(message.id, {content: [{type: 'text', text: JSON.stringify(result)}]});
			} catch (error) {
				if (!(error instanceof Refusal)) throw error;
				return rpcResult(message.id, {isError: true, content: [{type: 'text', text: error.message}]});
			}
		}
		default:
			if (isNotification) return {status: 202};
			return rpcError(message.id, -32601, `Unknown method ${String(message.method)}.`);
	}
}
