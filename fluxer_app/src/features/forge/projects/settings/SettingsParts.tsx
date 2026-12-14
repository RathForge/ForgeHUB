// SPDX-License-Identifier: AGPL-3.0-or-later

import {failureText} from '@app/features/forge/board/BoardText';
import {forgeFailureOf} from '@app/features/forge/projects/ProjectCommands';
import {PROJECT_TEXT} from '@app/features/forge/projects/ProjectText';
import styles from '@app/features/forge/projects/settings/Settings.module.css';
import {SETTINGS_TEXT} from '@app/features/forge/projects/settings/SettingsText';
import {CANCEL_DESCRIPTOR} from '@app/features/i18n/utils/CommonMessageDescriptors';
import {Button} from '@app/features/ui/button/Button';
import {useLingui} from '@lingui/react/macro';
import type React from 'react';
import {useCallback, useEffect, useRef, useState} from 'react';

/** Runs one change at a time; `busy` names the running one, `error` is the bridge's message when it was refused. */
export function useAction() {
	const {i18n} = useLingui();
	const [busy, setBusy] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const mounted = useRef(true);
	useEffect(
		() => () => {
			mounted.current = false;
		},
		[],
	);
	const run = useCallback(
		async (id: string, work: () => Promise<void>): Promise<boolean> => {
			setBusy(id);
			setError(null);
			try {
				await work();
				return true;
			} catch (failure) {
				if (mounted.current) setError(failureText(i18n, forgeFailureOf(failure), PROJECT_TEXT.failed));
				return false;
			} finally {
				if (mounted.current) setBusy(null);
			}
		},
		[i18n],
	);
	return {busy, error, setError, run};
}

export function ReadOnlyNote() {
	const {i18n} = useLingui();
	return (
		<p className={styles.note} data-flx="forge.projects.settings.settings-parts.read-only-note.note">
			{i18n._(SETTINGS_TEXT.readOnly)}
		</p>
	);
}

export function SettingsSection({
	title,
	intro,
	children,
	actions,
}: {
	title: string;
	intro?: string;
	children: React.ReactNode;
	actions?: React.ReactNode;
}) {
	return (
		<section className={styles.section} data-flx="forge.projects.settings.settings-parts.settings-section.section">
			<div
				className={styles.sectionHead}
				data-flx="forge.projects.settings.settings-parts.settings-section.section-head"
			>
				<h3
					className={styles.sectionTitle}
					data-flx="forge.projects.settings.settings-parts.settings-section.section-title"
				>
					{title}
				</h3>
				{actions}
			</div>
			{intro && (
				<p className={styles.muted} data-flx="forge.projects.settings.settings-parts.settings-section.muted">
					{intro}
				</p>
			)}
			{children}
		</section>
	);
}

export function ErrorText({error}: {error: string | null}) {
	if (!error) return null;
	return (
		<p className={styles.error} role="alert" data-flx="forge.projects.settings.settings-parts.error-text.error">
			{error}
		</p>
	);
}

/** A destructive button that asks once inline before acting. */
export function ConfirmButton({
	label,
	question,
	busy,
	disabled,
	onConfirm,
}: {
	label: string;
	question: string;
	busy: boolean;
	disabled?: boolean;
	onConfirm: () => void;
}) {
	const {i18n} = useLingui();
	const [asking, setAsking] = useState(false);
	if (!asking) {
		return (
			<Button
				variant="ghost"
				small
				disabled={disabled}
				onClick={() => setAsking(true)}
				data-flx="forge.projects.settings.settings-parts.confirm-button.button.set-asking"
			>
				{label}
			</Button>
		);
	}
	return (
		<span className={styles.confirm} data-flx="forge.projects.settings.settings-parts.confirm-button.confirm">
			<span data-flx="forge.projects.settings.settings-parts.confirm-button.span">{question}</span>
			<Button
				variant="danger"
				small
				submitting={busy}
				onClick={() => {
					setAsking(false);
					onConfirm();
				}}
				data-flx="forge.projects.settings.settings-parts.confirm-button.button.set-asking--2"
			>
				{i18n._(SETTINGS_TEXT.confirm)}
			</Button>
			<Button
				variant="ghost"
				small
				onClick={() => setAsking(false)}
				data-flx="forge.projects.settings.settings-parts.confirm-button.button.set-asking--3"
			>
				{i18n._(CANCEL_DESCRIPTOR)}
			</Button>
		</span>
	);
}
