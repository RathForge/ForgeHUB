// SPDX-License-Identifier: AGPL-3.0-or-later

import {failureText} from '@app/features/forge/board/BoardText';
import {openProject} from '@app/features/forge/components/ForgeNavigation';
import {
	acceptInvite,
	type ForgeFailure,
	fetchInvitePreview,
	forgeFailureOf,
} from '@app/features/forge/projects/ProjectCommands';
import {ColorDot, ErrorLine, ForgeError, ForgeLoading, RoleChip} from '@app/features/forge/projects/ProjectParts';
import styles from '@app/features/forge/projects/Projects.module.css';
import ProjectsStore from '@app/features/forge/projects/ProjectsStore';
import {JOIN_TEXT, PROJECT_TEXT} from '@app/features/forge/projects/ProjectText';
import type {InvitePreview} from '@app/features/forge/projects/ProjectTypes';
import {Button} from '@app/features/ui/button/Button';
import {useLingui} from '@lingui/react/macro';
import {observer} from 'mobx-react-lite';
import {useCallback, useEffect, useRef, useState} from 'react';

/** /channels/@forge/join/:code: what an invite gives, and Join. */
export const JoinPage = observer(function JoinPage({code}: {code: string}) {
	const {i18n} = useLingui();
	const [preview, setPreview] = useState<InvitePreview | null>(null);
	const [failure, setFailure] = useState<ForgeFailure | null>(null);
	const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
	const [joining, setJoining] = useState(false);
	const [joinError, setJoinError] = useState<string | null>(null);
	const mounted = useRef(true);
	useEffect(
		() => () => {
			mounted.current = false;
		},
		[],
	);
	const load = useCallback(async () => {
		setState('loading');
		try {
			const loaded = await fetchInvitePreview(code);
			if (!mounted.current) return;
			setPreview(loaded);
			setState('ready');
		} catch (error) {
			if (!mounted.current) return;
			setFailure(forgeFailureOf(error));
			setState('error');
		}
	}, [code]);
	useEffect(() => {
		void load();
	}, [load]);

	if (state === 'loading')
		return <ForgeLoading label={JOIN_TEXT.loading} data-flx="forge.projects.join-page.forge-loading" />;
	if (state === 'error' || !preview) {
		return (
			<ForgeError
				title={JOIN_TEXT.failedTitle}
				failure={failure}
				fallback={JOIN_TEXT.failedBody}
				onRetry={() => void load()}
				data-flx="forge.projects.join-page.forge-error"
			/>
		);
	}
	const {project, roles} = preview;
	const join = async () => {
		setJoining(true);
		setJoinError(null);
		try {
			const joined = await acceptInvite(code);
			ProjectsStore.upsert(joined);
			openProject(joined.slug, 'replace');
		} catch (error) {
			if (!mounted.current) return;
			setJoinError(failureText(i18n, forgeFailureOf(error), PROJECT_TEXT.failed));
			setJoining(false);
		}
	};
	return (
		<div className={styles.status} data-flx="forge.projects.join-page.status">
			<div
				className={styles.joinCard}
				style={{borderTopColor: project.color}}
				data-flx="forge.projects.join-page.join-card"
			>
				<h2 className={styles.projectTitle} data-flx="forge.projects.join-page.project-title">
					<ColorDot color={project.color} data-flx="forge.projects.join-page.color-dot" />
					<bdi data-flx="forge.projects.join-page.bdi">{i18n._(JOIN_TEXT.title, {name: project.name})}</bdi>
					<span className={styles.key} data-flx="forge.projects.join-page.key">
						{project.key}
					</span>
				</h2>
				{preview.already_member ? (
					<>
						<p className={styles.statusBody} data-flx="forge.projects.join-page.status-body">
							{i18n._(JOIN_TEXT.alreadyMember)}
						</p>
						<Button
							variant="primary"
							onClick={() => openProject(project.slug, 'replace')}
							data-flx="forge.projects.join-page.button.open-project"
						>
							{i18n._(JOIN_TEXT.open)}
						</Button>
					</>
				) : (
					<>
						<p className={styles.statusBody} data-flx="forge.projects.join-page.status-body--2">
							{i18n._(roles.length ? JOIN_TEXT.body : JOIN_TEXT.bodyNoRoles)}
						</p>
						{roles.length > 0 && (
							<div className={styles.chips} data-flx="forge.projects.join-page.chips">
								{roles.map((role) => (
									<RoleChip
										key={role.id}
										name={role.name}
										color={role.color}
										data-flx="forge.projects.join-page.role-chip"
									/>
								))}
							</div>
						)}
						<Button
							variant="primary"
							submitting={joining}
							onClick={() => void join()}
							data-flx="forge.projects.join-page.button"
						>
							{i18n._(JOIN_TEXT.accept)}
						</Button>
						{joinError && <ErrorLine data-flx="forge.projects.join-page.error-line">{joinError}</ErrorLine>}
					</>
				)}
			</div>
		</div>
	);
});
