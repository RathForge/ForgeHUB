// SPDX-License-Identifier: AGPL-3.0-or-later

import {BOARD_TEXT} from '@app/features/forge/board/BoardText';
import {ForgeBoard} from '@app/features/forge/board/ForgeBoard';
import {type ForgeMe, openConnectionsSettings} from '@app/features/forge/commands/ForgeCommands';
import styles from '@app/features/forge/components/ForgePage.module.css';
import {ForgeInbox} from '@app/features/forge/staff/ForgeInbox';
import {ForgePlayers} from '@app/features/forge/staff/ForgePlayers';
import {ForgeServers} from '@app/features/forge/staff/ForgeServers';
import {staffViewAvailable} from '@app/features/forge/staff/StaffAccess';
import {STAFF_TEXT} from '@app/features/forge/staff/StaffText';
import ForgeAccess from '@app/features/forge/state/ForgeAccess';
import Navigation from '@app/features/navigation/state/Navigation';
import {useParams} from '@app/features/platform/components/router/RouterReact';
import {Button} from '@app/features/ui/button/Button';
import {Spinner} from '@app/features/ui/components/Spinner';
import {SegmentedTabs} from '@app/features/ui/segmented_tabs/SegmentedTabs';
import MobileLayout from '@app/features/ui/state/MobileLayout';
import type {MessageDescriptor} from '@lingui/core';
import {msg} from '@lingui/core/macro';
import {useLingui} from '@lingui/react/macro';
import {HammerIcon, HardDrivesIcon, HouseIcon, KanbanIcon, TrayIcon, UsersThreeIcon} from '@phosphor-icons/react';
import {clsx} from 'clsx';
import {observer} from 'mobx-react-lite';
import type React from 'react';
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
			return {
				title: TEXT.readyTitle,
				body: TEXT.readyBody,
				values: {name: me.panel.access?.display ?? ''},
				action: {label: BOARD_TEXT.openBoard, onClick: () => openSection('board')},
			};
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

/** Forge's sections, by the route's optional :section (/channels/@forge/board). */
type ForgeSection = 'overview' | 'board' | 'inbox' | 'servers' | 'players';

const SECTIONS: ReadonlyArray<ForgeSection> = ['overview', 'board', 'inbox', 'servers', 'players'];

function useForgeSection(): ForgeSection {
	const {section} = useParams() as {section?: string};
	return SECTIONS.find((candidate) => candidate !== 'overview' && candidate === section) ?? 'overview';
}

function openSection(section: ForgeSection): void {
	Navigation.navigateToForge('push', section === 'overview' ? undefined : section);
}

/** The board needs a staff role in the panel. */
function boardAvailable(): boolean {
	return ForgeAccess.state === 'ready' && ForgeAccess.me?.panel.status === 'ok';
}

/** Overview always; the board with a staff role; each staff view with its panel permission. */
function sectionAvailable(section: ForgeSection): boolean {
	switch (section) {
		case 'overview':
			return true;
		case 'board':
			return boardAvailable();
		case 'inbox':
		case 'servers':
		case 'players':
			return staffViewAvailable(section);
	}
}

const SECTION_LABELS: Record<ForgeSection, MessageDescriptor> = {
	overview: BOARD_TEXT.overview,
	board: BOARD_TEXT.board,
	inbox: STAFF_TEXT.inbox,
	servers: STAFF_TEXT.servers,
	players: STAFF_TEXT.players,
};

function availableSections(): Array<ForgeSection> {
	return SECTIONS.filter(sectionAvailable);
}

const SectionSwitcher = observer(function SectionSwitcher({section}: {section: ForgeSection}) {
	const {i18n} = useLingui();
	return (
		<SegmentedTabs<ForgeSection>
			className={styles.switcher}
			ariaLabel={i18n._(BOARD_TEXT.navLabel)}
			selectedTab={section}
			onTabChange={openSection}
			tabs={availableSections().map((id) => ({id, label: i18n._(SECTION_LABELS[id])}))}
			data-flx="forge.forge-page.section-switcher.switcher"
		/>
	);
});

export const ForgePage = observer(function ForgePage() {
	const {i18n} = useLingui();
	const section = useForgeSection();
	useEffect(() => {
		void ForgeAccess.load();
	}, []);
	const switcher =
		MobileLayout.enabled && availableSections().length > 1 ? (
			<SectionSwitcher
				section={sectionAvailable(section) ? section : 'overview'}
				data-flx="forge.forge-page.section-switcher"
			/>
		) : null;
	if (section !== 'overview' && sectionAvailable(section)) {
		return (
			<div className={styles.column} data-flx="forge.forge-page.column">
				{switcher}
				{section === 'board' && <ForgeBoard data-flx="forge.forge-page.forge-board" />}
				{section === 'inbox' && <ForgeInbox data-flx="forge.forge-page.forge-inbox" />}
				{section === 'servers' && <ForgeServers data-flx="forge.forge-page.forge-servers" />}
				{section === 'players' && <ForgePlayers data-flx="forge.forge-page.forge-players" />}
			</div>
		);
	}
	const screen = currentScreen(ForgeAccess.load);
	return (
		<div className={styles.column} data-flx="forge.forge-page.column--2">
			{switcher}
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
		</div>
	);
});

export const ForgeSidebar = observer(function ForgeSidebar() {
	const {i18n} = useLingui();
	const section = useForgeSection();
	const icons: Record<ForgeSection, React.ReactNode> = {
		overview: <HouseIcon size={20} weight="duotone" data-flx="forge.forge-page.forge-sidebar.house-icon" />,
		board: <KanbanIcon size={20} weight="duotone" data-flx="forge.forge-page.forge-sidebar.kanban-icon" />,
		inbox: <TrayIcon size={20} weight="duotone" data-flx="forge.forge-page.forge-sidebar.tray-icon" />,
		servers: <HardDrivesIcon size={20} weight="duotone" data-flx="forge.forge-page.forge-sidebar.hard-drives-icon" />,
		players: <UsersThreeIcon size={20} weight="duotone" data-flx="forge.forge-page.forge-sidebar.users-three-icon" />,
	};
	const items = availableSections().map((id) => ({id, label: SECTION_LABELS[id], icon: icons[id]}));
	return (
		<nav className={styles.sidebar} aria-label={i18n._(BOARD_TEXT.navLabel)} data-flx="forge.forge-sidebar.div">
			{items.map((item) => {
				const selected = item.id === section;
				return (
					<button
						key={item.id}
						type="button"
						className={clsx(styles.navItem, selected && styles.navItemSelected)}
						aria-current={selected ? 'page' : undefined}
						onClick={() => openSection(item.id)}
						data-flx="forge.forge-page.forge-sidebar.nav-item.open-section.button"
					>
						{item.icon}
						<span data-flx="forge.forge-page.forge-sidebar.span">{i18n._(item.label)}</span>
					</button>
				);
			})}
		</nav>
	);
});
