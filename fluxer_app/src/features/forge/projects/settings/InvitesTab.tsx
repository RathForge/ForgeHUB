// SPDX-License-Identifier: AGPL-3.0-or-later

import {
	createInvite,
	type ForgeFailure,
	fetchInvites,
	forgeFailureOf,
	revokeInvite,
} from '@app/features/forge/projects/ProjectCommands';
import {inviteLink, parseOptionalCount} from '@app/features/forge/projects/ProjectHelpers';
import {ForgeError, ForgeLoading, formatWhen, nameOf, RoleChip} from '@app/features/forge/projects/ProjectParts';
import type {Invite, ProjectDetail} from '@app/features/forge/projects/ProjectTypes';
import styles from '@app/features/forge/projects/settings/Settings.module.css';
import {
	ConfirmButton,
	ErrorText,
	SettingsSection,
	useAction,
} from '@app/features/forge/projects/settings/SettingsParts';
import {INVITES_TEXT} from '@app/features/forge/projects/settings/SettingsText';
import {Button} from '@app/features/ui/button/Button';
import * as TextCopyCommands from '@app/features/ui/commands/TextCopyCommands';
import {Input} from '@app/features/ui/components/form/FormInput';
import {useLingui} from '@lingui/react/macro';
import {CopyIcon} from '@phosphor-icons/react';
import {clsx} from 'clsx';
import {observer} from 'mobx-react-lite';
import type React from 'react';
import {useCallback, useEffect, useRef, useState} from 'react';

const MAX_USES = 1000;
const MAX_DAYS = 365;

function NewInviteForm({detail, onCreated}: {detail: ProjectDetail; onCreated: (invite: Invite) => void}) {
	const {i18n} = useLingui();
	const roles = [...detail.roles].sort((a, b) => a.position - b.position);
	const [chosen, setChosen] = useState<Array<string>>([]);
	const [maxUses, setMaxUses] = useState('');
	const [days, setDays] = useState('7');
	const {busy, error, setError, run} = useAction();
	const submit = async (event: React.FormEvent) => {
		event.preventDefault();
		if (chosen.length === 0) return setError(i18n._(INVITES_TEXT.rolesMissing));
		const uses = parseOptionalCount(maxUses, MAX_USES);
		if (uses === undefined) return setError(i18n._(INVITES_TEXT.numberInvalid, {max: MAX_USES}));
		const expires = parseOptionalCount(days, MAX_DAYS);
		if (expires === undefined) return setError(i18n._(INVITES_TEXT.numberInvalid, {max: MAX_DAYS}));
		const ordered = roles.map((role) => role.id).filter((id) => chosen.includes(id));
		await run('create', async () => {
			onCreated(await createInvite(detail.project.slug, {roles: ordered, max_uses: uses, expires_in_days: expires}));
			setChosen([]);
		});
	};
	return (
		<form
			className={styles.inviteForm}
			onSubmit={submit}
			noValidate
			data-flx="forge.projects.settings.invites-tab.new-invite-form.invite-form.submit"
		>
			<fieldset
				className={styles.permissionGroup}
				data-flx="forge.projects.settings.invites-tab.new-invite-form.permission-group"
			>
				<legend
					className={styles.groupLegend}
					data-flx="forge.projects.settings.invites-tab.new-invite-form.group-legend"
				>
					{i18n._(INVITES_TEXT.roles)}
				</legend>
				<div className={styles.chips} data-flx="forge.projects.settings.invites-tab.new-invite-form.chips">
					{roles.map((role) => {
						const selected = chosen.includes(role.id);
						return (
							<button
								key={role.id}
								type="button"
								className={clsx(styles.toggle, selected && styles.toggleSelected)}
								aria-pressed={selected}
								onClick={() =>
									setChosen((list) => (selected ? list.filter((id) => id !== role.id) : [...list, role.id]))
								}
								data-flx="forge.projects.settings.invites-tab.new-invite-form.toggle.set-chosen.button"
							>
								<RoleChip
									name={role.name}
									color={role.color}
									data-flx="forge.projects.settings.invites-tab.new-invite-form.role-chip"
								/>
							</button>
						);
					})}
				</div>
			</fieldset>
			<div className={styles.formRow} data-flx="forge.projects.settings.invites-tab.new-invite-form.form-row">
				<Input
					label={i18n._(INVITES_TEXT.maxUses)}
					inputMode="numeric"
					value={maxUses}
					onChange={(event) => setMaxUses(event.target.value)}
					footer={
						<span className={styles.muted} data-flx="forge.projects.settings.invites-tab.new-invite-form.muted">
							{i18n._(INVITES_TEXT.maxUsesHint)}
						</span>
					}
					data-flx="forge.projects.settings.invites-tab.new-invite-form.input.set-max-uses"
				/>
				<Input
					label={i18n._(INVITES_TEXT.expiresIn)}
					inputMode="numeric"
					value={days}
					onChange={(event) => setDays(event.target.value)}
					footer={
						<span className={styles.muted} data-flx="forge.projects.settings.invites-tab.new-invite-form.muted--2">
							{i18n._(INVITES_TEXT.expiresHint)}
						</span>
					}
					data-flx="forge.projects.settings.invites-tab.new-invite-form.input.set-days"
				/>
			</div>
			<ErrorText error={error} data-flx="forge.projects.settings.invites-tab.new-invite-form.error-text" />
			<div className={styles.actions} data-flx="forge.projects.settings.invites-tab.new-invite-form.actions">
				<Button
					variant="primary"
					small
					type="submit"
					submitting={busy === 'create'}
					data-flx="forge.projects.settings.invites-tab.new-invite-form.button.submit"
				>
					{i18n._(INVITES_TEXT.create)}
				</Button>
			</div>
		</form>
	);
}

/** Invite links (members.invite): create with roles, a use limit and an expiry; copy; revoke. */
export const InvitesTab = observer(function InvitesTab({detail}: {detail: ProjectDetail}) {
	const {i18n} = useLingui();
	const slug = detail.project.slug;
	const [invites, setInvites] = useState<Array<Invite> | null>(null);
	const [failure, setFailure] = useState<ForgeFailure | null>(null);
	const {busy, error, run} = useAction();
	const mounted = useRef(true);
	useEffect(
		() => () => {
			mounted.current = false;
		},
		[],
	);
	const load = useCallback(async () => {
		setFailure(null);
		try {
			const loaded = await fetchInvites(slug);
			if (mounted.current) setInvites(loaded);
		} catch (loadError) {
			if (mounted.current) setFailure(forgeFailureOf(loadError));
		}
	}, [slug]);
	useEffect(() => {
		void load();
	}, [load]);
	const roleById = new Map(detail.roles.map((role) => [role.id, role]));
	let list: React.ReactNode;
	if (!invites) {
		list = failure ? (
			<ForgeError
				title={INVITES_TEXT.loadFailed}
				failure={failure}
				onRetry={() => void load()}
				data-flx="forge.projects.settings.invites-tab.forge-error"
			/>
		) : (
			<ForgeLoading label={INVITES_TEXT.loading} data-flx="forge.projects.settings.invites-tab.forge-loading" />
		);
	} else if (invites.length === 0) {
		list = (
			<p className={styles.muted} data-flx="forge.projects.settings.invites-tab.muted">
				{i18n._(INVITES_TEXT.empty)}
			</p>
		);
	} else {
		list = (
			<ul className={styles.list} data-flx="forge.projects.settings.invites-tab.list">
				{invites.map((invite) => {
					const link = inviteLink(window.location.origin, invite.code);
					return (
						<li key={invite.code} className={styles.listRow} data-flx="forge.projects.settings.invites-tab.list-row">
							<div className={styles.grow} data-flx="forge.projects.settings.invites-tab.grow">
								<code className={styles.link} data-flx="forge.projects.settings.invites-tab.link">
									{link}
								</code>
								<div className={styles.chips} data-flx="forge.projects.settings.invites-tab.chips">
									{invite.roles.map((id) => {
										const role = roleById.get(id);
										return role ? (
											<RoleChip
												key={id}
												name={role.name}
												color={role.color}
												data-flx="forge.projects.settings.invites-tab.role-chip"
											/>
										) : null;
									})}
								</div>
								<p className={styles.rowDetail} data-flx="forge.projects.settings.invites-tab.row-detail">
									{[
										invite.max_uses == null
											? i18n._(INVITES_TEXT.uses, {uses: invite.uses})
											: i18n._(INVITES_TEXT.usesOf, {uses: invite.uses, max: invite.max_uses}),
										invite.expires_at
											? i18n._(INVITES_TEXT.expires, {date: formatWhen(invite.expires_at)})
											: i18n._(INVITES_TEXT.neverExpires),
										i18n._(INVITES_TEXT.createdBy, {name: nameOf(i18n, invite.created_by)}),
									].join(' · ')}
								</p>
							</div>
							<span className={styles.rowButtons} data-flx="forge.projects.settings.invites-tab.row-buttons">
								<Button
									variant="secondary"
									small
									leftIcon={<CopyIcon size={14} data-flx="forge.projects.settings.invites-tab.copy-icon" />}
									onClick={() => void TextCopyCommands.copy(i18n, link)}
									data-flx="forge.projects.settings.invites-tab.button"
								>
									{i18n._(INVITES_TEXT.copyLink)}
								</Button>
								<ConfirmButton
									label={i18n._(INVITES_TEXT.revoke)}
									question={i18n._(INVITES_TEXT.revokeConfirm)}
									busy={busy === invite.code}
									disabled={busy !== null}
									onConfirm={() =>
										void run(invite.code, async () => {
											await revokeInvite(slug, invite.code);
											setInvites((current) => current?.filter((item) => item.code !== invite.code) ?? current);
										})
									}
									data-flx="forge.projects.settings.invites-tab.confirm-button"
								/>
							</span>
						</li>
					);
				})}
			</ul>
		);
	}
	return (
		<div className={styles.tab} data-flx="forge.projects.settings.invites-tab.tab">
			<SettingsSection
				title={i18n._(INVITES_TEXT.newInvite)}
				intro={i18n._(INVITES_TEXT.intro)}
				data-flx="forge.projects.settings.invites-tab.settings-section"
			>
				<NewInviteForm
					detail={detail}
					onCreated={(invite) => setInvites((current) => [invite, ...(current ?? [])])}
					data-flx="forge.projects.settings.invites-tab.new-invite-form"
				/>
			</SettingsSection>
			<SettingsSection
				title={i18n._(INVITES_TEXT.list)}
				data-flx="forge.projects.settings.invites-tab.settings-section--2"
			>
				{list}
				<ErrorText error={error} data-flx="forge.projects.settings.invites-tab.error-text" />
			</SettingsSection>
		</div>
	);
});
