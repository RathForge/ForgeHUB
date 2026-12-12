// SPDX-License-Identifier: AGPL-3.0-or-later

import styles from '@app/features/forge/components/ForgePage.module.css';
import {msg} from '@lingui/core/macro';
import {useLingui} from '@lingui/react/macro';
import {HammerIcon} from '@phosphor-icons/react';

const EMPTY_TITLE_DESCRIPTOR = msg({
	message: 'Forge is ready',
	comment:
		'Title of the empty Forge page, shown before any Forge tools are added. Forge is a product name; keep it untranslated.',
});
const EMPTY_BODY_DESCRIPTOR = msg({
	message: 'Staff tools such as the inbox, players, servers, board and docs will appear here.',
	comment: 'Body text of the empty Forge page, listing the tools that will be added later.',
});

export function ForgePage() {
	const {i18n} = useLingui();
	return (
		<div className={styles.page} data-flx="forge.forge-page.div">
			<HammerIcon weight="duotone" className={styles.icon} data-flx="forge.forge-page.icon" />
			<h2 className={styles.title} data-flx="forge.forge-page.title">
				{i18n._(EMPTY_TITLE_DESCRIPTOR)}
			</h2>
			<p className={styles.body} data-flx="forge.forge-page.body">
				{i18n._(EMPTY_BODY_DESCRIPTOR)}
			</p>
		</div>
	);
}

export function ForgeSidebar() {
	return <div className={styles.sidebar} data-flx="forge.forge-sidebar.div" />;
}
