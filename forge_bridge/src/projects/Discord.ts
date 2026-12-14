// SPDX-License-Identifier: AGPL-3.0-or-later

// Discord's /card command (/cartao in Portuguese): adds a card to a project from the team's Discord server. Discord
// posts each interaction to POST /forge/discord/interactions, signed with the application's key. The person is the
// Forge HUB user who linked that Discord account, and their roles in the project decide whether they may add cards.

import {createPublicKey, type KeyObject, verify} from 'node:crypto';
import type {Reply} from '../Protocol';
import type {ForgeData} from './ForgeData';
import type {Actor} from './Projects';
import {LIMITS, Refusal} from './Validate';

export interface DiscordCommandConfig {
	applicationId: string;
	guildId: string;
	/** The application's public key, 64 hex characters. */
	publicKey: string;
}

export const DISCORD_COMMAND = {
	name: 'card',
	name_localizations: {'pt-BR': 'cartao'},
	description: 'Add a card to a Forge project board',
	description_localizations: {'pt-BR': 'Cadastrar um cartão no quadro de um projeto do Forge'},
	type: 1,
	contexts: [0],
	options: [
		{
			type: 3,
			name: 'project',
			name_localizations: {'pt-BR': 'projeto'},
			description: 'Project',
			description_localizations: {'pt-BR': 'Projeto'},
			required: true,
			max_length: 40,
			autocomplete: true,
		},
		{
			type: 3,
			name: 'title',
			name_localizations: {'pt-BR': 'titulo'},
			description: 'Card title',
			description_localizations: {'pt-BR': 'Título do cartão'},
			required: true,
			max_length: LIMITS.title,
		},
		{
			type: 3,
			name: 'area',
			description: 'Area on the board',
			description_localizations: {'pt-BR': 'Área no quadro'},
			max_length: LIMITS.area,
			autocomplete: true,
		},
		{
			type: 3,
			name: 'stage',
			name_localizations: {'pt-BR': 'etapa'},
			description: 'Starting stage',
			description_localizations: {'pt-BR': 'Etapa inicial'},
			max_length: 40,
			autocomplete: true,
		},
		{
			type: 3,
			name: 'description',
			name_localizations: {'pt-BR': 'descricao'},
			description: 'Description',
			description_localizations: {'pt-BR': 'Descrição'},
			max_length: 4000,
		},
	],
};

const DISCORD_API = 'https://discord.com/api/v10';

/** Registers (or updates) the command on the team's server. Run once with the bot token, which is not kept. */
export async function registerDiscordCommand(
	config: Pick<DiscordCommandConfig, 'applicationId' | 'guildId'>,
	botToken: string,
	remote: typeof fetch = fetch,
): Promise<void> {
	const response = await remote(
		`${DISCORD_API}/applications/${config.applicationId}/guilds/${config.guildId}/commands`,
		{
			method: 'POST',
			headers: {Authorization: `Bot ${botToken}`, 'Content-Type': 'application/json'},
			body: JSON.stringify(DISCORD_COMMAND),
			signal: AbortSignal.timeout(10_000),
		},
	);
	if (!response.ok) throw new Error(`Discord refused the command: HTTP ${response.status} ${await response.text()}`);
}

export function discordPublicKey(hex: string): KeyObject {
	if (!/^[a-f\d]{64}$/i.test(hex))
		throw new Error('FORGE_DISCORD_PUBLIC_KEY must be the application’s 64-character public key');
	return createPublicKey({key: Buffer.from(`302a300506032b6570032100${hex}`, 'hex'), format: 'der', type: 'spki'});
}

interface Interaction {
	id?: string;
	type?: number;
	application_id?: string;
	guild_id?: string;
	locale?: string;
	member?: {user?: {id?: string}};
	data?: {name?: string; options?: Array<{name?: string; value?: unknown; focused?: boolean}>};
}

export interface DiscordDeps {
	config: DiscordCommandConfig;
	key: KeyObject;
	data: ForgeData;
	admins: ReadonlySet<string>;
	now?: () => number;
}

const say = (locale: string | undefined, en: string, pt: string) => (locale?.startsWith('pt') ? pt : en);

function message(content: string): Reply {
	return {status: 200, body: {type: 4, data: {content, flags: 64, allowed_mentions: {parse: []}}}};
}

/** Checks Discord's signature over the timestamp and the exact bytes it sent. */
export function signatureValid(
	key: KeyObject,
	headers: Record<string, string>,
	rawBody: Buffer,
	now: number = Date.now(),
): boolean {
	const timestamp = headers['x-signature-timestamp'];
	const signature = headers['x-signature-ed25519'];
	if (!timestamp || !/^\d{1,12}$/.test(timestamp) || !signature || !/^[a-f\d]{128}$/i.test(signature)) return false;
	if (Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
	return verify(null, Buffer.concat([Buffer.from(timestamp), rawBody]), key, Buffer.from(signature, 'hex'));
}

type Choice = {name: string; value: string};

/** Autocomplete: projects where the person may add cards, then that project's areas and stages. */
function choices(
	deps: DiscordDeps,
	actor: Actor | null,
	options: Record<string, {value?: unknown; focused?: boolean}>,
): Array<Choice> {
	if (!actor) return [];
	const focused = Object.entries(options).find(([, option]) => option.focused)?.[0];
	const typed = String(focused ? (options[focused]?.value ?? '') : '').toLocaleLowerCase();
	const matches = (name: string) => name.toLocaleLowerCase().includes(typed);
	const projects = deps.data.projects.list(actor).filter((project) => project.my_permissions.includes('cards.create'));
	if (focused === 'project') {
		return projects
			.filter((project) => matches(project.name) || matches(project.slug))
			.map((project) => ({name: project.name, value: project.slug}));
	}
	const project = projects.find((entry) => entry.slug === options.project?.value);
	if (!project) return [];
	if (focused === 'area')
		return deps.data.projects
			.areas(project.id)
			.filter(matches)
			.map((area) => ({name: area, value: area}));
	if (focused === 'stage') {
		return deps.data.projects
			.stages(project.id)
			.filter((stage) => matches(stage.name))
			.map((stage) => ({name: stage.name, value: stage.id}));
	}
	return [];
}

export async function answerDiscord(
	headers: Record<string, string>,
	rawBodyBase64: string | null,
	deps: DiscordDeps,
): Promise<Reply> {
	const raw = Buffer.from(rawBodyBase64 ?? '', 'base64');
	if (raw.length === 0 || raw.length > 65_536 || !signatureValid(deps.key, headers, raw, deps.now?.())) {
		return {status: 401, body: {code: 'invalid_signature', message: 'Invalid request signature.'}};
	}
	let interaction: Interaction;
	try {
		interaction = JSON.parse(raw.toString('utf8')) as Interaction;
	} catch {
		return {status: 400, body: {code: 'bad_request', message: 'The interaction is not JSON.'}};
	}
	if (interaction.type === 1) return {status: 200, body: {type: 1}};
	const locale = interaction.locale;
	const options = Object.fromEntries((interaction.data?.options ?? []).map((option) => [option.name ?? '', option]));
	const ours =
		interaction.application_id === deps.config.applicationId &&
		interaction.guild_id === deps.config.guildId &&
		interaction.data?.name === DISCORD_COMMAND.name;
	const discordId = interaction.member?.user?.id;
	const userId = ours && discordId ? deps.data.projects.userByDiscord(discordId) : null;
	const actor: Actor | null = userId ? {userId, admin: deps.admins.has(userId)} : null;
	if (interaction.type === 4) {
		return {status: 200, body: {type: 8, data: {choices: ours ? choices(deps, actor, options).slice(0, 25) : []}}};
	}
	if (interaction.type !== 2 || !ours || !discordId || !interaction.id) {
		return message(
			say(
				locale,
				'This command only works on the team’s Discord server.',
				'Este comando só funciona no servidor Discord da equipe.',
			),
		);
	}
	const earlier = deps.data.discordReply(interaction.id);
	if (earlier) return message(earlier);
	if (!actor) {
		return message(
			say(
				locale,
				'Link this Discord account in Forge HUB (Settings, Connections), then open Forge once.',
				'Vincule esta conta do Discord no Forge HUB (Configurações, Conexões) e abra o Forge uma vez.',
			),
		);
	}
	try {
		const access = deps.data.projects.access(String(options.project?.value ?? ''), actor);
		const card = deps.data.cards.create(access, {
			title: options.title?.value,
			area: options.area?.value ?? '',
			stage: options.stage?.value,
			notes: options.description?.value ?? '',
		});
		const stage =
			deps.data.projects.stages(access.project.id).find((entry) => entry.id === card.stage)?.name ?? card.stage;
		const reply = say(
			locale,
			`${card.ref} added to ${access.project.name} · ${stage}: ${card.title}`,
			`${card.ref} criado em ${access.project.name} · ${stage}: ${card.title}`,
		);
		deps.data.saveDiscordReply(interaction.id, reply);
		return message(reply);
	} catch (error) {
		if (!(error instanceof Refusal)) throw error;
		return message(error.message);
	}
}
