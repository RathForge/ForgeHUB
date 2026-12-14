// SPDX-License-Identifier: AGPL-3.0-or-later

import {BOARD_TEXT} from '@app/features/forge/board/BoardText';
import type {StaffFailure} from '@app/features/forge/staff/StaffCommands';
import {canRetry, serverCode} from '@app/features/forge/staff/StaffHelpers';
import {STAFF_TEXT, staffFailureText} from '@app/features/forge/staff/StaffText';
import {PANEL_URL} from '@app/features/forge/staff/StaffTypes';
import styles from '@app/features/forge/staff/StaffViews.module.css';
import {Button} from '@app/features/ui/button/Button';
import {Spinner} from '@app/features/ui/components/Spinner';
import {Tooltip} from '@app/features/ui/tooltip/Tooltip';
import {openExternalUrl} from '@app/features/ui/utils/NativeUtils';
import {formatShortRelativeTime} from '@app/features/ui/utils/ShortRelativeTimeLabels';
import {getFormattingLocale} from '@app/features/user/utils/LocaleUtils';
import type {MessageDescriptor} from '@lingui/core';
import {useLingui} from '@lingui/react/macro';
import {ArrowSquareOutIcon} from '@phosphor-icons/react';

export function StaffLoading({label, values}: {label: MessageDescriptor; values?: Record<string, string>}) {
	const {i18n} = useLingui();
	return (
		<div className={styles.status} aria-busy data-flx="forge.staff.staff-parts.staff-loading.status">
			<Spinner data-flx="forge.staff.staff-parts.staff-loading.spinner" />
			<p className={styles.statusBody} data-flx="forge.staff.staff-parts.staff-loading.status-body">
				{i18n._(label, values)}
			</p>
		</div>
	);
}

/** A view (or a pane) that couldn't load: the bridge's message, and Try again when asking again can help. */
export function StaffError({
	title,
	failure,
	onRetry,
}: {
	title: MessageDescriptor;
	failure: StaffFailure | null;
	onRetry?: () => void;
}) {
	const {i18n} = useLingui();
	return (
		<div className={styles.status} role="alert" data-flx="forge.staff.staff-parts.staff-error.status">
			<h2 className={styles.statusTitle} data-flx="forge.staff.staff-parts.staff-error.status-title">
				{i18n._(title)}
			</h2>
			<p className={styles.statusBody} data-flx="forge.staff.staff-parts.staff-error.status-body">
				{staffFailureText(i18n, failure, STAFF_TEXT.loadFailedBody)}
			</p>
			{onRetry && canRetry(failure?.code ?? null) && (
				<Button variant="primary" onClick={onRetry} data-flx="forge.staff.staff-parts.staff-error.button.retry">
					{i18n._(BOARD_TEXT.retry)}
				</Button>
			)}
		</div>
	);
}

/** Above data a background refresh couldn't update. */
export function StaleNote({failure}: {failure: StaffFailure}) {
	const {i18n} = useLingui();
	return (
		<p className={styles.alert} role="status" data-flx="forge.staff.staff-parts.stale-note.alert">
			{i18n._(STAFF_TEXT.stale, {message: staffFailureText(i18n, failure, STAFF_TEXT.loadFailedBody)})}
		</p>
	);
}

export function ServerTag({id}: {id: string}) {
	return (
		<span className={styles.code} data-flx="forge.staff.staff-parts.server-tag.code">
			{serverCode(id)}
		</span>
	);
}

/** Opens the staff panel website, where replying and every change happen. */
export function PanelButton({label, small = false}: {label: MessageDescriptor; small?: boolean}) {
	const {i18n} = useLingui();
	return (
		<Button
			variant="secondary"
			small={small}
			leftIcon={<ArrowSquareOutIcon size={16} data-flx="forge.staff.staff-parts.panel-button.arrow-square-out-icon" />}
			onClick={() => void openExternalUrl(PANEL_URL)}
			data-flx="forge.staff.staff-parts.panel-button.button"
		>
			{i18n._(label)}
		</Button>
	);
}

/** A date and time in the person's formatting locale. */
export function formatDateTime(at: number): string {
	return new Intl.DateTimeFormat(getFormattingLocale(), {dateStyle: 'medium', timeStyle: 'short'}).format(new Date(at));
}

/** How long ago, short (3h, 2d), with the full date and time on hover. */
export function Age({at}: {at: number}) {
	const {i18n} = useLingui();
	return (
		<Tooltip text={formatDateTime(at)} data-flx="forge.staff.staff-parts.age.tooltip">
			<time dateTime={new Date(at).toISOString()} data-flx="forge.staff.staff-parts.age.time">
				{formatShortRelativeTime(i18n, at)}
			</time>
		</Tooltip>
	);
}
