// SPDX-License-Identifier: AGPL-3.0-or-later

import {failureText} from '@app/features/forge/board/BoardText';
import {forgeFailureOf, linkProjectServer, unlinkProjectServer} from '@app/features/forge/projects/ProjectCommands';
import {can} from '@app/features/forge/projects/ProjectHelpers';
import {linkableGuilds} from '@app/features/forge/projects/ProjectPlace';
import ProjectStore from '@app/features/forge/projects/ProjectStore';
import {PROJECT_TEXT} from '@app/features/forge/projects/ProjectText';
import type {ProjectDetail} from '@app/features/forge/projects/ProjectTypes';
import styles from '@app/features/forge/projects/settings/Settings.module.css';
import {
	ConfirmButton,
	ErrorText,
	SettingsSection,
	useAction,
} from '@app/features/forge/projects/settings/SettingsParts';
import {SERVER_SETTINGS_TEXT} from '@app/features/forge/projects/settings/SettingsText';
import * as GuildCommands from '@app/features/guild/commands/GuildCommands';
import {handleGuildCreationError} from '@app/features/guild/components/modals/add_guild_modal/shared';
import {GuildIcon} from '@app/features/guild/components/popouts/GuildIcon';
import type {Guild} from '@app/features/guild/models/Guild';
import Guilds from '@app/features/guild/state/Guilds';
import {CANCEL_DESCRIPTOR} from '@app/features/i18n/utils/CommonMessageDescriptors';
import * as NavigationCommands from '@app/features/navigation/commands/NavigationCommands';
import Permission from '@app/features/permissions/state/Permission';
import {formatPermissionLabel} from '@app/features/permissions/utils/PermissionUtils';
import {Button} from '@app/features/ui/button/Button';
import {Combobox, type ComboboxOption} from '@app/features/ui/components/form/FormCombobox';
import Users from '@app/features/user/state/Users';
import {canPerform} from '@app/features/user/utils/AccountGates';
import {TierGatedActions} from '@fluxer/constants/src/AccountTierConstants';
import {Permissions} from '@fluxer/constants/src/ChannelConstants';
import {useLingui} from '@lingui/react/macro';
import {observer} from 'mobx-react-lite';
import {useState} from 'react';

/** Whether the person may link a project to this server: they own it, or hold Manage Server or Administrator there. */
function managesGuild(guild: Guild): boolean {
	return (
		guild.isOwner(Users.currentUserId) ||
		Permission.can(Permissions.MANAGE_GUILD, guild) ||
		Permission.can(Permissions.ADMINISTRATOR, guild)
	);
}

interface ServerOption extends ComboboxOption<string> {
	guild: Guild;
}

function ServerLabel({guild, size}: {guild: Guild; size: number}) {
	return (
		<span className={styles.server} data-flx="forge.projects.settings.server-section.server-label.server">
			<GuildIcon
				id={guild.id}
				name={guild.name}
				icon={guild.icon}
				sizePx={size}
				data-flx="forge.projects.settings.server-section.server-label.guild-icon"
			/>
			<bdi className={styles.serverName} data-flx="forge.projects.settings.server-section.server-label.server-name">
				{guild.name}
			</bdi>
		</span>
	);
}

/**
 * General settings: the Forge HUB server whose sidebar shows this project's board and docs. Everyone in the project
 * sees it; with project.settings, they link it to a server they manage (or a new one) or unlink it.
 */
export const ServerSection = observer(function ServerSection({detail}: {detail: ProjectDetail}) {
	const {i18n} = useLingui();
	const {busy, error, setError, run} = useAction();
	const [picked, setPicked] = useState('');
	const [confirmingCreate, setConfirmingCreate] = useState(false);
	const {slug, name, guild_id: linkedId} = detail.project;
	const editable = can(detail.project.my_permissions, 'project.settings');
	const linked = linkedId ? Guilds.getGuild(linkedId) : undefined;
	const options: Array<ServerOption> = linkableGuilds(Guilds.getGuilds(), managesGuild, linkedId).map((guild) => ({
		value: guild.id,
		label: guild.name,
		guild,
	}));
	const permissionNames = {
		manage: formatPermissionLabel(i18n, Permissions.MANAGE_GUILD),
		admin: formatPermissionLabel(i18n, Permissions.ADMINISTRATOR),
	};
	const canCreate = canPerform(Users.currentUser, TierGatedActions.GUILD_CREATE).allowed;

	const link = (guildId: string) =>
		run('link', async () => {
			ProjectStore.apply(await linkProjectServer(slug, guildId));
			setPicked('');
		});
	const unlink = () =>
		run('unlink', async () => {
			ProjectStore.apply(await unlinkProjectServer(slug));
		});
	const createAndLink = () => {
		setConfirmingCreate(false);
		void run('create', async () => {
			let created: {id: string; name: string};
			try {
				created = await GuildCommands.create({name});
			} catch (failure) {
				try {
					// Opens the account-limit or claim-account dialog when that is why; rethrows.
					handleGuildCreationError(failure);
				} catch (handled) {
					// An AbortError: the dialog it opened already said why.
					if (!(handled instanceof DOMException && handled.name === 'AbortError')) {
						setError(failureText(i18n, forgeFailureOf(handled), SERVER_SETTINGS_TEXT.createFailed));
					}
				}
				return;
			}
			// The server exists now. If the link is refused, say so: the new server is in the picker for another try.
			try {
				ProjectStore.apply(await linkProjectServer(slug, created.id));
			} catch (failure) {
				setError(
					i18n._(SERVER_SETTINGS_TEXT.createdNotLinked, {
						name: created.name,
						reason: failureText(i18n, forgeFailureOf(failure), PROJECT_TEXT.failed),
					}),
				);
			}
		});
	};

	return (
		<SettingsSection
			title={i18n._(SERVER_SETTINGS_TEXT.title)}
			intro={i18n._(SERVER_SETTINGS_TEXT.intro)}
			data-flx="forge.projects.settings.server-section.settings-section"
		>
			{linkedId ? (
				<ul className={styles.list} data-flx="forge.projects.settings.server-section.list">
					<li className={styles.listRow} data-flx="forge.projects.settings.server-section.list-row">
						<div className={styles.grow} data-flx="forge.projects.settings.server-section.grow">
							{linked ? (
								<ServerLabel guild={linked} size={32} data-flx="forge.projects.settings.server-section.server-label" />
							) : (
								<span className={styles.muted} data-flx="forge.projects.settings.server-section.muted">
									{i18n._(SERVER_SETTINGS_TEXT.unknownServer)}
								</span>
							)}
						</div>
						<div className={styles.rowButtons} data-flx="forge.projects.settings.server-section.row-buttons">
							{linked && (
								<Button
									variant="secondary"
									small
									onClick={() => NavigationCommands.selectGuild(linked.id)}
									data-flx="forge.projects.settings.server-section.button.select-guild"
								>
									{i18n._(SERVER_SETTINGS_TEXT.open)}
								</Button>
							)}
							{editable && (
								<ConfirmButton
									label={i18n._(SERVER_SETTINGS_TEXT.unlink)}
									question={i18n._(SERVER_SETTINGS_TEXT.unlinkQuestion)}
									busy={busy === 'unlink'}
									disabled={busy != null}
									onConfirm={() => void unlink()}
									data-flx="forge.projects.settings.server-section.confirm-button.unlink"
								/>
							)}
						</div>
					</li>
				</ul>
			) : (
				<p className={styles.muted} data-flx="forge.projects.settings.server-section.muted--2">
					{i18n._(SERVER_SETTINGS_TEXT.notLinked)}
				</p>
			)}
			{editable &&
				(options.length > 0 ? (
					<form
						className={styles.inlineForm}
						onSubmit={(event) => {
							event.preventDefault();
							if (picked) void link(picked);
						}}
						data-flx="forge.projects.settings.server-section.inline-form.link"
					>
						<div className={styles.picker} data-flx="forge.projects.settings.server-section.picker">
							<Combobox<string, ServerOption>
								label={i18n._(linkedId ? SERVER_SETTINGS_TEXT.moveHeading : SERVER_SETTINGS_TEXT.linkHeading)}
								description={i18n._(SERVER_SETTINGS_TEXT.whoCanLink, permissionNames)}
								value={picked}
								options={options}
								onChange={(value) => setPicked(String(value ?? ''))}
								placeholder={i18n._(SERVER_SETTINGS_TEXT.pick)}
								isSearchable
								disabled={busy != null}
								renderOption={(option) => (
									<ServerLabel
										guild={option.guild}
										size={20}
										data-flx="forge.projects.settings.server-section.server-label--option"
									/>
								)}
								data-flx="forge.projects.settings.server-section.combobox.set-picked"
							/>
						</div>
						<Button
							variant="primary"
							type="submit"
							disabled={!picked || (busy != null && busy !== 'link')}
							submitting={busy === 'link'}
							data-flx="forge.projects.settings.server-section.button.submit"
						>
							{i18n._(SERVER_SETTINGS_TEXT.link)}
						</Button>
					</form>
				) : (
					<p className={styles.muted} data-flx="forge.projects.settings.server-section.muted--3">
						{i18n._(SERVER_SETTINGS_TEXT.noServers, permissionNames)}
					</p>
				))}
			{editable && canCreate && !confirmingCreate && (
				<div className={styles.actions} data-flx="forge.projects.settings.server-section.actions">
					<Button
						variant="secondary"
						small
						disabled={busy != null}
						submitting={busy === 'create'}
						onClick={() => setConfirmingCreate(true)}
						data-flx="forge.projects.settings.server-section.button.set-confirming-create"
					>
						{i18n._(SERVER_SETTINGS_TEXT.create)}
					</Button>
				</div>
			)}
			{editable && canCreate && confirmingCreate && (
				<div className={styles.createPanel} data-flx="forge.projects.settings.server-section.create-panel">
					<p className={styles.panelText} data-flx="forge.projects.settings.server-section.panel-text">
						{i18n._(SERVER_SETTINGS_TEXT.createExplain, {name})}
					</p>
					<div className={styles.actions} data-flx="forge.projects.settings.server-section.actions--2">
						<Button
							variant="primary"
							small
							onClick={createAndLink}
							data-flx="forge.projects.settings.server-section.button.create-and-link"
						>
							{i18n._(SERVER_SETTINGS_TEXT.createConfirm)}
						</Button>
						<Button
							variant="ghost"
							small
							onClick={() => setConfirmingCreate(false)}
							data-flx="forge.projects.settings.server-section.button.set-confirming-create--2"
						>
							{i18n._(CANCEL_DESCRIPTOR)}
						</Button>
					</div>
				</div>
			)}
			<ErrorText error={error} data-flx="forge.projects.settings.server-section.error-text" />
		</SettingsSection>
	);
});
