// SPDX-License-Identifier: AGPL-3.0-or-later

import type {UserID} from '@app/api/BrandedTypes';
import {type ConnectionProviderIndex, findAvailableConnectionProvider} from '@app/api/connection/ConnectionProviders';
import type {UserConnectionRow} from '@app/api/database/types/ConnectionTypes';
import type {Extension} from '@app/api/extension/Extensions';
import {getConnectionRepository, getInstanceConfigRepository} from '@app/api/middleware/ServiceSingletons';
import {ConnectionTypes} from '@fluxer/constants/src/ConnectionConstants';

export interface ForwardedUserConnection {
	provider: string;
	subject: string;
	name: string;
}

/**
 * Picks the user's verified OAuth connections for the providers an extension asked for. A connection only counts
 * while its provider is still enabled with the same identity (fingerprint) it was made with.
 */
export function selectExtensionUserConnections(
	rows: ReadonlyArray<UserConnectionRow>,
	providers: ConnectionProviderIndex,
	wanted: ReadonlyArray<string>,
): Array<ForwardedUserConnection> {
	const out: Array<ForwardedUserConnection> = [];
	for (const row of rows) {
		if (row.connection_type !== ConnectionTypes.OAUTH || !row.verified) continue;
		const available = findAvailableConnectionProvider(row.identifier, providers);
		if (!available || !wanted.includes(available.parsed.providerId)) continue;
		out.push({provider: available.parsed.providerId, subject: available.parsed.subject, name: row.name});
	}
	return out;
}

export async function loadExtensionUserConnections(
	extension: Extension,
	userId: UserID,
): Promise<Array<ForwardedUserConnection> | null> {
	if (extension.userConnections.length === 0) return null;
	const [rows, providers] = await Promise.all([
		getConnectionRepository().findByUserId(userId),
		getInstanceConfigRepository().getConnectionProviderIndex(),
	]);
	return selectExtensionUserConnections(rows, providers, extension.userConnections);
}
