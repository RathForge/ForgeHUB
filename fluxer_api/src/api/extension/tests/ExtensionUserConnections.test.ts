// SPDX-License-Identifier: AGPL-3.0-or-later

import {
	buildConnectionProviderIndex,
	buildOAuthConnectionIdentifier,
	type StoredConnectionProvider,
} from '@app/api/connection/ConnectionProviders';
import type {UserConnectionRow} from '@app/api/database/types/ConnectionTypes';
import {selectExtensionUserConnections} from '@app/api/extension/ExtensionUserConnections';
import {ConnectionTypes} from '@fluxer/constants/src/ConnectionConstants';
import {describe, expect, it} from 'vitest';

function provider(id: string, overrides: Partial<StoredConnectionProvider> = {}): StoredConnectionProvider {
	return {
		id,
		name: id,
		enabled: true,
		kind: 'oauth2',
		issuer: null,
		authorization_url: `https://${id}.example/authorize`,
		token_url: `https://${id}.example/token`,
		userinfo_url: `https://${id}.example/userinfo`,
		client_id: 'client',
		client_secret: 'secret',
		scope: 'identify',
		name_claim: null,
		id_path: 'id',
		name_path: 'username',
		profile_url_template: null,
		icon_url: null,
		...overrides,
	};
}

function row(identifier: string, overrides: Partial<UserConnectionRow> = {}): UserConnectionRow {
	return {
		connection_type: ConnectionTypes.OAUTH,
		identifier,
		name: 'kali',
		verified: true,
		visibility_flags: 0,
		sort_order: 0,
		verification_token: '',
		created_at: new Date(0),
		version: 1,
		...overrides,
	} as UserConnectionRow;
}

describe('selectExtensionUserConnections', () => {
	const providers = buildConnectionProviderIndex([provider('discord'), provider('github')]);
	const discordId = (subject: string) => buildOAuthConnectionIdentifier(providers.get('discord')!, subject);
	const githubId = (subject: string) => buildOAuthConnectionIdentifier(providers.get('github')!, subject);

	it('forwards verified links for the providers the extension asked for', () => {
		const result = selectExtensionUserConnections(
			[row(discordId('123456789012345678')), row(githubId('42'))],
			providers,
			['discord'],
		);
		expect(result).toEqual([{provider: 'discord', subject: '123456789012345678', name: 'kali'}]);
	});

	it('skips unverified links and links of other connection types', () => {
		const result = selectExtensionUserConnections(
			[row(discordId('1'), {verified: false}), row('example.com', {connection_type: ConnectionTypes.DOMAIN})],
			providers,
			['discord'],
		);
		expect(result).toEqual([]);
	});

	it('skips links made with a provider identity that has since changed or been turned off', () => {
		const stale = discordId('1');
		const moved = buildConnectionProviderIndex([provider('discord', {userinfo_url: 'https://other.example/me'})]);
		const disabled = buildConnectionProviderIndex([provider('discord', {enabled: false})]);
		expect(selectExtensionUserConnections([row(stale)], moved, ['discord'])).toEqual([]);
		expect(selectExtensionUserConnections([row(stale)], disabled, ['discord'])).toEqual([]);
	});
});
