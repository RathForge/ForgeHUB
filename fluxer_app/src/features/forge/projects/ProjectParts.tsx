// SPDX-License-Identifier: AGPL-3.0-or-later

import {BOARD_TEXT, failureText} from '@app/features/forge/board/BoardText';
import type {ForgeFailure} from '@app/features/forge/projects/ProjectCommands';
import {personName} from '@app/features/forge/projects/ProjectHelpers';
import styles from '@app/features/forge/projects/Projects.module.css';
import type {Person} from '@app/features/forge/projects/ProjectTypes';
import {Button} from '@app/features/ui/button/Button';
import {Spinner} from '@app/features/ui/components/Spinner';
import {getUserAvatarURL} from '@app/features/user/utils/AvatarUtils';
import {getFormattingLocale} from '@app/features/user/utils/LocaleUtils';
import type {I18n, MessageDescriptor} from '@lingui/core';
import {useLingui} from '@lingui/react/macro';
import {clsx} from 'clsx';
import type React from 'react';

/** A person's name as Forge shows it, with a translated fallback. */
export function nameOf(i18n: I18n, person: Person | null | undefined): string {
	return personName(person, i18n._(BOARD_TEXT.unknownPerson));
}

/** A date and time (an ISO string from the bridge) in the person's formatting locale. */
export function formatWhen(at: string, withTime = true): string {
	const date = new Date(at);
	if (Number.isNaN(date.getTime())) return at;
	return new Intl.DateTimeFormat(getFormattingLocale(), {
		dateStyle: 'medium',
		...(withTime ? {timeStyle: 'short'} : {}),
	}).format(date);
}

export function ColorDot({color, className}: {color: string; className?: string}) {
	return (
		<span
			className={clsx(styles.dot, className)}
			style={{backgroundColor: color}}
			aria-hidden
			data-flx="forge.projects.project-parts.color-dot.dot"
		/>
	);
}

export function PersonAvatar({person, size = 20, label}: {person: Person; size?: number; label?: string}) {
	return (
		<img
			className={styles.avatar}
			src={getUserAvatarURL({id: person.id, avatar: person.avatar}, false, size * 2)}
			width={size}
			height={size}
			alt={label ?? ''}
			aria-hidden={label ? undefined : true}
			loading="lazy"
			data-flx="forge.projects.project-parts.person-avatar.avatar"
		/>
	);
}

/** Avatar and name, side by side. */
export function PersonLabel({person, suffix}: {person: Person; suffix?: string}) {
	const {i18n} = useLingui();
	return (
		<span className={styles.person} data-flx="forge.projects.project-parts.person-label.person">
			<PersonAvatar person={person} data-flx="forge.projects.project-parts.person-label.person-avatar" />
			<span className={styles.personName} data-flx="forge.projects.project-parts.person-label.person-name">
				<bdi data-flx="forge.projects.project-parts.person-label.bdi">{nameOf(i18n, person)}</bdi>
				{suffix && (
					<span className={styles.muted} data-flx="forge.projects.project-parts.person-label.muted">
						{' '}
						{suffix}
					</span>
				)}
			</span>
		</span>
	);
}

export function RoleChip({name, color}: {name: string; color: string}) {
	return (
		<span className={styles.roleChip} data-flx="forge.projects.project-parts.role-chip.role-chip">
			<ColorDot color={color} data-flx="forge.projects.project-parts.role-chip.color-dot" />
			<bdi data-flx="forge.projects.project-parts.role-chip.bdi">{name}</bdi>
		</span>
	);
}

export function ForgeLoading({label}: {label: MessageDescriptor}) {
	const {i18n} = useLingui();
	return (
		<div className={styles.status} aria-busy data-flx="forge.projects.project-parts.forge-loading.status">
			<Spinner data-flx="forge.projects.project-parts.forge-loading.spinner" />
			<p className={styles.statusBody} data-flx="forge.projects.project-parts.forge-loading.status-body">
				{i18n._(label)}
			</p>
		</div>
	);
}

/** Something that couldn't load: the bridge's message as it is, and Try again. */
export function ForgeError({
	title,
	failure,
	fallback = BOARD_TEXT.loadFailedBody,
	onRetry,
}: {
	title: MessageDescriptor;
	failure: ForgeFailure | null;
	fallback?: MessageDescriptor;
	onRetry?: () => void;
}) {
	const {i18n} = useLingui();
	return (
		<div className={styles.status} role="alert" data-flx="forge.projects.project-parts.forge-error.status">
			<h2 className={styles.statusTitle} data-flx="forge.projects.project-parts.forge-error.status-title">
				{i18n._(title)}
			</h2>
			<p className={styles.statusBody} data-flx="forge.projects.project-parts.forge-error.status-body">
				{failureText(i18n, failure, fallback)}
			</p>
			{onRetry && (
				<Button variant="primary" onClick={onRetry} data-flx="forge.projects.project-parts.forge-error.button.retry">
					{i18n._(BOARD_TEXT.retry)}
				</Button>
			)}
		</div>
	);
}

/** An inline error line under a form or a list. */
export function ErrorLine({children}: {children: React.ReactNode}) {
	return (
		<p className={styles.error} role="alert" data-flx="forge.projects.project-parts.error-line.error">
			{children}
		</p>
	);
}
