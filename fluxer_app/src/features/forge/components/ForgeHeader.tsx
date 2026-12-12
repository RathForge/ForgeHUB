// SPDX-License-Identifier: AGPL-3.0-or-later

import styles from '@app/features/app/components/layout/DiscoveryGuildHeader.module.css';
import guildHeaderStyles from '@app/features/app/components/layout/GuildHeader.module.css';
import {remFromPx} from '@app/features/theme/layout/RemFromPx';
import {msg} from '@lingui/core/macro';
import {useLingui} from '@lingui/react/macro';

const FORGE_DESCRIPTOR = msg({
	message: 'Forge',
	comment: 'Title of the Forge area header. Forge is a product name; keep it untranslated.',
});

export function ForgeHeader() {
	const {i18n} = useLingui();
	return (
		<div
			className={guildHeaderStyles.headerContainer}
			style={{height: remFromPx(56)}}
			data-flx="forge.forge-header.div"
		>
			<div
				className={guildHeaderStyles.headerContent}
				style={{cursor: 'default'}}
				data-flx="forge.forge-header.content"
			>
				<h1 className={styles.headerTitle} data-flx="forge.forge-header.title">
					{i18n._(FORGE_DESCRIPTOR)}
				</h1>
			</div>
		</div>
	);
}
