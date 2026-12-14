// SPDX-License-Identifier: AGPL-3.0-or-later

// The board as an MCP server (streamable HTTP, JSON replies only), so Claude or Codex can read and change it as the
// staff member whose key they hold. Every call checks with the panel that the key's owner is still staff.

import type {Reply} from '../Protocol';
import {BoardError, LIMITS, PRIORITIES, STAGES, type StageId} from './BoardModel';
import type {BoardStore} from './BoardStore';
import {hashMcpKey, looksLikeMcpKey} from './McpKeys';
import type {StaffGate} from './StaffGate';

const PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];

const str = (description: string, maxLength?: number) => ({type: 'string', description, ...(maxLength ? {maxLength} : {})});
const stageField = {type: 'string', enum: [...STAGES], description: 'ideas, planned, in_progress, review or done'};
const detailsField = {
	type: 'object',
	additionalProperties: false,
	description: 'Optional extras. On update_card only the parts you send are replaced.',
	properties: {
		priority: {type: 'string', enum: [...PRIORITIES]},
		tags: {type: 'array', maxItems: LIMITS.tags, items: str('A tag', LIMITS.tag)},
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
		images: {
			type: 'array',
			maxItems: LIMITS.images,
			items: {
				type: 'object',
				additionalProperties: false,
				required: ['src'],
				properties: {caption: str('Caption', LIMITS.caption), src: str('https address of the image', LIMITS.url)},
			},
		},
	},
};
const cardFields = {
	title: str('Card title', LIMITS.title),
	area: str('Exact name of one of the board’s areas (list_board gives them)', LIMITS.area),
	stage: stageField,
	owner: str('Who is responsible, as free text', LIMITS.owner),
	due: str('Due date as YYYY-MM-DD, or empty', 10),
	notes: str('Description', LIMITS.notes),
	details: detailsField,
};

interface Tool {
	name: string;
	description: string;
	inputSchema: {type: 'object'; properties: Record<string, unknown>; required: Array<string>; additionalProperties: false};
	run(args: Record<string, unknown>, store: BoardStore, actor: string): unknown;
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

const TOOLS: Array<Tool> = [
	tool(
		'list_board',
		'The board: its stages, its areas and every card that is not archived (a summary of each). Filter by area or stage.',
		{area: str('Only this area'), stage: stageField},
		[],
		(args, store) => {
			const view = store.view();
			return {
				...view,
				cards: view.cards.filter(
					(card) =>
						(args.area === undefined || card.area === args.area) &&
						(args.stage === undefined || card.stage === (args.stage as StageId)),
				),
			};
		},
	),
	tool('get_card', 'One card in full, with its checklist, links, images and revision.', {id: str('Card id')}, ['id'], (args, store) =>
		store.card(String(args.id ?? '')),
	),
	tool('create_area', 'Adds an area (a tab of the board).', {name: str('Area name', LIMITS.area)}, ['name'], (args, store) =>
		store.addArea(args.name),
	),
	tool('create_card', 'Adds a card. The stage defaults to ideas.', cardFields, ['title', 'area'], (args, store, actor) =>
		store.createCard(args, actor),
	),
	tool(
		'move_card',
		'Moves a card to another stage (to the end of that column).',
		{id: str('Card id'), stage: stageField},
		['id', 'stage'],
		(args, store, actor) => store.moveCard(String(args.id ?? ''), args.stage, actor),
	),
	tool(
		'update_card',
		'Changes the fields you send. Send the revision get_card gave; if someone changed the card since, read it again.',
		{id: str('Card id'), revision: {type: 'integer'}, ...cardFields},
		['id', 'revision'],
		(args, store, actor) => {
			const id = String(args.id ?? '');
			const {id: _id, ...input} = args;
			if (input.details !== undefined && input.details !== null && typeof input.details === 'object') {
				input.details = {...store.card(id).details, ...(input.details as object)};
			}
			return store.updateCard(id, input, actor);
		},
	),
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
	store: BoardStore;
	gate: StaffGate;
}

/** Answers one JSON-RPC message sent to POST /forge/mcp with the X-Forge-Key header. */
export async function answerMcp(body: unknown, key: string | undefined, deps: McpDeps): Promise<Reply> {
	const message = (body ?? {}) as RpcMessage;
	if (Array.isArray(body) || typeof body !== 'object' || body === null || message.jsonrpc !== '2.0') {
		return rpcError(null, -32600, 'Send one JSON-RPC 2.0 message.', 400);
	}
	if (!looksLikeMcpKey(key)) return rpcError(message.id, -32001, 'Send your Forge board key in X-Forge-Key.', 403);
	const discordId = deps.store.mcpKeyOwner(hashMcpKey(key));
	if (!discordId) return rpcError(message.id, -32001, 'This Forge board key was removed or replaced.', 403);
	let actor: string;
	try {
		actor = (await deps.gate.require(discordId)).access.display;
	} catch (error) {
		const refusal = error instanceof BoardError ? error : null;
		return rpcError(message.id, -32001, refusal?.message ?? 'The staff panel isn’t responding.', refusal?.status ?? 503);
	}
	const isNotification = message.id === undefined;
	switch (message.method) {
		case 'initialize': {
			const asked = (message.params as {protocolVersion?: unknown} | undefined)?.protocolVersion;
			const version = typeof asked === 'string' && PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0];
			return rpcResult(message.id, {
				protocolVersion: version,
				capabilities: {tools: {}},
				serverInfo: {name: 'forge-board', title: 'Forge board', version: '1.0.0'},
				instructions:
					'The Rath Forge staff board. Cards sit in areas and move through the stages ideas, planned, in_progress, review and done. Call list_board first.',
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
				const result = found.run((args ?? {}) as Record<string, unknown>, deps.store, actor);
				return rpcResult(message.id, {content: [{type: 'text', text: JSON.stringify(result)}]});
			} catch (error) {
				if (!(error instanceof BoardError)) throw error;
				return rpcResult(message.id, {isError: true, content: [{type: 'text', text: error.message}]});
			}
		}
		default:
			if (isNotification) return {status: 202};
			return rpcError(message.id, -32601, `Unknown method ${String(message.method)}.`);
	}
}
