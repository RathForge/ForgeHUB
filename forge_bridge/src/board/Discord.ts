// SPDX-License-Identifier: AGPL-3.0-or-later

// Discord's /card command (/cartao in Portuguese): adds a card from the team's Discord server. Discord posts each
// interaction to POST /forge/discord/interactions, signed with the application's key; the person must be staff in
// the panel, found by their Discord id, so no separate invite or link is needed.

import {createPublicKey, type KeyObject, verify} from 'node:crypto';
import type {Reply} from '../Protocol';
import {BoardError, LIMITS, STAGES, type StageId} from './BoardModel';
import type {BoardStore} from './BoardStore';
import type {StaffGate} from './StaffGate';

export interface DiscordCommandConfig {
	applicationId: string;
	guildId: string;
	/** The application's public key, 64 hex characters. */
	publicKey: string;
}

const STAGE_NAMES: Record<StageId, {en: string; pt: string}> = {
	ideas: {en: 'Ideas', pt: 'Ideias'},
	planned: {en: 'Planned', pt: 'Planejado'},
	in_progress: {en: 'In progress', pt: 'Em andamento'},
	review: {en: 'In review', pt: 'Em revisão'},
	done: {en: 'Done', pt: 'Concluído'},
};

export const DISCORD_COMMAND = {
	name: 'card',
	name_localizations: {'pt-BR': 'cartao'},
	description: 'Add a card to the Forge board',
	description_localizations: {'pt-BR': 'Cadastrar um cartão no quadro do Forge'},
	type: 1,
	contexts: [0],
	options: [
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
			required: true,
			max_length: LIMITS.area,
			autocomplete: true,
		},
		{
			type: 3,
			name: 'stage',
			name_localizations: {'pt-BR': 'etapa'},
			description: 'Starting stage',
			description_localizations: {'pt-BR': 'Etapa inicial'},
			choices: STAGES.map((stage) => ({
				name: STAGE_NAMES[stage].en,
				name_localizations: {'pt-BR': STAGE_NAMES[stage].pt},
				value: stage,
			})),
		},
		{
			type: 3,
			name: 'description',
			name_localizations: {'pt-BR': 'descricao'},
			description: 'Description',
			description_localizations: {'pt-BR': 'Descrição'},
			max_length: LIMITS.notes,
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
	const response = await remote(`${DISCORD_API}/applications/${config.applicationId}/guilds/${config.guildId}/commands`, {
		method: 'POST',
		headers: {Authorization: `Bot ${botToken}`, 'Content-Type': 'application/json'},
		body: JSON.stringify(DISCORD_COMMAND),
		signal: AbortSignal.timeout(10_000),
	});
	if (!response.ok) throw new Error(`Discord refused the command: HTTP ${response.status} ${await response.text()}`);
}

export function discordPublicKey(hex: string): KeyObject {
	if (!/^[a-f\d]{64}$/i.test(hex)) throw new Error('FORGE_DISCORD_PUBLIC_KEY must be the application’s 64-character public key');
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
	store: BoardStore;
	gate: StaffGate;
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
	const options = Object.fromEntries((interaction.data?.options ?? []).map((option) => [option.name, option]));
	const ours =
		interaction.application_id === deps.config.applicationId &&
		interaction.guild_id === deps.config.guildId &&
		interaction.data?.name === DISCORD_COMMAND.name;
	if (interaction.type === 4) {
		// Area autocomplete: the board's areas that contain what has been typed.
		const typed = ours ? String(options.area?.value ?? '').toLocaleLowerCase() : '';
		const choices = ours
			? deps.store
					.areas()
					.filter((area) => area.toLocaleLowerCase().includes(typed))
					.slice(0, 25)
					.map((area) => ({name: area, value: area}))
			: [];
		return {status: 200, body: {type: 8, data: {choices}}};
	}
	const discordId = interaction.member?.user?.id;
	if (interaction.type !== 2 || !ours || !discordId || !interaction.id) {
		return message(
			say(locale, 'This command only works on the team’s Discord server.', 'Este comando só funciona no servidor Discord da equipe.'),
		);
	}
	const earlier = deps.store.discordReply(interaction.id);
	if (earlier) return message(earlier);
	let actor: string;
	try {
		actor = (await deps.gate.require(discordId)).access.display;
	} catch (error) {
		if (error instanceof BoardError && error.code === 'no_role') {
			return message(
				say(locale, 'Only staff with a role in the panel can add cards.', 'Só a equipe com cargo no painel pode cadastrar cartões.'),
			);
		}
		return message(
			say(locale, 'The staff panel isn’t responding. Try again in a moment.', 'O painel da equipe não respondeu. Tente de novo em instantes.'),
		);
	}
	try {
		const card = deps.store.createCard(
			{
				title: options.title?.value,
				area: options.area?.value,
				stage: options.stage?.value ?? 'ideas',
				notes: options.description?.value ?? '',
			},
			actor,
		);
		const stageName = STAGE_NAMES[card.stage];
		const reply = say(
			locale,
			`Card added to ${card.area} · ${stageName.en}: ${card.title}`,
			`Cartão criado em ${card.area} · ${stageName.pt}: ${card.title}`,
		);
		deps.store.saveDiscordReply(interaction.id, reply);
		return message(reply);
	} catch (error) {
		if (!(error instanceof BoardError)) throw error;
		const areas = deps.store.areas().join(', ');
		return message(
			say(
				locale,
				`${error.message} Areas: ${areas}.`,
				`Confira o título e o nome exato da área. Áreas: ${areas}.`,
			),
		);
	}
}
