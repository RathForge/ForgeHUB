// SPDX-License-Identifier: AGPL-3.0-or-later

import * as Modal from '@app/features/app/components/dialogs/Modal';
import {failureText} from '@app/features/forge/board/BoardText';
import styles from '@app/features/forge/projects/McpConnectModal.module.css';
import {
	createMcpKey,
	deleteMcpKey,
	fetchMcpKey,
	forgeFailureOf,
	isSudoCancelled,
	type McpKeyStatus,
} from '@app/features/forge/projects/ProjectCommands';
import {claudeCodeCommand, codexConfig} from '@app/features/forge/projects/ProjectHelpers';
import {MCP_TEXT} from '@app/features/forge/projects/ProjectText';
import {CLOSE_DESCRIPTOR} from '@app/features/i18n/utils/CommonMessageDescriptors';
import {Button} from '@app/features/ui/button/Button';
import * as ModalCommands from '@app/features/ui/commands/ModalCommands';
import {modal} from '@app/features/ui/commands/ModalCommands';
import * as TextCopyCommands from '@app/features/ui/commands/TextCopyCommands';
import {Spinner} from '@app/features/ui/components/Spinner';
import {getFormattingLocale} from '@app/features/user/utils/LocaleUtils';
import {useLingui} from '@lingui/react/macro';
import {CopyIcon, KeyIcon, TrashIcon} from '@phosphor-icons/react';
import {observer} from 'mobx-react-lite';
import {useCallback, useEffect, useRef, useState} from 'react';

const KEY_PLACEHOLDER = 'YOUR_KEY';

function CopyBlock({label, value}: {label: string; value: string}) {
	const {i18n} = useLingui();
	return (
		<div className={styles.block} data-flx="forge.projects.mcp-connect-modal.copy-block.block">
			<div className={styles.blockHeader} data-flx="forge.projects.mcp-connect-modal.copy-block.block-header">
				<span className={styles.blockLabel} data-flx="forge.projects.mcp-connect-modal.copy-block.block-label">
					{label}
				</span>
				<Button
					variant="secondary"
					small
					leftIcon={<CopyIcon size={14} data-flx="forge.projects.mcp-connect-modal.copy-block.copy-icon" />}
					onClick={() => void TextCopyCommands.copy(i18n, value)}
					data-flx="forge.board.mcp-connect-modal.copy-block.button"
				>
					{i18n._(MCP_TEXT.copy)}
				</Button>
			</div>
			<pre className={styles.code} data-flx="forge.projects.mcp-connect-modal.copy-block.code">
				<code data-flx="forge.projects.mcp-connect-modal.copy-block.code--2">{value}</code>
			</pre>
		</div>
	);
}

const McpConnectModal = observer(function McpConnectModal() {
	const {i18n} = useLingui();
	const [status, setStatus] = useState<McpKeyStatus | null>(null);
	const [newKey, setNewKey] = useState<string | null>(null);
	const [busy, setBusy] = useState<'load' | 'create' | 'remove' | null>('load');
	const [error, setError] = useState<string | null>(null);
	const mounted = useRef(true);
	useEffect(
		() => () => {
			mounted.current = false;
		},
		[],
	);

	const run = useCallback(
		async (kind: 'load' | 'create' | 'remove', work: () => Promise<void>) => {
			setBusy(kind);
			setError(null);
			try {
				await work();
			} catch (failure) {
				const details = forgeFailureOf(failure);
				if (mounted.current && !isSudoCancelled(details)) setError(failureText(i18n, details, MCP_TEXT.failed));
			} finally {
				if (mounted.current) setBusy(null);
			}
		},
		[i18n],
	);
	const load = useCallback(
		() =>
			run('load', async () => {
				const loaded = await fetchMcpKey();
				if (mounted.current) setStatus(loaded);
			}),
		[run],
	);
	useEffect(() => {
		void load();
	}, [load]);

	const create = () =>
		run('create', async () => {
			const created = await createMcpKey();
			if (!mounted.current) return;
			setNewKey(created.key);
			setStatus({exists: true, created_at: created.created_at, endpoint: created.endpoint});
		});
	const remove = () =>
		run('remove', async () => {
			await deleteMcpKey();
			if (!mounted.current) return;
			setNewKey(null);
			setStatus((current) => (current ? {...current, exists: false, created_at: null} : current));
		});

	const endpoint = status?.endpoint ?? '';
	const key = newKey ?? KEY_PLACEHOLDER;
	const createdAt = status?.created_at
		? new Intl.DateTimeFormat(getFormattingLocale(), {dateStyle: 'medium', timeStyle: 'short'}).format(
				new Date(status.created_at),
			)
		: '';
	return (
		<Modal.Root size="medium" centered data-flx="forge.projects.mcp-connect-modal.modal-root">
			<Modal.Header title={i18n._(MCP_TEXT.title)} data-flx="forge.projects.mcp-connect-modal.modal-header" />
			<Modal.Content data-flx="forge.projects.mcp-connect-modal.modal-content">
				<Modal.ContentLayout data-flx="forge.projects.mcp-connect-modal.modal-content-layout">
					<Modal.Description data-flx="forge.projects.mcp-connect-modal.modal-description">
						{i18n._(MCP_TEXT.intro)}
					</Modal.Description>
					{status === null ? (
						<div
							className={styles.loading}
							aria-busy={busy === 'load'}
							data-flx="forge.board.mcp-connect-modal.loading"
						>
							{busy === 'load' && <Spinner data-flx="forge.projects.mcp-connect-modal.spinner" />}
							<span data-flx="forge.projects.mcp-connect-modal.span">{i18n._(MCP_TEXT.loading)}</span>
						</div>
					) : (
						<>
							<p className={styles.status} data-flx="forge.projects.mcp-connect-modal.status">
								<KeyIcon size={18} weight="duotone" data-flx="forge.projects.mcp-connect-modal.key-icon" />
								<span data-flx="forge.projects.mcp-connect-modal.span--2">
									{status.exists ? i18n._(MCP_TEXT.hasKey, {date: createdAt}) : i18n._(MCP_TEXT.noKey)}
								</span>
							</p>
							<div className={styles.actions} data-flx="forge.projects.mcp-connect-modal.actions">
								<Button
									variant="primary"
									small
									submitting={busy === 'create'}
									disabled={busy !== null}
									onClick={create}
									data-flx="forge.board.mcp-connect-modal.button.create"
								>
									{i18n._(status.exists ? MCP_TEXT.replaceKey : MCP_TEXT.createKey)}
								</Button>
								{status.exists && (
									<Button
										variant="danger"
										small
										leftIcon={<TrashIcon size={14} data-flx="forge.projects.mcp-connect-modal.trash-icon" />}
										submitting={busy === 'remove'}
										disabled={busy !== null}
										onClick={remove}
										data-flx="forge.board.mcp-connect-modal.button.remove"
									>
										{i18n._(MCP_TEXT.removeKey)}
									</Button>
								)}
							</div>
							{status.exists && !newKey && (
								<p className={styles.note} data-flx="forge.projects.mcp-connect-modal.note">
									{i18n._(MCP_TEXT.replaceNote)}
								</p>
							)}
							{newKey && (
								<div className={styles.newKey} role="status" data-flx="forge.projects.mcp-connect-modal.new-key">
									<p className={styles.note} data-flx="forge.projects.mcp-connect-modal.note--2">
										{i18n._(MCP_TEXT.keyShownOnce)}
									</p>
									<CopyBlock
										label={i18n._(MCP_TEXT.key)}
										value={newKey}
										data-flx="forge.board.mcp-connect-modal.copy-block"
									/>
								</div>
							)}
							<CopyBlock
								label={i18n._(MCP_TEXT.endpoint)}
								value={endpoint}
								data-flx="forge.board.mcp-connect-modal.copy-block--2"
							/>
							<CopyBlock
								label={i18n._(MCP_TEXT.claudeCode)}
								value={claudeCodeCommand(endpoint, key)}
								data-flx="forge.board.mcp-connect-modal.copy-block--3"
							/>
							<CopyBlock
								label={i18n._(MCP_TEXT.codex)}
								value={codexConfig(endpoint, key)}
								data-flx="forge.board.mcp-connect-modal.copy-block--4"
							/>
							{!newKey && (
								<p className={styles.note} data-flx="forge.projects.mcp-connect-modal.note--3">
									{i18n._(MCP_TEXT.keyPlaceholderNote)}
								</p>
							)}
						</>
					)}
					{error && (
						<p className={styles.error} role="alert" data-flx="forge.projects.mcp-connect-modal.error">
							{error}
						</p>
					)}
				</Modal.ContentLayout>
			</Modal.Content>
			<Modal.Footer data-flx="forge.projects.mcp-connect-modal.modal-footer">
				<Button variant="secondary" onClick={ModalCommands.pop} data-flx="forge.projects.mcp-connect-modal.button.pop">
					{i18n._(CLOSE_DESCRIPTOR)}
				</Button>
			</Modal.Footer>
		</Modal.Root>
	);
});

export function openMcpConnectModal(): void {
	ModalCommands.push(
		modal(() => (
			<McpConnectModal data-flx="forge.projects.mcp-connect-modal.open-mcp-connect-modal.mcp-connect-modal" />
		)),
	);
}
