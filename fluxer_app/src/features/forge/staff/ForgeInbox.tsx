// SPDX-License-Identifier: AGPL-3.0-or-later

import InboxStore from '@app/features/forge/staff/InboxStore';
import {loadServerNames, staffViewServers} from '@app/features/forge/staff/StaffAccess';
import {
	fileKb,
	INBOX_CATEGORIES,
	INBOX_CLAIMED,
	INBOX_STATUSES,
	type InboxClaimed,
	type InboxStatus,
	messageTone,
	sortedMessages,
	ticketFlags,
} from '@app/features/forge/staff/StaffHelpers';
import {
	Age,
	formatDateTime,
	PanelButton,
	ServerTag,
	StaffError,
	StaffLoading,
	StaleNote,
} from '@app/features/forge/staff/StaffParts';
import {
	INBOX_TEXT,
	MESSAGE_TONE_TEXT,
	STAFF_TEXT,
	TICKET_CATEGORY_TEXT,
	TICKET_CLAIMED_TEXT,
	TICKET_FLAG_TEXT,
	TICKET_SORT_TEXT,
	TICKET_SOURCE_TEXT,
	TICKET_STATUS_TEXT,
	TICKET_TEXT,
	ticketStatusText,
} from '@app/features/forge/staff/StaffText';
import {
	type StaffMessageDto,
	type StaffTicketDto,
	type StaffTicketSummary,
	TICKET_QUEUE_SORTS,
	TICKET_SEARCH_MAX,
	type TicketCategory,
	type TicketQueueSort,
	type TicketStatus,
} from '@app/features/forge/staff/StaffTypes';
import styles from '@app/features/forge/staff/StaffViews.module.css';
import {Button} from '@app/features/ui/button/Button';
import {Combobox} from '@app/features/ui/components/form/FormCombobox';
import {Input} from '@app/features/ui/components/form/FormInput';
import {useLingui} from '@lingui/react/macro';
import {ArrowLeftIcon, LockSimpleIcon, MagnifyingGlassIcon, PaperclipIcon, TrayIcon} from '@phosphor-icons/react';
import {clsx} from 'clsx';
import {observer} from 'mobx-react-lite';
import type React from 'react';
import {useEffect} from 'react';

function StatusBadge({status}: {status: TicketStatus}) {
	const {i18n} = useLingui();
	return (
		<span
			className={styles.statusBadge}
			data-status={status}
			data-flx="forge.staff.forge-inbox.status-badge.status-badge"
		>
			{i18n._(ticketStatusText(status))}
		</span>
	);
}

const Controls = observer(function Controls() {
	const {i18n} = useLingui();
	const filter = InboxStore.filter;
	const servers = staffViewServers('inbox');
	return (
		<div className={styles.controls} data-flx="forge.staff.forge-inbox.controls.controls">
			<div className={styles.search} data-flx="forge.staff.forge-inbox.controls.search">
				<Input
					type="search"
					value={InboxStore.searchText}
					maxLength={TICKET_SEARCH_MAX}
					onChange={(event) => InboxStore.setSearchText(event.target.value)}
					onKeyDown={(event) => {
						if (event.key === 'Enter') {
							event.preventDefault();
							InboxStore.applySearch();
						}
					}}
					placeholder={i18n._(INBOX_TEXT.searchPlaceholder)}
					aria-label={i18n._(INBOX_TEXT.searchLabel)}
					autoComplete="off"
					spellCheck={false}
					leftIcon={<MagnifyingGlassIcon size={16} data-flx="forge.staff.forge-inbox.controls.magnifying-glass-icon" />}
					data-flx="forge.staff.forge-inbox.controls.input.set-search-text"
				/>
			</div>
			<div className={styles.filter} data-flx="forge.staff.forge-inbox.controls.filter">
				<Combobox<InboxStatus>
					value={filter.status}
					options={INBOX_STATUSES.map((status) => ({value: status, label: i18n._(TICKET_STATUS_TEXT[status])}))}
					onChange={(status) => InboxStore.setFilter({status})}
					isSearchable={false}
					aria-label={i18n._(INBOX_TEXT.statusLabel)}
					data-flx="forge.staff.forge-inbox.controls.combobox.set-filter"
				/>
			</div>
			{servers.length > 1 && (
				<div className={styles.filter} data-flx="forge.staff.forge-inbox.controls.filter--2">
					<Combobox<string>
						value={filter.server}
						options={[
							{value: '', label: i18n._(STAFF_TEXT.allServers)},
							...servers.map((server) => ({value: server.id, label: server.name})),
						]}
						onChange={(server) => InboxStore.setFilter({server})}
						isSearchable={false}
						aria-label={i18n._(STAFF_TEXT.serverFilterLabel)}
						data-flx="forge.staff.forge-inbox.controls.combobox.set-filter--2"
					/>
				</div>
			)}
			<div className={styles.filter} data-flx="forge.staff.forge-inbox.controls.filter--3">
				<Combobox<TicketCategory | ''>
					value={filter.category}
					options={[
						{value: '', label: i18n._(INBOX_TEXT.anyCategory)},
						...INBOX_CATEGORIES.map((category) => ({value: category, label: i18n._(TICKET_CATEGORY_TEXT[category])})),
					]}
					onChange={(category) => InboxStore.setFilter({category})}
					isSearchable={false}
					aria-label={i18n._(INBOX_TEXT.categoryLabel)}
					data-flx="forge.staff.forge-inbox.controls.combobox.set-filter--3"
				/>
			</div>
			<div className={styles.filter} data-flx="forge.staff.forge-inbox.controls.filter--4">
				<Combobox<InboxClaimed>
					value={filter.claimed}
					options={INBOX_CLAIMED.map((claimed) => ({value: claimed, label: i18n._(TICKET_CLAIMED_TEXT[claimed])}))}
					onChange={(claimed) => InboxStore.setFilter({claimed})}
					isSearchable={false}
					aria-label={i18n._(INBOX_TEXT.claimedLabel)}
					data-flx="forge.staff.forge-inbox.controls.combobox.set-filter--4"
				/>
			</div>
			<div className={styles.filter} data-flx="forge.staff.forge-inbox.controls.filter--5">
				<Combobox<TicketQueueSort>
					value={filter.sort}
					options={TICKET_QUEUE_SORTS.map((sort) => ({value: sort, label: i18n._(TICKET_SORT_TEXT[sort])}))}
					onChange={(sort) => InboxStore.setFilter({sort})}
					isSearchable={false}
					aria-label={i18n._(INBOX_TEXT.sortLabel)}
					data-flx="forge.staff.forge-inbox.controls.combobox.set-filter--5"
				/>
			</div>
		</div>
	);
});

const QueueRow = observer(function QueueRow({row, now}: {row: StaffTicketSummary; now: number}) {
	const {i18n} = useLingui();
	const selected = InboxStore.openId === row.id;
	const flags = ticketFlags(row, now);
	const claimer = row.claimedBy === null ? null : (row.claimedByDisplay ?? row.claimedBy);
	return (
		<li className={styles.rowItem} data-flx="forge.staff.forge-inbox.queue-row.row-item">
			<button
				type="button"
				className={clsx(styles.row, selected && styles.rowSelected)}
				aria-current={selected ? 'true' : undefined}
				onClick={() => InboxStore.openTicket(row.id)}
				data-flx="forge.staff.forge-inbox.queue-row.row.open-ticket.button"
			>
				<span className={styles.rowTop} data-flx="forge.staff.forge-inbox.queue-row.row-top">
					<span className={styles.rowId} data-flx="forge.staff.forge-inbox.queue-row.row-id">
						{i18n._(INBOX_TEXT.ticketNumber, {id: String(row.id)})}
					</span>
					<bdi className={styles.rowSubject} data-flx="forge.staff.forge-inbox.queue-row.row-subject">
						{row.subject}
					</bdi>
					<span className={styles.rowAge} data-flx="forge.staff.forge-inbox.queue-row.row-age">
						<Age at={row.createdAt} data-flx="forge.staff.forge-inbox.queue-row.age" />
					</span>
				</span>
				<span className={styles.rowMeta} data-flx="forge.staff.forge-inbox.queue-row.row-meta">
					<ServerTag id={row.serverId} data-flx="forge.staff.forge-inbox.queue-row.server-tag" />
					<StatusBadge status={row.status} data-flx="forge.staff.forge-inbox.queue-row.status-badge" />
					<span data-flx="forge.staff.forge-inbox.queue-row.span">{i18n._(TICKET_CATEGORY_TEXT[row.category])}</span>
					<span className={styles.metaPair} data-flx="forge.staff.forge-inbox.queue-row.span--2">
						<span className={styles.metaLabel} data-flx="forge.staff.forge-inbox.queue-row.meta-label">
							{i18n._(INBOX_TEXT.columnPlayer)}
						</span>
						<bdi data-flx="forge.staff.forge-inbox.queue-row.bdi">{row.openerDisplay}</bdi>
					</span>
					{claimer !== null && (
						<span className={styles.metaPair} data-flx="forge.staff.forge-inbox.queue-row.span--3">
							<span className={styles.metaLabel} data-flx="forge.staff.forge-inbox.queue-row.meta-label--2">
								{i18n._(INBOX_TEXT.columnClaimed)}
							</span>
							<bdi data-flx="forge.staff.forge-inbox.queue-row.bdi--2">{claimer}</bdi>
						</span>
					)}
					{flags.map((flag) => (
						<span
							key={flag}
							className={clsx(styles.badge, styles.badgeWarn)}
							data-flx="forge.staff.forge-inbox.queue-row.badge"
						>
							{i18n._(TICKET_FLAG_TEXT[flag])}
						</span>
					))}
				</span>
			</button>
		</li>
	);
});

const Queue = observer(function Queue() {
	const {i18n} = useLingui();
	if (InboxStore.state === 'idle' || InboxStore.state === 'loading') {
		return <StaffLoading label={INBOX_TEXT.loading} data-flx="forge.staff.forge-inbox.queue.staff-loading" />;
	}
	if (InboxStore.state === 'error' || !InboxStore.queue) {
		return (
			<StaffError
				title={INBOX_TEXT.loadFailed}
				failure={InboxStore.failure}
				onRetry={() => void InboxStore.refresh()}
				data-flx="forge.staff.forge-inbox.queue.staff-error"
			/>
		);
	}
	const queue = InboxStore.queue;
	const now = Date.now();
	return (
		<>
			{InboxStore.failure && (
				<StaleNote failure={InboxStore.failure} data-flx="forge.staff.forge-inbox.queue.stale-note" />
			)}
			{queue.rows.length === 0 ? (
				<p className={styles.empty} data-flx="forge.staff.forge-inbox.queue.empty">
					{i18n._(InboxStore.filtered ? INBOX_TEXT.emptyFiltered : INBOX_TEXT.empty)}
				</p>
			) : (
				<ul
					className={styles.rows}
					aria-label={i18n._(STAFF_TEXT.inbox)}
					aria-busy={InboxStore.fetching || undefined}
					data-flx="forge.staff.forge-inbox.queue.rows"
				>
					{queue.rows.map((row) => (
						<QueueRow key={row.id} row={row} now={now} data-flx="forge.staff.forge-inbox.queue.queue-row" />
					))}
				</ul>
			)}
			{(queue.page > 1 || queue.more) && (
				<div className={styles.pager} data-flx="forge.staff.forge-inbox.queue.pager">
					<Button
						variant="secondary"
						small
						disabled={queue.page <= 1 || InboxStore.fetching}
						onClick={() => InboxStore.setPage(queue.page - 1)}
						data-flx="forge.staff.forge-inbox.queue.button.set-page"
					>
						{i18n._(INBOX_TEXT.previousPage)}
					</Button>
					<span className={styles.pagerLabel} data-flx="forge.staff.forge-inbox.queue.pager-label">
						{i18n._(INBOX_TEXT.pageNumber, {page: queue.page})}
					</span>
					<Button
						variant="secondary"
						small
						disabled={!queue.more || InboxStore.fetching}
						onClick={() => InboxStore.setPage(queue.page + 1)}
						data-flx="forge.staff.forge-inbox.queue.button.set-page--2"
					>
						{i18n._(INBOX_TEXT.nextPage)}
					</Button>
				</div>
			)}
		</>
	);
});

function Fact({label, children, wide = false}: {label: string; children: React.ReactNode; wide?: boolean}) {
	return (
		<div className={clsx(styles.fact, wide && styles.factWide)} data-flx="forge.staff.forge-inbox.fact.fact">
			<dt className={styles.factLabel} data-flx="forge.staff.forge-inbox.fact.fact-label">
				{label}
			</dt>
			<dd className={styles.factValue} data-flx="forge.staff.forge-inbox.fact.fact-value">
				{children}
			</dd>
		</div>
	);
}

function Message({message}: {message: StaffMessageDto}) {
	const {i18n} = useLingui();
	const tone = messageTone(message);
	return (
		<li className={styles.message} data-tone={tone} data-flx="forge.staff.forge-inbox.message.message">
			<div className={styles.messageHead} data-flx="forge.staff.forge-inbox.message.message-head">
				<span className={styles.messageWho} data-flx="forge.staff.forge-inbox.message.message-who">
					{tone === 'system' ? (
						<span className={styles.messageAuthor} data-flx="forge.staff.forge-inbox.message.message-author">
							{i18n._(TICKET_TEXT.system)}
						</span>
					) : (
						<>
							<bdi className={styles.messageAuthor} data-flx="forge.staff.forge-inbox.message.message-author--2">
								{message.authorDisplay}
							</bdi>
							<span className={styles.toneBadge} data-tone={tone} data-flx="forge.staff.forge-inbox.message.tone-badge">
								{tone === 'note' && (
									<LockSimpleIcon size={12} weight="bold" data-flx="forge.staff.forge-inbox.message.lock-simple-icon" />
								)}
								<span data-flx="forge.staff.forge-inbox.message.span">{i18n._(MESSAGE_TONE_TEXT[tone])}</span>
							</span>
						</>
					)}
				</span>
				<span className={styles.messageMeta} data-flx="forge.staff.forge-inbox.message.message-meta">
					{i18n._(TICKET_SOURCE_TEXT[message.source])} · {formatDateTime(message.at)}
				</span>
			</div>
			{tone === 'staff' && (
				<p className={styles.messageSeen} data-flx="forge.staff.forge-inbox.message.message-seen">
					{message.signature === 'staff'
						? i18n._(TICKET_TEXT.signedStaff)
						: i18n._(TICKET_TEXT.signedName, {name: message.authorDisplay})}
				</p>
			)}
			{tone === 'note' && (
				<p className={styles.messageSeen} data-flx="forge.staff.forge-inbox.message.message-seen--2">
					{i18n._(TICKET_TEXT.internal)}
				</p>
			)}
			{message.body !== '' && (
				<p className={styles.messageBody} dir="auto" data-flx="forge.staff.forge-inbox.message.message-body">
					{message.body}
				</p>
			)}
			{message.files.length > 0 && (
				<>
					<ul className={styles.files} data-flx="forge.staff.forge-inbox.message.files">
						{message.files.map((file) => (
							<li key={file.id} className={styles.file} data-flx="forge.staff.forge-inbox.message.file">
								<PaperclipIcon size={14} data-flx="forge.staff.forge-inbox.message.paperclip-icon" />
								<bdi className={styles.fileName} data-flx="forge.staff.forge-inbox.message.file-name">
									{file.name}
								</bdi>
								<span className={styles.fileSize} data-flx="forge.staff.forge-inbox.message.file-size">
									{i18n._(TICKET_TEXT.fileSize, {size: fileKb(file.size)})}
								</span>
							</li>
						))}
					</ul>
					<p className={styles.filesNote} data-flx="forge.staff.forge-inbox.message.files-note">
						{i18n._(TICKET_TEXT.filesNote)}
					</p>
				</>
			)}
		</li>
	);
}

function TicketBody({ticket}: {ticket: StaffTicketDto}) {
	const {i18n} = useLingui();
	const answers = Object.entries(ticket.answers);
	const messages = sortedMessages(ticket.messages);
	const claimer = ticket.claimedByDisplay ?? ticket.claimedBy;
	return (
		<>
			<header className={styles.ticketHead} data-flx="forge.staff.forge-inbox.ticket-body.ticket-head">
				<h2 className={styles.ticketTitle} data-flx="forge.staff.forge-inbox.ticket-body.ticket-title">
					<span className={styles.rowId} data-flx="forge.staff.forge-inbox.ticket-body.row-id">
						{i18n._(INBOX_TEXT.ticketNumber, {id: String(ticket.id)})}
					</span>
					<bdi data-flx="forge.staff.forge-inbox.ticket-body.bdi">{ticket.subject}</bdi>
				</h2>
				<div className={styles.rowMeta} data-flx="forge.staff.forge-inbox.ticket-body.row-meta">
					<ServerTag id={ticket.serverId} data-flx="forge.staff.forge-inbox.ticket-body.server-tag" />
					<StatusBadge status={ticket.status} data-flx="forge.staff.forge-inbox.ticket-body.status-badge" />
					<span data-flx="forge.staff.forge-inbox.ticket-body.span">
						{i18n._(TICKET_CATEGORY_TEXT[ticket.category])}
					</span>
				</div>
			</header>
			<div className={styles.callout} data-flx="forge.staff.forge-inbox.ticket-body.callout">
				<p className={styles.calloutText} data-flx="forge.staff.forge-inbox.ticket-body.callout-text">
					{i18n._(TICKET_TEXT.readOnlyNote)}
				</p>
				<PanelButton
					label={TICKET_TEXT.replyOnPanel}
					small
					data-flx="forge.staff.forge-inbox.ticket-body.panel-button"
				/>
			</div>
			<dl className={styles.facts} data-flx="forge.staff.forge-inbox.ticket-body.facts">
				<Fact label={i18n._(TICKET_TEXT.factPlayer)} data-flx="forge.staff.forge-inbox.ticket-body.fact">
					<bdi data-flx="forge.staff.forge-inbox.ticket-body.bdi--2">{ticket.openerDisplay}</bdi>
				</Fact>
				<Fact label={i18n._(TICKET_TEXT.factDiscord)} data-flx="forge.staff.forge-inbox.ticket-body.fact--2">
					<span className={styles.mono} data-flx="forge.staff.forge-inbox.ticket-body.mono">
						{ticket.openerDiscordId}
					</span>
				</Fact>
				<Fact label={i18n._(INBOX_TEXT.columnClaimed)} data-flx="forge.staff.forge-inbox.ticket-body.fact--3">
					{claimer !== null ? (
						<bdi data-flx="forge.staff.forge-inbox.ticket-body.bdi--3">{claimer}</bdi>
					) : (
						<span className={styles.muted} data-flx="forge.staff.forge-inbox.ticket-body.muted">
							{i18n._(TICKET_TEXT.nobody)}
						</span>
					)}
				</Fact>
				<Fact label={i18n._(TICKET_TEXT.factOpened)} data-flx="forge.staff.forge-inbox.ticket-body.fact--4">
					{formatDateTime(ticket.createdAt)}
				</Fact>
				{ticket.closedAt !== null && (
					<Fact label={i18n._(TICKET_TEXT.factClosed)} data-flx="forge.staff.forge-inbox.ticket-body.fact--5">
						{formatDateTime(ticket.closedAt)}
					</Fact>
				)}
				{ticket.reopenCount > 0 && (
					<Fact label={i18n._(TICKET_TEXT.factReopened)} data-flx="forge.staff.forge-inbox.ticket-body.fact--6">
						{ticket.reopenCount}
					</Fact>
				)}
				{ticket.closeReason !== null && (
					<Fact label={i18n._(TICKET_TEXT.closeReason)} wide data-flx="forge.staff.forge-inbox.ticket-body.fact--7">
						{ticket.closeReason === 'ticket.auto_closed' ? (
							i18n._(TICKET_TEXT.autoClosed)
						) : (
							<span dir="auto" data-flx="forge.staff.forge-inbox.ticket-body.span--2">
								{ticket.closeReason}
							</span>
						)}
					</Fact>
				)}
			</dl>
			{answers.length > 0 && (
				<section className={styles.section} data-flx="forge.staff.forge-inbox.ticket-body.section">
					<h3 className={styles.sectionTitle} data-flx="forge.staff.forge-inbox.ticket-body.section-title">
						{i18n._(TICKET_TEXT.answers)}
					</h3>
					<dl className={styles.answers} data-flx="forge.staff.forge-inbox.ticket-body.answers">
						{answers.map(([key, value]) => (
							<div key={key} className={styles.answer} data-flx="forge.staff.forge-inbox.ticket-body.answer">
								<dt className={styles.answerKey} data-flx="forge.staff.forge-inbox.ticket-body.answer-key">
									<bdi data-flx="forge.staff.forge-inbox.ticket-body.bdi--4">{key}</bdi>
								</dt>
								<dd
									className={styles.answerValue}
									dir="auto"
									data-flx="forge.staff.forge-inbox.ticket-body.answer-value"
								>
									{value}
								</dd>
							</div>
						))}
					</dl>
				</section>
			)}
			<section className={styles.section} data-flx="forge.staff.forge-inbox.ticket-body.section--2">
				<h3 className={styles.sectionTitle} data-flx="forge.staff.forge-inbox.ticket-body.section-title--2">
					{i18n._(TICKET_TEXT.conversation)}
				</h3>
				{messages.length === 0 ? (
					<p className={styles.empty} data-flx="forge.staff.forge-inbox.ticket-body.empty">
						{i18n._(TICKET_TEXT.noMessages)}
					</p>
				) : (
					<ol className={styles.thread} data-flx="forge.staff.forge-inbox.ticket-body.thread">
						{messages.map((message) => (
							<Message key={message.id} message={message} data-flx="forge.staff.forge-inbox.ticket-body.message" />
						))}
					</ol>
				)}
			</section>
		</>
	);
}

const TicketPane = observer(function TicketPane() {
	const {i18n} = useLingui();
	let body: React.ReactNode;
	if (InboxStore.ticket) {
		body = (
			<>
				{InboxStore.ticketFailure && (
					<StaleNote failure={InboxStore.ticketFailure} data-flx="forge.staff.forge-inbox.ticket-pane.stale-note" />
				)}
				<TicketBody ticket={InboxStore.ticket} data-flx="forge.staff.forge-inbox.ticket-pane.ticket-body" />
			</>
		);
	} else if (InboxStore.ticketState === 'error') {
		body = (
			<StaffError
				title={TICKET_TEXT.loadFailed}
				failure={InboxStore.ticketFailure}
				onRetry={() => void InboxStore.refreshTicket()}
				data-flx="forge.staff.forge-inbox.ticket-pane.staff-error"
			/>
		);
	} else {
		body = <StaffLoading label={TICKET_TEXT.loading} data-flx="forge.staff.forge-inbox.ticket-pane.staff-loading" />;
	}
	return (
		<section
			className={styles.ticketPane}
			aria-label={i18n._(INBOX_TEXT.columnTicket)}
			data-flx="forge.staff.forge-inbox.ticket-pane.ticket-pane"
		>
			<div className={styles.paneTop} data-flx="forge.staff.forge-inbox.ticket-pane.pane-top">
				<Button
					variant="ghost"
					small
					leftIcon={<ArrowLeftIcon size={16} data-flx="forge.staff.forge-inbox.ticket-pane.arrow-left-icon" />}
					onClick={InboxStore.closeTicket}
					data-flx="forge.staff.forge-inbox.ticket-pane.button.close-ticket"
				>
					{i18n._(TICKET_TEXT.back)}
				</Button>
			</div>
			{body}
		</section>
	);
});

export const ForgeInbox = observer(function ForgeInbox() {
	const {i18n} = useLingui();
	useEffect(() => InboxStore.watch(), []);
	useEffect(() => loadServerNames(), []);
	const open = InboxStore.openId !== null;
	return (
		<div className={styles.view} data-flx="forge.staff.forge-inbox.view">
			<div className={styles.bar} data-flx="forge.staff.forge-inbox.bar">
				<h2 className={styles.barTitle} data-flx="forge.staff.forge-inbox.bar-title">
					{i18n._(STAFF_TEXT.inbox)}
				</h2>
				<div className={styles.barActions} data-flx="forge.staff.forge-inbox.bar-actions">
					{InboxStore.fetching && InboxStore.queue && (
						<span className={styles.muted} data-flx="forge.staff.forge-inbox.muted">
							{i18n._(STAFF_TEXT.refreshing)}
						</span>
					)}
					<PanelButton label={STAFF_TEXT.openPanel} small data-flx="forge.staff.forge-inbox.panel-button" />
				</div>
			</div>
			<div className={clsx(styles.inbox, open && styles.inboxOpen)} data-flx="forge.staff.forge-inbox.inbox">
				<section
					className={styles.queuePane}
					aria-label={i18n._(STAFF_TEXT.inbox)}
					data-flx="forge.staff.forge-inbox.queue-pane"
				>
					<Controls data-flx="forge.staff.forge-inbox.controls" />
					<Queue data-flx="forge.staff.forge-inbox.queue" />
				</section>
				{open ? (
					<TicketPane data-flx="forge.staff.forge-inbox.ticket-pane" />
				) : (
					<div className={styles.pickPane} data-flx="forge.staff.forge-inbox.pick-pane">
						<TrayIcon size={32} weight="duotone" data-flx="forge.staff.forge-inbox.tray-icon" />
						<p data-flx="forge.staff.forge-inbox.p">{i18n._(INBOX_TEXT.pick)}</p>
					</div>
				)}
			</div>
		</div>
	);
});
