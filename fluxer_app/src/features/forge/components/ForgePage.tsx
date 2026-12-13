// SPDX-License-Identifier: AGPL-3.0-or-later

import {type ForgeMe, openConnectionsSettings} from '@app/features/forge/commands/ForgeCommands';
import styles from '@app/features/forge/components/ForgePage.module.css';
import ForgeAccess from '@app/features/forge/state/ForgeAccess';
import {Button} from '@app/features/ui/button/Button';
import {Spinner} from '@app/features/ui/components/Spinner';
import type {MessageDescriptor} from '@lingui/core';
import {msg} from '@lingui/core/macro';
import {useLingui} from '@lingui/react/macro';
import {HammerIcon} from '@phosphor-icons/react';
import {observer} from 'mobx-react-lite';
import {useEffect} from 'react';

const NOTE =
	'Forge is a product name; keep it untranslated. Forge is the Rath Forge staff area, reached from a button in the server list.';

const TEXT = {
	loadingTitle: msg({
		message: 'Loading Forge…',
		comment: `Shown while the Forge page checks the user's access. ${NOTE}`,
	}),
	notSetUpTitle: msg({
		message: 'Forge isn’t set up here',
		comment: `Title when this server has no Forge service. ${NOTE}`,
	}),
	notSetUpBody: msg({
		message: 'This server isn’t running the Forge service yet. Ask an admin to set it up.',
		comment: `Body when this server has no Forge service. ${NOTE}`,
	}),
	errorTitle: msg({message: 'Forge couldn’t load', comment: `Title when the Forge service didn't answer. ${NOTE}`}),
	errorBody: msg({
		message: 'The Forge service didn’t answer. Try again in a moment.',
		comment: `Body when the Forge service didn't answer. ${NOTE}`,
	}),
	retry: msg({message: 'Try again', comment: 'Button that retries loading the Forge page.'}),
	linkTitle: msg({message: 'Link Discord to use Forge', comment: `Title asking the user to link Discord. ${NOTE}`}),
	linkBody: msg({
		message: 'Forge uses your Discord account to find your staff role. Link it in Settings under Connections.',
		comment: `Body asking the user to link their Discord account. Discord is a brand name; keep it untranslated. ${NOTE}`,
	}),
	linkButton: msg({message: 'Open Connections', comment: 'Button that opens Settings at Connections.'}),
	notConfiguredTitle: msg({
		message: 'Forge isn’t connected to the staff panel yet',
		comment: `Title when the Forge service has no staff panel connection. ${NOTE}`,
	}),
	notConfiguredBody: msg({
		message: 'Your Discord account is linked. Staff tools will appear once the panel is connected.',
		comment: `Body when the Forge service has no staff panel connection. Discord is a brand name. ${NOTE}`,
	}),
	noRoleTitle: msg({
		message: 'No staff role found',
		comment: `Title when the user's Discord account has no staff role. ${NOTE}`,
	}),
	noRoleBody: msg({
		message: 'The staff panel has no role for your linked Discord account. Ask an admin if this is wrong.',
		comment: `Body when the user's Discord account has no staff role. Discord is a brand name. ${NOTE}`,
	}),
	panelDownTitle: msg({
		message: 'The staff panel isn’t responding',
		comment: `Title when the staff panel is down. ${NOTE}`,
	}),
	panelDownBody: msg({
		message: 'Forge couldn’t reach the staff panel. Try again in a moment.',
		comment: `Body when the staff panel is down. ${NOTE}`,
	}),
	readyTitle: msg({message: 'Forge is ready', comment: `Title of the Forge page for staff with a role. ${NOTE}`}),
	readyBody: msg({
		message:
			'Signed in to the staff panel as {name}. Staff tools such as the inbox, players, servers, board and docs will appear here.',
		comment: `Body of the Forge page for staff. {name} is the person's display name in the staff panel. ${NOTE}`,
	}),
};

interface Screen {
	title: MessageDescriptor;
	body?: MessageDescriptor;
	values?: Record<string, string>;
	action?: {label: MessageDescriptor; onClick: () => void};
	busy?: boolean;
}

function screenForMe(me: ForgeMe, retry: () => void): Screen {
	switch (me.panel.status) {
		case 'needs_discord':
			return {
				title: TEXT.linkTitle,
				body: TEXT.linkBody,
				action: {label: TEXT.linkButton, onClick: openConnectionsSettings},
			};
		case 'not_configured':
			return {title: TEXT.notConfiguredTitle, body: TEXT.notConfiguredBody};
		case 'no_role':
			return {title: TEXT.noRoleTitle, body: TEXT.noRoleBody};
		case 'unavailable':
			return {title: TEXT.panelDownTitle, body: TEXT.panelDownBody, action: {label: TEXT.retry, onClick: retry}};
		case 'ok':
			return {title: TEXT.readyTitle, body: TEXT.readyBody, values: {name: me.panel.access?.display ?? ''}};
	}
}

function currentScreen(retry: () => void): Screen {
	switch (ForgeAccess.state) {
		case 'idle':
		case 'loading':
			return {title: TEXT.loadingTitle, busy: true};
		case 'not_set_up':
			return {title: TEXT.notSetUpTitle, body: TEXT.notSetUpBody};
		case 'error':
			return {title: TEXT.errorTitle, body: TEXT.errorBody, action: {label: TEXT.retry, onClick: retry}};
		case 'ready':
			return ForgeAccess.me ? screenForMe(ForgeAccess.me, retry) : {title: TEXT.errorTitle, body: TEXT.errorBody};
	}
}

export const ForgePage = observer(function ForgePage() {
	const {i18n} = useLingui();
	useEffect(() => {
		void ForgeAccess.load();
	}, []);
	const screen = currentScreen(ForgeAccess.load);
	return (
		<div className={styles.page} aria-busy={screen.busy ? true : undefined} data-flx="forge.forge-page.div">
			{screen.busy ? (
				<Spinner data-flx="forge.forge-page.spinner" />
			) : (
				<HammerIcon weight="duotone" className={styles.icon} data-flx="forge.forge-page.icon" />
			)}
			<h2 className={styles.title} data-flx="forge.forge-page.title">
				{i18n._(screen.title)}
			</h2>
			{screen.body && (
				<p className={styles.body} data-flx="forge.forge-page.body">
					{i18n._(screen.body, screen.values)}
				</p>
			)}
			{screen.action && (
				<Button variant="primary" onClick={screen.action.onClick} data-flx="forge.forge-page.button.action">
					{i18n._(screen.action.label)}
				</Button>
			)}
		</div>
	);
});

export function ForgeSidebar() {
	return <div className={styles.sidebar} data-flx="forge.forge-sidebar.div" />;
}
