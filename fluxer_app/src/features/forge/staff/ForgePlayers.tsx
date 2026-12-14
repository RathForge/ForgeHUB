// SPDX-License-Identifier: AGPL-3.0-or-later

import PlayersStore from '@app/features/forge/staff/PlayersStore';
import {loadServerNames, staffViewServers} from '@app/features/forge/staff/StaffAccess';
import {
	accountCount,
	banState,
	charactersView,
	PLAYER_QUERY_MAX,
	personIds,
	personKey,
	type SectionView,
	sectionView,
	serverCode,
	warningState,
} from '@app/features/forge/staff/StaffHelpers';
import {Age, formatDateTime, ServerTag, StaffError, StaffLoading} from '@app/features/forge/staff/StaffParts';
import {
	BAN_STATE_TEXT,
	PLAYER_TEXT,
	PLAYERS_TEXT,
	STAFF_TEXT,
	WARNING_STATE_TEXT,
} from '@app/features/forge/staff/StaffText';
import type {
	BanDto,
	PlayerDetailResponse,
	PlayerSearchPerson,
	PlayerSearchResponse,
	WarningDto,
} from '@app/features/forge/staff/StaffTypes';
import styles from '@app/features/forge/staff/StaffViews.module.css';
import {Button} from '@app/features/ui/button/Button';
import {Combobox} from '@app/features/ui/components/form/FormCombobox';
import {Input} from '@app/features/ui/components/form/FormInput';
import {Tooltip} from '@app/features/ui/tooltip/Tooltip';
import {formatShortRelativeTime} from '@app/features/ui/utils/ShortRelativeTimeLabels';
import {getFormattingLocale} from '@app/features/user/utils/LocaleUtils';
import type {MessageDescriptor} from '@lingui/core';
import {useLingui} from '@lingui/react/macro';
import {ArrowLeftIcon, CaretRightIcon, LinkSimpleIcon, MagnifyingGlassIcon, UsersIcon} from '@phosphor-icons/react';
import {observer} from 'mobx-react-lite';
import type React from 'react';
import {useEffect} from 'react';

const NONE = '—';

const SearchForm = observer(function SearchForm() {
	const {i18n} = useLingui();
	const servers = staffViewServers('players');
	return (
		<form
			className={styles.searchForm}
			role="search"
			onSubmit={(event) => {
				event.preventDefault();
				PlayersStore.submit();
			}}
			data-flx="forge.staff.forge-players.search-form.search-form.prevent-default"
		>
			{servers.length > 1 && (
				<div className={styles.filter} data-flx="forge.staff.forge-players.search-form.filter">
					<Combobox<string>
						value={PlayersStore.server}
						options={[
							{value: 'all', label: i18n._(STAFF_TEXT.allServers)},
							...servers.map((server) => ({value: server.id, label: server.name})),
						]}
						onChange={PlayersStore.setServer}
						isSearchable={false}
						aria-label={i18n._(PLAYERS_TEXT.serverLabel)}
						data-flx="forge.staff.forge-players.search-form.combobox.set-server"
					/>
				</div>
			)}
			<div className={styles.search} data-flx="forge.staff.forge-players.search-form.search">
				<Input
					type="search"
					value={PlayersStore.text}
					maxLength={PLAYER_QUERY_MAX}
					onChange={(event) => PlayersStore.setText(event.target.value)}
					placeholder={i18n._(PLAYERS_TEXT.searchPlaceholder)}
					aria-label={i18n._(PLAYERS_TEXT.searchLabel)}
					aria-invalid={PlayersStore.invalid || undefined}
					autoComplete="off"
					spellCheck={false}
					enterKeyHint="search"
					leftIcon={
						<MagnifyingGlassIcon size={16} data-flx="forge.staff.forge-players.search-form.magnifying-glass-icon" />
					}
					data-flx="forge.staff.forge-players.search-form.input.set-text.search"
				/>
			</div>
			<Button
				type="submit"
				variant="primary"
				submitting={PlayersStore.searching}
				data-flx="forge.staff.forge-players.search-form.button.submit"
			>
				{i18n._(PLAYERS_TEXT.search)}
			</Button>
		</form>
	);
});

function PersonGroup({person}: {person: PlayerSearchPerson}) {
	const {i18n} = useLingui();
	const lead = person.accounts[0]?.account;
	const ids = personIds(person);
	return (
		<li className={styles.person} data-flx="forge.staff.forge-players.person-group.person">
			<div className={styles.personHead} data-flx="forge.staff.forge-players.person-group.person-head">
				<h3 className={styles.personName} data-flx="forge.staff.forge-players.person-group.person-name">
					<bdi data-flx="forge.staff.forge-players.person-group.bdi">{lead?.displayName ?? NONE}</bdi>
				</h3>
				{person.match === 'asserted_id' && (
					<span className={styles.matchBadge} data-flx="forge.staff.forge-players.person-group.match-badge">
						<LinkSimpleIcon
							size={12}
							weight="bold"
							data-flx="forge.staff.forge-players.person-group.link-simple-icon"
						/>
						{i18n._(PLAYERS_TEXT.matched)}
					</span>
				)}
			</div>
			{person.match === 'asserted_id' && (
				<p className={styles.note} data-flx="forge.staff.forge-players.person-group.note">
					{i18n._(PLAYERS_TEXT.matchedHint)}
				</p>
			)}
			<div className={styles.ids} data-flx="forge.staff.forge-players.person-group.ids">
				{ids.length === 0 ? (
					<span className={styles.muted} data-flx="forge.staff.forge-players.person-group.muted">
						{i18n._(PLAYERS_TEXT.noIds)}
					</span>
				) : (
					ids.map((entry) => (
						<span
							key={`${entry.kind}:${entry.id}`}
							className={styles.idChip}
							data-flx="forge.staff.forge-players.person-group.id-chip"
						>
							<span className={styles.idKind} data-flx="forge.staff.forge-players.person-group.id-kind">
								{i18n._(entry.kind === 'discord' ? PLAYERS_TEXT.discord : PLAYERS_TEXT.steam)}
							</span>
							<span className={styles.mono} data-flx="forge.staff.forge-players.person-group.mono">
								{entry.id}
							</span>
						</span>
					))
				)}
			</div>
			<ul className={styles.accounts} data-flx="forge.staff.forge-players.person-group.accounts">
				{person.accounts.map(({server, account}) => (
					<li key={`${server}:${account.id}`} data-flx="forge.staff.forge-players.person-group.li">
						<button
							type="button"
							className={styles.accountRow}
							aria-label={i18n._(PLAYERS_TEXT.open, {name: account.displayName, server: serverCode(server)})}
							onClick={() => PlayersStore.openAccount(server, account.id)}
							data-flx="forge.staff.forge-players.person-group.account-row.open-account.button"
						>
							<ServerTag id={server} data-flx="forge.staff.forge-players.person-group.server-tag" />
							<bdi className={styles.accountName} data-flx="forge.staff.forge-players.person-group.account-name">
								{account.displayName}
							</bdi>
							<span className={styles.muted} data-flx="forge.staff.forge-players.person-group.muted--2">
								{i18n._(PLAYERS_TEXT.accountId, {id: account.id})}
							</span>
							<span className={styles.muted} data-flx="forge.staff.forge-players.person-group.muted--3">
								{i18n._(PLAYERS_TEXT.characters, {count: account.characterCount})}
							</span>
							<span className={styles.muted} data-flx="forge.staff.forge-players.person-group.muted--4">
								<LastSeen at={account.lastSeenAt} data-flx="forge.staff.forge-players.person-group.last-seen" />
							</span>
							<CaretRightIcon
								size={16}
								className={styles.accountGo}
								data-flx="forge.staff.forge-players.person-group.account-go"
							/>
						</button>
					</li>
				))}
			</ul>
		</li>
	);
}

function LastSeen({at}: {at: number}) {
	const {i18n} = useLingui();
	return (
		<Tooltip text={formatDateTime(at)} data-flx="forge.staff.forge-players.last-seen.tooltip">
			<span data-flx="forge.staff.forge-players.last-seen.span">
				{i18n._(PLAYERS_TEXT.lastSeen, {when: formatShortRelativeTime(i18n, at)})}
			</span>
		</Tooltip>
	);
}

function Results({results, q}: {results: PlayerSearchResponse; q: string}) {
	const {i18n} = useLingui();
	const list = new Intl.ListFormat(getFormattingLocale(), {type: 'conjunction'});
	return (
		<div className={styles.results} data-flx="forge.staff.forge-players.results.results">
			<p className={styles.resultCount} role="status" data-flx="forge.staff.forge-players.results.result-count">
				{results.results.length === 0
					? i18n._(PLAYERS_TEXT.none, {q})
					: i18n._(PLAYERS_TEXT.count, {people: results.results.length, accounts: accountCount(results.results)})}
			</p>
			{results.failures.map((failure) => (
				<p key={failure.server} className={styles.alert} data-flx="forge.staff.forge-players.results.alert">
					{i18n._(PLAYERS_TEXT.serverFailed, {server: serverCode(failure.server), error: failure.error})}
				</p>
			))}
			{results.truncated.length > 0 && (
				<p className={styles.noteBox} data-flx="forge.staff.forge-players.results.note-box">
					{i18n._(PLAYERS_TEXT.truncated, {servers: list.format(results.truncated.map(serverCode))})}
				</p>
			)}
			{results.results.length > 0 ? (
				<ul
					className={styles.people}
					aria-label={i18n._(PLAYERS_TEXT.resultsLabel)}
					data-flx="forge.staff.forge-players.results.people"
				>
					{results.results.map((person) => (
						<PersonGroup
							key={personKey(person)}
							person={person}
							data-flx="forge.staff.forge-players.results.person-group"
						/>
					))}
				</ul>
			) : (
				results.failures.length === 0 && (
					<p className={styles.empty} data-flx="forge.staff.forge-players.results.empty">
						{i18n._(PLAYERS_TEXT.noneHint)}
					</p>
				)
			)}
		</div>
	);
}

const SearchView = observer(function SearchView() {
	const {i18n} = useLingui();
	const asked = PlayersStore.asked;
	let body: React.ReactNode;
	if (!asked) {
		body = (
			<div className={styles.status} data-flx="forge.staff.forge-players.search-view.status">
				<UsersIcon size={32} weight="duotone" data-flx="forge.staff.forge-players.search-view.users-icon" />
				<p className={styles.statusBody} data-flx="forge.staff.forge-players.search-view.status-body">
					{i18n._(PLAYERS_TEXT.start)}
				</p>
			</div>
		);
	} else if (PlayersStore.searching) {
		body = (
			<StaffLoading
				label={PLAYERS_TEXT.searching}
				values={{q: asked.q}}
				data-flx="forge.staff.forge-players.search-view.staff-loading"
			/>
		);
	} else if (PlayersStore.failure) {
		body = (
			<StaffError
				title={PLAYERS_TEXT.failed}
				failure={PlayersStore.failure}
				onRetry={PlayersStore.retry}
				data-flx="forge.staff.forge-players.search-view.staff-error"
			/>
		);
	} else if (PlayersStore.results) {
		body = (
			<Results results={PlayersStore.results} q={asked.q} data-flx="forge.staff.forge-players.search-view.results" />
		);
	}
	return (
		<>
			<SearchForm data-flx="forge.staff.forge-players.search-view.search-form" />
			<p
				className={PlayersStore.invalid ? styles.fieldError : styles.note}
				data-flx="forge.staff.forge-players.search-view.field-error"
			>
				{i18n._(PlayersStore.invalid ? PLAYERS_TEXT.invalid : PLAYERS_TEXT.hint)}
			</p>
			{body}
		</>
	);
});

function DetailFact({label, children}: {label: string; children: React.ReactNode}) {
	return (
		<div className={styles.fact} data-flx="forge.staff.forge-players.detail-fact.fact">
			<dt className={styles.factLabel} data-flx="forge.staff.forge-players.detail-fact.fact-label">
				{label}
			</dt>
			<dd className={styles.factValue} data-flx="forge.staff.forge-players.detail-fact.fact-value">
				{children ?? (
					<span className={styles.muted} data-flx="forge.staff.forge-players.detail-fact.muted">
						{NONE}
					</span>
				)}
			</dd>
		</div>
	);
}

function AccountPanel({detail}: {detail: PlayerDetailResponse}) {
	const {i18n} = useLingui();
	const account = detail.account;
	const mono = (value: string | null) =>
		value ? (
			<span className={styles.mono} data-flx="forge.staff.forge-players.mono.mono">
				{value}
			</span>
		) : null;
	return (
		<section className={styles.panel} data-flx="forge.staff.forge-players.account-panel.panel">
			<h3 className={styles.panelTitle} data-flx="forge.staff.forge-players.account-panel.panel-title">
				{i18n._(PLAYER_TEXT.account)}
			</h3>
			<dl className={styles.facts} data-flx="forge.staff.forge-players.account-panel.facts">
				<DetailFact
					label={i18n._(PLAYER_TEXT.accountIdLabel)}
					data-flx="forge.staff.forge-players.account-panel.detail-fact"
				>
					{mono(account.id)}
				</DetailFact>
				<DetailFact
					label={i18n._(PLAYER_TEXT.discordId)}
					data-flx="forge.staff.forge-players.account-panel.detail-fact--2"
				>
					{mono(account.discordId)}
				</DetailFact>
				<DetailFact
					label={i18n._(PLAYER_TEXT.steamId)}
					data-flx="forge.staff.forge-players.account-panel.detail-fact--3"
				>
					{mono(account.steamId)}
				</DetailFact>
				<DetailFact
					label={i18n._(PLAYER_TEXT.epicId)}
					data-flx="forge.staff.forge-players.account-panel.detail-fact--4"
				>
					{mono(account.epicId)}
				</DetailFact>
				<DetailFact
					label={i18n._(PLAYER_TEXT.locale)}
					data-flx="forge.staff.forge-players.account-panel.detail-fact--5"
				>
					{account.preferredLocale || null}
				</DetailFact>
				<DetailFact
					label={i18n._(PLAYER_TEXT.created)}
					data-flx="forge.staff.forge-players.account-panel.detail-fact--6"
				>
					{formatDateTime(account.createdAt)}
				</DetailFact>
				<DetailFact
					label={i18n._(PLAYER_TEXT.lastSeen)}
					data-flx="forge.staff.forge-players.account-panel.detail-fact--7"
				>
					{formatDateTime(account.lastSeenAt)}
				</DetailFact>
			</dl>
			{!detail.pii && (
				<p className={styles.note} data-flx="forge.staff.forge-players.account-panel.note">
					{i18n._(PLAYER_TEXT.piiNote)}
				</p>
			)}
		</section>
	);
}

function CharactersPanel({detail}: {detail: PlayerDetailResponse}) {
	const {i18n} = useLingui();
	const view = charactersView(detail.characters);
	return (
		<section className={styles.panel} data-flx="forge.staff.forge-players.characters-panel.panel">
			<h3 className={styles.panelTitle} data-flx="forge.staff.forge-players.characters-panel.panel-title">
				<span data-flx="forge.staff.forge-players.characters-panel.span">{i18n._(PLAYER_TEXT.characters)}</span>
				<span className={styles.panelCount} data-flx="forge.staff.forge-players.characters-panel.panel-count">
					{view.rows.length}
				</span>
			</h3>
			{view.state === 'error' && (
				<>
					<p className={styles.alert} data-flx="forge.staff.forge-players.characters-panel.alert">
						{i18n._(PLAYER_TEXT.charactersFailed, {error: view.error})}
					</p>
					{view.rows.length > 0 && (
						<p className={styles.note} data-flx="forge.staff.forge-players.characters-panel.note">
							{i18n._(PLAYER_TEXT.charactersBrief)}
						</p>
					)}
				</>
			)}
			{view.rows.length === 0 ? (
				view.state === 'ok' && (
					<p className={styles.empty} data-flx="forge.staff.forge-players.characters-panel.empty">
						{i18n._(PLAYER_TEXT.noCharacters)}
					</p>
				)
			) : (
				<ul className={styles.entries} data-flx="forge.staff.forge-players.characters-panel.entries">
					{view.rows.map((character) => (
						<li key={character.id} className={styles.entry} data-flx="forge.staff.forge-players.characters-panel.entry">
							<div className={styles.entryHead} data-flx="forge.staff.forge-players.characters-panel.entry-head">
								<bdi className={styles.entryTitle} data-flx="forge.staff.forge-players.characters-panel.entry-title">
									{character.name}
								</bdi>
								<span className={styles.badge} data-flx="forge.staff.forge-players.characters-panel.badge">
									{character.status}
								</span>
								<span className={styles.muted} data-flx="forge.staff.forge-players.characters-panel.muted">
									{i18n._(PLAYER_TEXT.slot, {slot: character.slot})}
								</span>
								{character.createdAt !== undefined && (
									<span className={styles.muted} data-flx="forge.staff.forge-players.characters-panel.muted--2">
										{formatDateTime(character.createdAt)}
									</span>
								)}
							</div>
							<p className={styles.entryMeta} data-flx="forge.staff.forge-players.characters-panel.entry-meta">
								<span className={styles.mono} data-flx="forge.staff.forge-players.characters-panel.mono">
									{i18n._(PLAYER_TEXT.characterIds, {id: character.id, uuid: character.uuid})}
								</span>
							</p>
							<div className={styles.chips} data-flx="forge.staff.forge-players.characters-panel.chips">
								{character.groups.length === 0 ? (
									<span className={styles.muted} data-flx="forge.staff.forge-players.characters-panel.muted--3">
										{i18n._(PLAYER_TEXT.noGroups)}
									</span>
								) : (
									character.groups.map((group) => (
										<span
											key={group.groupKey}
											className={styles.badge}
											data-flx="forge.staff.forge-players.characters-panel.badge--2"
										>
											{i18n._(PLAYER_TEXT.group, {group: group.groupKey, grade: group.grade})}
										</span>
									))
								)}
							</div>
						</li>
					))}
				</ul>
			)}
			{view.state === 'ok' && view.truncated && (
				<p className={styles.note} data-flx="forge.staff.forge-players.characters-panel.note--2">
					{i18n._(PLAYER_TEXT.more)}
				</p>
			)}
		</section>
	);
}

function BanEntry({ban, now}: {ban: BanDto; now: number}) {
	const {i18n} = useLingui();
	const state = banState(ban, now);
	let end: string;
	if (ban.revokedAt !== null) end = i18n._(PLAYER_TEXT.banLifted, {time: formatDateTime(ban.revokedAt)});
	else if (ban.expiresAt !== null) end = i18n._(PLAYER_TEXT.banEnds, {time: formatDateTime(ban.expiresAt)});
	else end = i18n._(PLAYER_TEXT.banNever);
	return (
		<li className={styles.entry} data-state={state} data-flx="forge.staff.forge-players.ban-entry.entry">
			<div className={styles.entryHead} data-flx="forge.staff.forge-players.ban-entry.entry-head">
				<span
					className={styles.stateBadge}
					data-state={state === 'active' ? 'down' : 'muted'}
					data-flx="forge.staff.forge-players.ban-entry.state-badge"
				>
					{i18n._(BAN_STATE_TEXT[state])}
				</span>
				<bdi className={styles.entryTitle} dir="auto" data-flx="forge.staff.forge-players.ban-entry.entry-title">
					{ban.reason}
				</bdi>
			</div>
			<p className={styles.entryMeta} data-flx="forge.staff.forge-players.ban-entry.entry-meta">
				<span data-flx="forge.staff.forge-players.ban-entry.span">
					{i18n._(PLAYER_TEXT.banPlaced, {time: formatDateTime(ban.createdAt)})}
				</span>
				<span data-flx="forge.staff.forge-players.ban-entry.span--2">{end}</span>
				{ban.subject && (
					<span className={styles.mono} data-flx="forge.staff.forge-players.ban-entry.mono">
						{i18n._(PLAYER_TEXT.banSubject, {provider: ban.provider, subject: ban.subject})}
					</span>
				)}
			</p>
		</li>
	);
}

function WarningEntry({warning, now}: {warning: WarningDto; now: number}) {
	const {i18n} = useLingui();
	const state = warningState(warning, now);
	let end: string | null = null;
	if (warning.revokedAt != null) {
		end = warning.revokedBy
			? i18n._(PLAYER_TEXT.warningRevokedBy, {by: warning.revokedBy, time: formatDateTime(warning.revokedAt)})
			: i18n._(PLAYER_TEXT.warningRevoked, {time: formatDateTime(warning.revokedAt)});
	} else if (warning.expiresAt != null) {
		end = i18n._(PLAYER_TEXT.warningExpires, {time: formatDateTime(warning.expiresAt)});
	}
	return (
		<li className={styles.entry} data-state={state} data-flx="forge.staff.forge-players.warning-entry.entry">
			<div className={styles.entryHead} data-flx="forge.staff.forge-players.warning-entry.entry-head">
				<span
					className={styles.stateBadge}
					data-state={state === 'active' ? 'starting' : 'muted'}
					data-flx="forge.staff.forge-players.warning-entry.state-badge"
				>
					{i18n._(WARNING_STATE_TEXT[state])}
				</span>
				<bdi className={styles.entryTitle} dir="auto" data-flx="forge.staff.forge-players.warning-entry.entry-title">
					{warning.reason}
				</bdi>
			</div>
			<p className={styles.entryMeta} data-flx="forge.staff.forge-players.warning-entry.entry-meta">
				<span data-flx="forge.staff.forge-players.warning-entry.span">
					{i18n._(PLAYER_TEXT.warningGiven, {time: formatDateTime(warning.createdAt)})}
				</span>
				{end && <span data-flx="forge.staff.forge-players.warning-entry.span--2">{end}</span>}
				{warning.characterId && (
					<span data-flx="forge.staff.forge-players.warning-entry.span--3">
						{i18n._(PLAYER_TEXT.warningCharacter, {id: warning.characterId})}
					</span>
				)}
			</p>
		</li>
	);
}

function ListPanel<T extends {id: string}>({
	title,
	view,
	failed,
	empty,
	renderRow,
}: {
	title: MessageDescriptor;
	view: SectionView<T>;
	failed: MessageDescriptor;
	empty: MessageDescriptor;
	renderRow: (row: T) => React.ReactNode;
}) {
	const {i18n} = useLingui();
	let content: React.ReactNode;
	if (view.state === 'error') {
		content = (
			<p className={styles.alert} data-flx="forge.staff.forge-players.list-panel.alert">
				{i18n._(failed, {error: view.error})}
			</p>
		);
	} else if (view.rows.length === 0) {
		content = (
			<p className={styles.empty} data-flx="forge.staff.forge-players.list-panel.empty">
				{i18n._(empty)}
			</p>
		);
	} else {
		content = (
			<ul className={styles.entries} data-flx="forge.staff.forge-players.list-panel.entries">
				{view.rows.map(renderRow)}
			</ul>
		);
	}
	return (
		<section className={styles.panel} data-flx="forge.staff.forge-players.list-panel.panel">
			<h3 className={styles.panelTitle} data-flx="forge.staff.forge-players.list-panel.panel-title">
				<span data-flx="forge.staff.forge-players.list-panel.span">{i18n._(title)}</span>
				{view.state === 'ok' && (
					<span className={styles.panelCount} data-flx="forge.staff.forge-players.list-panel.panel-count">
						{view.rows.length}
					</span>
				)}
			</h3>
			{content}
			{view.state === 'ok' && view.truncated && (
				<p className={styles.note} data-flx="forge.staff.forge-players.list-panel.note">
					{i18n._(PLAYER_TEXT.more)}
				</p>
			)}
		</section>
	);
}

function BansPanel({detail}: {detail: PlayerDetailResponse}) {
	const now = Date.now();
	return (
		<ListPanel<BanDto>
			title={PLAYER_TEXT.bans}
			view={sectionView(detail.bans)}
			failed={PLAYER_TEXT.bansFailed}
			empty={PLAYER_TEXT.noBans}
			renderRow={(ban) => (
				<BanEntry key={ban.id} ban={ban} now={now} data-flx="forge.staff.forge-players.bans-panel.ban-entry" />
			)}
			data-flx="forge.staff.forge-players.bans-panel.list-panel"
		/>
	);
}

function WarningsPanel({detail}: {detail: PlayerDetailResponse}) {
	const now = Date.now();
	return (
		<ListPanel<WarningDto>
			title={PLAYER_TEXT.warnings}
			view={sectionView(detail.warnings)}
			failed={PLAYER_TEXT.warningsFailed}
			empty={PLAYER_TEXT.noWarnings}
			renderRow={(warning) => (
				<WarningEntry
					key={warning.id}
					warning={warning}
					now={now}
					data-flx="forge.staff.forge-players.warnings-panel.warning-entry"
				/>
			)}
			data-flx="forge.staff.forge-players.warnings-panel.list-panel"
		/>
	);
}

const AccountView = observer(function AccountView() {
	const {i18n} = useLingui();
	const open = PlayersStore.open;
	const detail = PlayersStore.detail;
	let body: React.ReactNode;
	if (detail) {
		body = (
			<>
				<div className={styles.playerHead} data-flx="forge.staff.forge-players.account-view.player-head">
					<h3 className={styles.personName} data-flx="forge.staff.forge-players.account-view.person-name">
						<bdi data-flx="forge.staff.forge-players.account-view.bdi">{detail.account.displayName}</bdi>
					</h3>
					<span className={styles.playerSub} data-flx="forge.staff.forge-players.account-view.player-sub">
						<ServerTag id={detail.server} data-flx="forge.staff.forge-players.account-view.server-tag" />
						<span data-flx="forge.staff.forge-players.account-view.span">
							{i18n._(PLAYER_TEXT.accountOn, {id: detail.account.id, server: serverCode(detail.server)})}
						</span>
						<span aria-hidden="true" data-flx="forge.staff.forge-players.account-view.span--2">
							·
						</span>
						<Age at={detail.account.lastSeenAt} data-flx="forge.staff.forge-players.account-view.age" />
					</span>
				</div>
				<div className={styles.playerGrid} data-flx="forge.staff.forge-players.account-view.player-grid">
					<div className={styles.playerSide} data-flx="forge.staff.forge-players.account-view.player-side">
						<AccountPanel detail={detail} data-flx="forge.staff.forge-players.account-view.account-panel" />
					</div>
					<div className={styles.playerMain} data-flx="forge.staff.forge-players.account-view.player-main">
						<CharactersPanel detail={detail} data-flx="forge.staff.forge-players.account-view.characters-panel" />
						<BansPanel detail={detail} data-flx="forge.staff.forge-players.account-view.bans-panel" />
						<WarningsPanel detail={detail} data-flx="forge.staff.forge-players.account-view.warnings-panel" />
					</div>
				</div>
			</>
		);
	} else if (PlayersStore.detailState === 'error') {
		body = (
			<StaffError
				title={PLAYER_TEXT.loadFailed}
				failure={PlayersStore.detailFailure}
				onRetry={() => void PlayersStore.refreshDetail()}
				data-flx="forge.staff.forge-players.account-view.staff-error"
			/>
		);
	} else {
		body = <StaffLoading label={PLAYER_TEXT.loading} data-flx="forge.staff.forge-players.account-view.staff-loading" />;
	}
	return (
		<>
			<div className={styles.paneTop} data-flx="forge.staff.forge-players.account-view.pane-top">
				<Button
					variant="ghost"
					small
					leftIcon={<ArrowLeftIcon size={16} data-flx="forge.staff.forge-players.account-view.arrow-left-icon" />}
					onClick={PlayersStore.closeAccount}
					data-flx="forge.staff.forge-players.account-view.button.close-account"
				>
					{i18n._(PLAYER_TEXT.back)}
				</Button>
				{open && <ServerTag id={open.server} data-flx="forge.staff.forge-players.account-view.server-tag--2" />}
			</div>
			{body}
		</>
	);
});

export const ForgePlayers = observer(function ForgePlayers() {
	const {i18n} = useLingui();
	useEffect(() => loadServerNames(), []);
	return (
		<div className={styles.view} data-flx="forge.staff.forge-players.view">
			<div className={styles.bar} data-flx="forge.staff.forge-players.bar">
				<h2 className={styles.barTitle} data-flx="forge.staff.forge-players.bar-title">
					{i18n._(STAFF_TEXT.players)}
				</h2>
			</div>
			{PlayersStore.open ? (
				<AccountView data-flx="forge.staff.forge-players.account-view" />
			) : (
				<SearchView data-flx="forge.staff.forge-players.search-view" />
			)}
		</div>
	);
});
