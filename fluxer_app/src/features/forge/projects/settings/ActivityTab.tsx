// SPDX-License-Identifier: AGPL-3.0-or-later

import {failureText} from '@app/features/forge/board/BoardText';
import {type ForgeFailure, fetchActivity, forgeFailureOf} from '@app/features/forge/projects/ProjectCommands';
import {ACTIVITY_PAGE_SIZE, nextActivityCursor} from '@app/features/forge/projects/ProjectHelpers';
import {ForgeError, ForgeLoading, formatWhen, PersonLabel} from '@app/features/forge/projects/ProjectParts';
import {PROJECT_TEXT} from '@app/features/forge/projects/ProjectText';
import type {ActivityEntry} from '@app/features/forge/projects/ProjectTypes';
import styles from '@app/features/forge/projects/settings/Settings.module.css';
import {ErrorText, SettingsSection} from '@app/features/forge/projects/settings/SettingsParts';
import {ACTIVITY_TEXT, SETTINGS_TAB_TEXT} from '@app/features/forge/projects/settings/SettingsText';
import {Button} from '@app/features/ui/button/Button';
import {useLingui} from '@lingui/react/macro';
import {useCallback, useEffect, useRef, useState} from 'react';

/** What happened in the project, newest first, a page at a time (project.settings). */
export function ActivityTab({slug}: {slug: string}) {
	const {i18n} = useLingui();
	const [entries, setEntries] = useState<Array<ActivityEntry> | null>(null);
	const [more, setMore] = useState(false);
	const [failure, setFailure] = useState<ForgeFailure | null>(null);
	const [loadingMore, setLoadingMore] = useState(false);
	const [moreError, setMoreError] = useState<string | null>(null);
	const mounted = useRef(true);
	useEffect(
		() => () => {
			mounted.current = false;
		},
		[],
	);
	const loadFirst = useCallback(async () => {
		setFailure(null);
		try {
			const page = await fetchActivity(slug, null);
			if (!mounted.current) return;
			setEntries(page);
			setMore(page.length >= ACTIVITY_PAGE_SIZE);
		} catch (error) {
			if (mounted.current) setFailure(forgeFailureOf(error));
		}
	}, [slug]);
	useEffect(() => {
		void loadFirst();
	}, [loadFirst]);
	const loadMore = async () => {
		if (!entries) return;
		setLoadingMore(true);
		setMoreError(null);
		try {
			const page = await fetchActivity(slug, nextActivityCursor(entries));
			if (!mounted.current) return;
			setEntries([...entries, ...page]);
			setMore(page.length >= ACTIVITY_PAGE_SIZE);
		} catch (error) {
			if (mounted.current) setMoreError(failureText(i18n, forgeFailureOf(error), PROJECT_TEXT.failed));
		} finally {
			if (mounted.current) setLoadingMore(false);
		}
	};
	if (!entries) {
		return failure ? (
			<ForgeError
				title={ACTIVITY_TEXT.loadFailed}
				failure={failure}
				onRetry={() => void loadFirst()}
				data-flx="forge.projects.settings.activity-tab.forge-error"
			/>
		) : (
			<ForgeLoading label={ACTIVITY_TEXT.loading} data-flx="forge.projects.settings.activity-tab.forge-loading" />
		);
	}
	return (
		<div className={styles.tab} data-flx="forge.projects.settings.activity-tab.tab">
			<SettingsSection
				title={i18n._(SETTINGS_TAB_TEXT.activity)}
				intro={i18n._(ACTIVITY_TEXT.intro)}
				data-flx="forge.projects.settings.activity-tab.settings-section"
			>
				{entries.length === 0 ? (
					<p className={styles.muted} data-flx="forge.projects.settings.activity-tab.muted">
						{i18n._(ACTIVITY_TEXT.empty)}
					</p>
				) : (
					<ul className={styles.list} data-flx="forge.projects.settings.activity-tab.list">
						{entries.map((entry) => (
							<li
								key={entry.id}
								className={styles.activityRow}
								data-flx="forge.projects.settings.activity-tab.activity-row"
							>
								<PersonLabel person={entry.actor} data-flx="forge.projects.settings.activity-tab.person-label" />
								<span className={styles.grow} data-flx="forge.projects.settings.activity-tab.grow">
									<code className={styles.action} data-flx="forge.projects.settings.activity-tab.action">
										{entry.action}
									</code>{' '}
									<bdi data-flx="forge.projects.settings.activity-tab.bdi">{entry.target}</bdi>
								</span>
								<time
									className={styles.muted}
									dateTime={entry.at}
									data-flx="forge.projects.settings.activity-tab.muted--2"
								>
									{formatWhen(entry.at)}
								</time>
							</li>
						))}
					</ul>
				)}
				<ErrorText error={moreError} data-flx="forge.projects.settings.activity-tab.error-text" />
				{more && (
					<div className={styles.actions} data-flx="forge.projects.settings.activity-tab.actions">
						<Button
							variant="secondary"
							small
							submitting={loadingMore}
							onClick={() => void loadMore()}
							data-flx="forge.projects.settings.activity-tab.button"
						>
							{i18n._(ACTIVITY_TEXT.loadMore)}
						</Button>
					</div>
				)}
			</SettingsSection>
		</div>
	);
}
