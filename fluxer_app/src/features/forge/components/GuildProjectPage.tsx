// SPDX-License-Identifier: AGPL-3.0-or-later

import forgeStyles from '@app/features/forge/components/ForgePage.module.css';
import {ProjectPage} from '@app/features/forge/projects/ProjectPage';
import {ForgeError, ForgeLoading} from '@app/features/forge/projects/ProjectParts';
import {type GuildProjectRoute, guildProjectShown} from '@app/features/forge/projects/ProjectPlace';
import styles from '@app/features/forge/projects/Projects.module.css';
import ProjectsStore from '@app/features/forge/projects/ProjectsStore';
import {GUILD_PROJECT_TEXT, HOME_TEXT} from '@app/features/forge/projects/ProjectText';
import Guilds from '@app/features/guild/state/Guilds';
import * as NavigationCommands from '@app/features/navigation/commands/NavigationCommands';
import {Button} from '@app/features/ui/button/Button';
import {useFluxerDocumentTitle} from '@app/features/window/hooks/useFluxerDocumentTitle';
import {useLingui} from '@lingui/react/macro';
import {ProhibitIcon} from '@phosphor-icons/react';
import {observer} from 'mobx-react-lite';
import type React from 'react';
import {useEffect} from 'react';

function NotAvailableHere({guildId}: {guildId: string}) {
	const {i18n} = useLingui();
	return (
		<div className={styles.status} role="alert" data-flx="forge.guild-project-page.not-available-here.status">
			<ProhibitIcon
				size={40}
				weight="duotone"
				aria-hidden
				data-flx="forge.guild-project-page.not-available-here.prohibit-icon"
			/>
			<h2 className={styles.statusTitle} data-flx="forge.guild-project-page.not-available-here.status-title">
				{i18n._(GUILD_PROJECT_TEXT.unavailableTitle)}
			</h2>
			<p className={styles.statusBody} data-flx="forge.guild-project-page.not-available-here.status-body">
				{i18n._(GUILD_PROJECT_TEXT.unavailableBody)}
			</p>
			<Button
				variant="primary"
				onClick={() => NavigationCommands.selectGuild(guildId)}
				data-flx="forge.guild-project-page.not-available-here.button.select-guild"
			>
				{i18n._(GUILD_PROJECT_TEXT.backToServer)}
			</Button>
		</div>
	);
}

/**
 * A project's board or docs inside a server's layout (its channel sidebar stays on the left):
 * /channels/:guildId/projects/:slug and /channels/:guildId/projects/:slug/docs[/:page]. Only for a project linked to
 * this server that the person can see; the links inside stay in the server (ForgeNavigation reads the address).
 */
export const GuildProjectPage = observer(function GuildProjectPage({guildId, slug, section}: GuildProjectRoute) {
	useEffect(() => ProjectsStore.watchInBackground(), []);
	const project = ProjectsStore.summary(slug);
	const shown = ProjectsStore.state === 'ready' && guildProjectShown(ProjectsStore.projects, guildId, slug, section);
	useFluxerDocumentTitle(shown ? [project?.name, Guilds.getGuild(guildId)?.name] : Guilds.getGuild(guildId)?.name);
	let body: React.ReactNode;
	if (ProjectsStore.state === 'idle' || ProjectsStore.state === 'loading') {
		body = <ForgeLoading label={HOME_TEXT.loading} data-flx="forge.guild-project-page.forge-loading" />;
	} else if (ProjectsStore.state === 'error' && !ProjectsStore.unavailable) {
		body = (
			<ForgeError
				title={HOME_TEXT.loadFailed}
				failure={ProjectsStore.failure}
				onRetry={() => void ProjectsStore.refresh()}
				data-flx="forge.guild-project-page.forge-error"
			/>
		);
	} else if (!shown) {
		body = <NotAvailableHere guildId={guildId} data-flx="forge.guild-project-page.not-available-here" />;
	} else {
		body = <ProjectPage slug={slug} section={section} data-flx="forge.guild-project-page.project-page" />;
	}
	return (
		<div className={forgeStyles.column} data-flx="forge.guild-project-page.column">
			{body}
		</div>
	);
});
