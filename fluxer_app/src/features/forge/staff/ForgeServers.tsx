// SPDX-License-Identifier: AGPL-3.0-or-later

import ServersStore from '@app/features/forge/staff/ServersStore';
import {serverState, shortCommit, uptimeParts} from '@app/features/forge/staff/StaffHelpers';
import {
	formatDateTime,
	PanelButton,
	ServerTag,
	StaffError,
	StaffLoading,
	StaleNote,
} from '@app/features/forge/staff/StaffParts';
import {
	SERVER_CHANNEL_TEXT,
	SERVER_SENTENCE_TEXT,
	SERVER_STATE_TEXT,
	SERVER_STOP_TEXT,
	SERVERS_TEXT,
	STAFF_TEXT,
} from '@app/features/forge/staff/StaffText';
import type {ServerDto} from '@app/features/forge/staff/StaffTypes';
import styles from '@app/features/forge/staff/StaffViews.module.css';
import {useLingui} from '@lingui/react/macro';
import {clsx} from 'clsx';
import {observer} from 'mobx-react-lite';
import type React from 'react';
import {useEffect} from 'react';

const NONE = '—';

function Fact({label, children}: {label: string; children: React.ReactNode}) {
	return (
		<div className={styles.fact} data-flx="forge.staff.forge-servers.fact.fact">
			<dt className={styles.factLabel} data-flx="forge.staff.forge-servers.fact.fact-label">
				{label}
			</dt>
			<dd className={styles.factValue} data-flx="forge.staff.forge-servers.fact.fact-value">
				{children}
			</dd>
		</div>
	);
}

function ServerCard({server}: {server: ServerDto}) {
	const {i18n} = useLingui();
	const state = serverState(server);
	const status = server.status;
	const lastStop = status?.details?.lastStop ?? null;
	const lastStart = status?.details?.lastStart ?? null;
	let sentence: string | null = null;
	if (state === 'down' && lastStop?.at != null) {
		sentence = i18n._(SERVERS_TEXT.stoppedAt, {
			time: formatDateTime(lastStop.at),
			how: i18n._(SERVER_STOP_TEXT[lastStop.stop]),
		});
	} else {
		const text = SERVER_SENTENCE_TEXT[state];
		if (text) sentence = i18n._(text);
	}
	let uptime = NONE;
	if (state === 'up' && status?.uptimeS != null) {
		const parts = uptimeParts(status.uptimeS);
		uptime = i18n._(parts.days > 0 ? SERVERS_TEXT.uptimeDays : SERVERS_TEXT.uptimeHours, {...parts});
	}
	const skewSeconds = status?.clockSkewMs != null ? Math.round(Math.abs(status.clockSkewMs) / 1000) : 0;
	return (
		<li
			className={clsx(styles.card, state === 'offline' && styles.cardOffline)}
			data-state={state}
			data-flx="forge.staff.forge-servers.server-card.card"
		>
			<div className={styles.cardTop} data-flx="forge.staff.forge-servers.server-card.card-top">
				<span
					className={styles.stateBadge}
					data-state={state}
					data-flx="forge.staff.forge-servers.server-card.state-badge"
				>
					{i18n._(SERVER_STATE_TEXT[state])}
				</span>
				<span className={styles.badge} data-flx="forge.staff.forge-servers.server-card.badge">
					{i18n._(SERVER_CHANNEL_TEXT[server.channel])}
				</span>
				{!server.enabled && (
					<span className={styles.badge} data-flx="forge.staff.forge-servers.server-card.badge--2">
						{i18n._(SERVERS_TEXT.disabled)}
					</span>
				)}
				{status?.hardStop && (
					<span className={styles.badge} data-flx="forge.staff.forge-servers.server-card.badge--3">
						{i18n._(SERVERS_TEXT.hardStop)}
					</span>
				)}
				{skewSeconds > 0 && (
					<span
						className={clsx(styles.badge, styles.badgeWarn)}
						data-flx="forge.staff.forge-servers.server-card.badge--4"
					>
						{i18n._(SERVERS_TEXT.clockSkew, {seconds: skewSeconds})}
					</span>
				)}
			</div>
			<h3 className={styles.cardName} data-flx="forge.staff.forge-servers.server-card.card-name">
				<bdi data-flx="forge.staff.forge-servers.server-card.bdi">{server.name}</bdi>
				<ServerTag id={server.id} data-flx="forge.staff.forge-servers.server-card.server-tag" />
			</h3>
			{sentence && (
				<p
					className={clsx(styles.cardSentence, state === 'down' && styles.cardSentenceAlert)}
					data-flx="forge.staff.forge-servers.server-card.card-sentence"
				>
					{sentence}
				</p>
			)}
			<dl className={styles.cardFacts} data-flx="forge.staff.forge-servers.server-card.card-facts">
				<Fact label={i18n._(SERVERS_TEXT.uptime)} data-flx="forge.staff.forge-servers.server-card.fact">
					{uptime}
				</Fact>
				<Fact label={i18n._(SERVERS_TEXT.players)} data-flx="forge.staff.forge-servers.server-card.fact--2">
					{server.online && status?.players != null ? status.players : NONE}
				</Fact>
				<Fact label={i18n._(SERVERS_TEXT.gameDb)} data-flx="forge.staff.forge-servers.server-card.fact--3">
					{status ? i18n._(status.gameDb === 'up' ? SERVERS_TEXT.gameDbUp : SERVERS_TEXT.gameDbDown) : NONE}
				</Fact>
				<Fact label={i18n._(SERVERS_TEXT.commit)} data-flx="forge.staff.forge-servers.server-card.fact--4">
					<span className={styles.mono} data-flx="forge.staff.forge-servers.server-card.mono">
						{shortCommit(status?.deployedCommit ?? null) || NONE}
					</span>
				</Fact>
				<Fact label={i18n._(SERVERS_TEXT.agent)} data-flx="forge.staff.forge-servers.server-card.fact--5">
					<span className={styles.mono} data-flx="forge.staff.forge-servers.server-card.mono--2">
						{server.version ?? NONE}
					</span>
				</Fact>
				<Fact label={i18n._(SERVERS_TEXT.processId)} data-flx="forge.staff.forge-servers.server-card.fact--6">
					<span className={styles.mono} data-flx="forge.staff.forge-servers.server-card.mono--3">
						{status?.pid ?? NONE}
					</span>
				</Fact>
				{lastStart?.at != null && (
					<Fact label={i18n._(SERVERS_TEXT.lastStart)} data-flx="forge.staff.forge-servers.server-card.fact--7">
						<span data-flx="forge.staff.forge-servers.server-card.span">
							{i18n._(lastStart.ok ? SERVERS_TEXT.lastStartOk : SERVERS_TEXT.lastStartFailed, {
								time: formatDateTime(lastStart.at),
							})}
						</span>
						{lastStart.judgement?.why ? (
							<span className={styles.muted} data-flx="forge.staff.forge-servers.server-card.muted">
								{lastStart.judgement.why}
							</span>
						) : null}
					</Fact>
				)}
			</dl>
		</li>
	);
}

export const ForgeServers = observer(function ForgeServers() {
	const {i18n} = useLingui();
	useEffect(() => ServersStore.watch(), []);
	let body: React.ReactNode;
	if (ServersStore.state === 'idle' || ServersStore.state === 'loading') {
		body = <StaffLoading label={SERVERS_TEXT.loading} data-flx="forge.staff.forge-servers.staff-loading" />;
	} else if (ServersStore.state === 'error' || !ServersStore.servers) {
		body = (
			<StaffError
				title={SERVERS_TEXT.loadFailed}
				failure={ServersStore.failure}
				onRetry={() => void ServersStore.refresh()}
				data-flx="forge.staff.forge-servers.staff-error"
			/>
		);
	} else if (ServersStore.sorted.length === 0) {
		body = (
			<p className={styles.empty} data-flx="forge.staff.forge-servers.empty">
				{i18n._(SERVERS_TEXT.empty)}
			</p>
		);
	} else {
		body = (
			<>
				{ServersStore.failure && (
					<StaleNote failure={ServersStore.failure} data-flx="forge.staff.forge-servers.stale-note" />
				)}
				<ul className={styles.cards} aria-label={i18n._(STAFF_TEXT.servers)} data-flx="forge.staff.forge-servers.cards">
					{ServersStore.sorted.map((server) => (
						<ServerCard key={server.id} server={server} data-flx="forge.staff.forge-servers.server-card" />
					))}
				</ul>
			</>
		);
	}
	return (
		<div className={styles.view} data-flx="forge.staff.forge-servers.view">
			<div className={styles.bar} data-flx="forge.staff.forge-servers.bar">
				<h2 className={styles.barTitle} data-flx="forge.staff.forge-servers.bar-title">
					{i18n._(STAFF_TEXT.servers)}
				</h2>
				<div className={styles.barActions} data-flx="forge.staff.forge-servers.bar-actions">
					{ServersStore.fetching && ServersStore.servers && (
						<span className={styles.muted} data-flx="forge.staff.forge-servers.muted">
							{i18n._(STAFF_TEXT.refreshing)}
						</span>
					)}
					<PanelButton label={STAFF_TEXT.openPanel} small data-flx="forge.staff.forge-servers.panel-button" />
				</div>
			</div>
			<p className={styles.note} data-flx="forge.staff.forge-servers.note">
				{i18n._(SERVERS_TEXT.refreshNote)}
			</p>
			{body}
		</div>
	);
});
