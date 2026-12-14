// SPDX-License-Identifier: AGPL-3.0-or-later

import channelItemStyles from '@app/features/app/components/layout/ChannelItem.module.css';
import {ChannelItemContent} from '@app/features/app/components/layout/ChannelItemContent';
import listStyles from '@app/features/app/components/layout/ChannelListContent.module.css';
import {GenericChannelItem} from '@app/features/app/components/layout/GenericChannelItem';
import {openProjectSection} from '@app/features/forge/components/ForgeNavigation';
import {DOCS_TEXT} from '@app/features/forge/docs/DocsText';
import {
	FORGE_PLACE,
	type GuildProjectRoute,
	guildProjectRouteOf,
	guildProjectsOf,
	type ProjectPlace,
} from '@app/features/forge/projects/ProjectPlace';
import ProjectsStore from '@app/features/forge/projects/ProjectsStore';
import {GUILD_PROJECT_TEXT, PROJECT_TEXT} from '@app/features/forge/projects/ProjectText';
import {useLocation} from '@app/features/platform/components/router/RouterReact';
import {remFromPx} from '@app/features/theme/layout/RemFromPx';
import MobileLayout from '@app/features/ui/state/MobileLayout';
import {useLingui} from '@lingui/react/macro';
import {CaretDownIcon, FilesIcon, type Icon, KanbanIcon} from '@phosphor-icons/react';
import {clsx} from 'clsx';
import {observable, runInAction} from 'mobx';
import {observer} from 'mobx-react-lite';
import {Fragment, useEffect} from 'react';

/** Projects folded in a server's sidebar, as guildId:projectId; for the session, like a category folded by hand. */
const folded = observable.set<string>();

function toggleFolded(key: string): void {
	runInAction(() => {
		if (folded.has(key)) folded.delete(key);
		else folded.add(key);
	});
}

function ProjectHeadingRow({name, isFolded, onToggle}: {name: string; isFolded: boolean; onToggle: () => void}) {
	const {i18n} = useLingui();
	return (
		<GenericChannelItem
			containerClassName={channelItemStyles.container}
			className={clsx(channelItemStyles.channelItem, channelItemStyles.channelItemCategory)}
			aria-label={i18n._(GUILD_PROJECT_TEXT.project, {name})}
			aria-expanded={!isFolded}
			onClick={onToggle}
			data-flx="forge.guild-projects-block.project-heading-row.generic-channel-item.toggle"
		>
			<ChannelItemContent
				isCategory
				name={name}
				actions={
					<CaretDownIcon
						weight="bold"
						className={channelItemStyles.categoryIcon}
						style={{transform: `rotate(${isFolded ? -90 : 0}deg)`}}
						aria-hidden="true"
						data-flx="forge.guild-projects-block.project-heading-row.caret-down-icon"
					/>
				}
				data-flx="forge.guild-projects-block.project-heading-row.channel-item-content"
			/>
		</GenericChannelItem>
	);
}

function ProjectViewRow({
	icon: RowIcon,
	name,
	label,
	selected,
	onActivate,
}: {
	icon: Icon;
	name: string;
	label: string;
	selected: boolean;
	onActivate: () => void;
}) {
	return (
		<GenericChannelItem
			containerClassName={channelItemStyles.container}
			className={clsx(
				channelItemStyles.channelItem,
				channelItemStyles.channelItemRegular,
				selected && channelItemStyles.channelItemSelected,
				!selected && channelItemStyles.channelItemHoverable,
			)}
			isSelected={selected}
			aria-label={label}
			aria-current={selected ? 'page' : undefined}
			onClick={onActivate}
			data-flx="forge.guild-projects-block.project-view-row.generic-channel-item.activate"
		>
			<ChannelItemContent
				icon={
					<RowIcon
						size={remFromPx(20)}
						weight="fill"
						className={clsx(
							channelItemStyles.channelItemIcon,
							selected ? channelItemStyles.channelItemIconSelected : channelItemStyles.channelItemIconUnselected,
						)}
						data-flx="forge.guild-projects-block.project-view-row.row-icon"
					/>
				}
				name={name}
				data-flx="forge.guild-projects-block.project-view-row.channel-item-content"
			/>
		</GenericChannelItem>
	);
}

function selectedSection(route: GuildProjectRoute | null, guildId: string, slug: string): 'board' | 'docs' | null {
	return route && route.guildId === guildId && route.slug === slug ? route.section.kind : null;
}

/**
 * Above a server's channels: each project linked to the server that the person can see, with its Board and Docs.
 * Nothing at all for people outside those projects, when no project is linked, or when the instance has no projects.
 */
export const GuildProjectsBlock = observer(function GuildProjectsBlock({guildId}: {guildId: string}) {
	const {i18n} = useLingui();
	const location = useLocation();
	useEffect(() => ProjectsStore.watchInBackground(), []);
	if (ProjectsStore.state !== 'ready') return null;
	const entries = guildProjectsOf(ProjectsStore.projects, guildId);
	if (entries.length === 0) return null;
	const route = guildProjectRouteOf(location.pathname);
	// On a phone a server's layout shows only its channels: the board and docs open on the Forge tab there.
	const place: ProjectPlace = MobileLayout.enabled ? FORGE_PLACE : {kind: 'guild', guildId};
	return (
		<>
			<div
				className={listStyles.membersSection}
				role="group"
				aria-label={i18n._(GUILD_PROJECT_TEXT.heading)}
				data-flx="forge.guild-projects-block.members-section"
			>
				{entries.map(({project, board, docs}) => {
					const key = `${guildId}:${project.id}`;
					const isFolded = folded.has(key);
					const selected = selectedSection(route, guildId, project.slug);
					return (
						<Fragment key={project.id}>
							<ProjectHeadingRow
								name={project.name}
								isFolded={isFolded}
								onToggle={() => toggleFolded(key)}
								data-flx="forge.guild-projects-block.project-heading-row"
							/>
							{board && (!isFolded || selected === 'board') && (
								<ProjectViewRow
									icon={KanbanIcon}
									name={i18n._(PROJECT_TEXT.board)}
									label={i18n._(GUILD_PROJECT_TEXT.board, {name: project.name})}
									selected={selected === 'board'}
									onActivate={() => openProjectSection(project.slug, {kind: 'board'}, 'push', place)}
									data-flx="forge.guild-projects-block.project-view-row.board"
								/>
							)}
							{docs && (!isFolded || selected === 'docs') && (
								<ProjectViewRow
									icon={FilesIcon}
									name={i18n._(DOCS_TEXT.tab)}
									label={i18n._(GUILD_PROJECT_TEXT.docs, {name: project.name})}
									selected={selected === 'docs'}
									onActivate={() => openProjectSection(project.slug, {kind: 'docs', page: null}, 'push', place)}
									data-flx="forge.guild-projects-block.project-view-row.docs"
								/>
							)}
						</Fragment>
					);
				})}
			</div>
			<div className={listStyles.membersSeparator} data-flx="forge.guild-projects-block.members-separator" />
		</>
	);
});
