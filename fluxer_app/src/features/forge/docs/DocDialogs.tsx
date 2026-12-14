// SPDX-License-Identifier: AGPL-3.0-or-later

import * as Modal from '@app/features/app/components/dialogs/Modal';
import {failureText} from '@app/features/forge/board/BoardText';
import {
	archivePage,
	createPage,
	fetchArchivedPages,
	fetchPage,
	movePageTo,
	renamePage,
	restorePage,
	setPageAccess,
} from '@app/features/forge/docs/DocCommands';
import {
	descendantIds,
	movePlaces,
	PAGE_LEVELS,
	PAGE_LIMITS,
	withAccessEntry,
	withoutAccessEntry,
} from '@app/features/forge/docs/DocHelpers';
import {openDocs} from '@app/features/forge/docs/DocNavigation';
import styles from '@app/features/forge/docs/Docs.module.css';
import DocsStore from '@app/features/forge/docs/DocsStore';
import {ACCESS_TEXT, DIALOG_TEXT, DOCS_TEXT, LEVEL_TEXT} from '@app/features/forge/docs/DocsText';
import type {
	ArchivedPage,
	PageAccess,
	PageAccessEntry,
	PageNode,
	PageTemplate,
} from '@app/features/forge/docs/DocTypes';
import {type ForgeFailure, fetchMembers, forgeFailureOf} from '@app/features/forge/projects/ProjectCommands';
import {
	ColorDot,
	ErrorLine,
	ForgeError,
	ForgeLoading,
	formatWhen,
	nameOf,
	PersonLabel,
} from '@app/features/forge/projects/ProjectParts';
import ProjectStore from '@app/features/forge/projects/ProjectStore';
import type {Member} from '@app/features/forge/projects/ProjectTypes';
import {CANCEL_DESCRIPTOR} from '@app/features/i18n/utils/CommonMessageDescriptors';
import {Button} from '@app/features/ui/button/Button';
import * as ModalCommands from '@app/features/ui/commands/ModalCommands';
import {modal} from '@app/features/ui/commands/ModalCommands';
import {Combobox} from '@app/features/ui/components/form/FormCombobox';
import {Input} from '@app/features/ui/components/form/FormInput';
import {Switch} from '@app/features/ui/components/form/FormSwitch';
import {useLingui} from '@lingui/react/macro';
import {FileTextIcon, LayoutIcon, XIcon} from '@phosphor-icons/react';
import {clsx} from 'clsx';
import {observer} from 'mobx-react-lite';
import type React from 'react';
import {useEffect, useState} from 'react';

/**
 * The dialogs about one page: create (blank or feature page), rename, move, archive, the archived pages, and who may
 * open a page. Each asks the bridge, which checks the person's permissions again; a refusal shows its message.
 */

function titleOf(i18n: ReturnType<typeof useLingui>['i18n'], title: string): string {
	return title.trim() || i18n._(DOCS_TEXT.untitled);
}

function Footer({
	submitting,
	label,
	danger = false,
	disabled = false,
}: {
	submitting: boolean;
	label: string;
	danger?: boolean;
	disabled?: boolean;
}) {
	const {i18n} = useLingui();
	return (
		<Modal.Footer data-flx="forge.docs.doc-dialogs.footer.modal-footer">
			<Button variant="secondary" onClick={ModalCommands.pop} data-flx="forge.docs.doc-dialogs.footer.button.pop">
				{i18n._(CANCEL_DESCRIPTOR)}
			</Button>
			<Button
				variant={danger ? 'danger' : 'primary'}
				type="submit"
				submitting={submitting}
				disabled={disabled}
				data-flx="forge.docs.doc-dialogs.footer.button.submit"
			>
				{label}
			</Button>
		</Modal.Footer>
	);
}

/** Runs a change for a dialog: the error under the form when it fails, the dialog closed when it works. */
function useSubmit() {
	const {i18n} = useLingui();
	const [submitting, setSubmitting] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const run = async (action: () => Promise<void>) => {
		if (submitting) return;
		setSubmitting(true);
		setError(null);
		try {
			await action();
			ModalCommands.pop();
		} catch (failure) {
			setError(failureText(i18n, forgeFailureOf(failure), DIALOG_TEXT.failed));
			setSubmitting(false);
		}
	};
	return {submitting, error, setError, run};
}

// --- new page ------------------------------------------------------------------------------------------------------

const NewPageModal = observer(function NewPageModal({slug, parent}: {slug: string; parent: PageNode | null}) {
	const {i18n} = useLingui();
	const [title, setTitle] = useState('');
	const [template, setTemplate] = useState<PageTemplate>('blank');
	const {submitting, error, setError, run} = useSubmit();
	const submit = (event: React.FormEvent) => {
		event.preventDefault();
		const trimmed = title.trim();
		if (!trimmed) return setError(i18n._(DIALOG_TEXT.titleMissing));
		void run(async () => {
			const page = await createPage(slug, {parent_id: parent?.id ?? null, title: trimmed, template});
			DocsStore.upsert(page);
			openDocs(slug, page.id);
		});
	};
	const templates: Array<{id: PageTemplate; label: string; hint: string; icon: React.ReactNode}> = [
		{
			id: 'blank',
			label: i18n._(DIALOG_TEXT.blank),
			hint: i18n._(DIALOG_TEXT.blankHint),
			icon: <FileTextIcon size={20} data-flx="forge.docs.doc-dialogs.new-page-modal.file-text-icon" />,
		},
		{
			id: 'feature',
			label: i18n._(DIALOG_TEXT.feature),
			hint: i18n._(DIALOG_TEXT.featureHint),
			icon: <LayoutIcon size={20} data-flx="forge.docs.doc-dialogs.new-page-modal.layout-icon" />,
		},
	];
	return (
		<Modal.Root size="small" centered data-flx="forge.docs.doc-dialogs.new-page-modal.modal-root">
			<form
				onSubmit={submit}
				noValidate
				className={styles.form}
				data-flx="forge.docs.doc-dialogs.new-page-modal.form.submit"
			>
				<Modal.Header
					title={
						parent
							? i18n._(DIALOG_TEXT.newInsideTitle, {title: titleOf(i18n, parent.title)})
							: i18n._(DIALOG_TEXT.newTitle)
					}
					data-flx="forge.docs.doc-dialogs.new-page-modal.modal-header"
				/>
				<Modal.Content data-flx="forge.docs.doc-dialogs.new-page-modal.modal-content">
					<Modal.ContentLayout data-flx="forge.docs.doc-dialogs.new-page-modal.modal-content-layout">
						<Input
							label={i18n._(DIALOG_TEXT.titleField)}
							value={title}
							maxLength={PAGE_LIMITS.title}
							autoFocus
							onChange={(event) => setTitle(event.target.value)}
							data-flx="forge.docs.doc-dialogs.new-page-modal.input.set-title"
						/>
						<fieldset className={styles.choices} data-flx="forge.docs.doc-dialogs.new-page-modal.choices">
							<legend className={styles.fieldLabel} data-flx="forge.docs.doc-dialogs.new-page-modal.field-label">
								{i18n._(DIALOG_TEXT.template)}
							</legend>
							{templates.map((option) => (
								<label
									key={option.id}
									className={clsx(styles.choice, template === option.id && styles.choiceSelected)}
									data-flx="forge.docs.doc-dialogs.new-page-modal.choice"
								>
									<input
										type="radio"
										name="template"
										className={styles.choiceInput}
										checked={template === option.id}
										onChange={() => setTemplate(option.id)}
										data-flx="forge.docs.doc-dialogs.new-page-modal.choice-input.set-template"
									/>
									{option.icon}
									<span className={styles.choiceText} data-flx="forge.docs.doc-dialogs.new-page-modal.choice-text">
										<span className={styles.choiceLabel} data-flx="forge.docs.doc-dialogs.new-page-modal.choice-label">
											{option.label}
										</span>
										<span className={styles.muted} data-flx="forge.docs.doc-dialogs.new-page-modal.muted">
											{option.hint}
										</span>
									</span>
								</label>
							))}
						</fieldset>
						{error && <ErrorLine data-flx="forge.docs.doc-dialogs.new-page-modal.error-line">{error}</ErrorLine>}
					</Modal.ContentLayout>
				</Modal.Content>
				<Footer
					submitting={submitting}
					label={i18n._(DIALOG_TEXT.create)}
					data-flx="forge.docs.doc-dialogs.new-page-modal.footer"
				/>
			</form>
		</Modal.Root>
	);
});

export function openNewPageModal(slug: string, parent: PageNode | null = null): void {
	ModalCommands.push(
		modal(() => (
			<NewPageModal slug={slug} parent={parent} data-flx="forge.docs.doc-dialogs.open-new-page-modal.new-page-modal" />
		)),
	);
}

// --- rename --------------------------------------------------------------------------------------------------------

const RenameModal = observer(function RenameModal({slug, page}: {slug: string; page: PageNode}) {
	const {i18n} = useLingui();
	const [title, setTitle] = useState(page.title);
	const {submitting, error, setError, run} = useSubmit();
	const submit = (event: React.FormEvent) => {
		event.preventDefault();
		const trimmed = title.trim();
		if (!trimmed) return setError(i18n._(DIALOG_TEXT.titleMissing));
		if (trimmed === page.title) return ModalCommands.pop();
		void run(async () => {
			const saved = await renamePage(slug, page.id, {title: trimmed});
			DocsStore.patch(page.id, {title: trimmed});
			DocsStore.announce({pageId: page.id, revision: saved.revision, title: trimmed});
		});
	};
	return (
		<Modal.Root size="small" centered data-flx="forge.docs.doc-dialogs.rename-modal.modal-root">
			<form
				onSubmit={submit}
				noValidate
				className={styles.form}
				data-flx="forge.docs.doc-dialogs.rename-modal.form.submit"
			>
				<Modal.Header
					title={i18n._(DIALOG_TEXT.renameTitle)}
					data-flx="forge.docs.doc-dialogs.rename-modal.modal-header"
				/>
				<Modal.Content data-flx="forge.docs.doc-dialogs.rename-modal.modal-content">
					<Modal.ContentLayout data-flx="forge.docs.doc-dialogs.rename-modal.modal-content-layout">
						<Input
							label={i18n._(DIALOG_TEXT.titleField)}
							value={title}
							maxLength={PAGE_LIMITS.title}
							autoFocus
							onChange={(event) => setTitle(event.target.value)}
							data-flx="forge.docs.doc-dialogs.rename-modal.input.set-title"
						/>
						{error && <ErrorLine data-flx="forge.docs.doc-dialogs.rename-modal.error-line">{error}</ErrorLine>}
					</Modal.ContentLayout>
				</Modal.Content>
				<Footer
					submitting={submitting}
					label={i18n._(DIALOG_TEXT.renameSave)}
					data-flx="forge.docs.doc-dialogs.rename-modal.footer"
				/>
			</form>
		</Modal.Root>
	);
});

export function openRenameModal(slug: string, page: PageNode): void {
	ModalCommands.push(
		modal(() => (
			<RenameModal slug={slug} page={page} data-flx="forge.docs.doc-dialogs.open-rename-modal.rename-modal" />
		)),
	);
}

// --- move ----------------------------------------------------------------------------------------------------------

const TOP = '';

const MoveModal = observer(function MoveModal({slug, page}: {slug: string; page: PageNode}) {
	const {i18n} = useLingui();
	const [target, setTarget] = useState<string>(page.parent_id ?? TOP);
	const {submitting, error, run} = useSubmit();
	const places = movePlaces(DocsStore.pages, page.id);
	const submit = (event: React.FormEvent) => {
		event.preventDefault();
		const parentId = target === TOP ? null : target;
		if (parentId === page.parent_id) return ModalCommands.pop();
		void run(async () => {
			const response = await movePageTo(slug, page.id, {parent_id: parentId});
			DocsStore.apply(response);
		});
	};
	const option = (id: string, label: React.ReactNode, depth: number, allowed: boolean) => (
		<label
			key={id || 'top'}
			className={clsx(styles.placeRow, target === id && styles.choiceSelected, !allowed && styles.placeBlocked)}
			style={{paddingInlineStart: `${0.5 + depth * 1.25}rem`}}
			data-flx="forge.docs.doc-dialogs.move-modal.option.place-row"
		>
			<input
				type="radio"
				name="parent"
				className={styles.choiceInput}
				checked={target === id}
				disabled={!allowed}
				onChange={() => setTarget(id)}
				data-flx="forge.docs.doc-dialogs.move-modal.option.choice-input.set-target"
			/>
			{label}
		</label>
	);
	return (
		<Modal.Root size="small" centered data-flx="forge.docs.doc-dialogs.move-modal.modal-root">
			<form
				onSubmit={submit}
				noValidate
				className={styles.form}
				data-flx="forge.docs.doc-dialogs.move-modal.form.submit"
			>
				<Modal.Header
					title={i18n._(DIALOG_TEXT.moveTitle, {title: titleOf(i18n, page.title)})}
					data-flx="forge.docs.doc-dialogs.move-modal.modal-header"
				/>
				<Modal.Content data-flx="forge.docs.doc-dialogs.move-modal.modal-content">
					<Modal.ContentLayout data-flx="forge.docs.doc-dialogs.move-modal.modal-content-layout">
						<p className={styles.muted} data-flx="forge.docs.doc-dialogs.move-modal.muted">
							{i18n._(DIALOG_TEXT.moveIntro)}
						</p>
						<div className={styles.placeList} role="radiogroup" data-flx="forge.docs.doc-dialogs.move-modal.place-list">
							{option(TOP, i18n._(DIALOG_TEXT.topLevel), 0, true)}
							{places.map(({node, depth, allowed}) =>
								option(
									node.id,
									<span className={styles.placeTitle} data-flx="forge.docs.doc-dialogs.move-modal.place-title">
										{node.icon && (
											<span aria-hidden data-flx="forge.docs.doc-dialogs.move-modal.span">
												{node.icon}
											</span>
										)}
										<bdi data-flx="forge.docs.doc-dialogs.move-modal.bdi">{titleOf(i18n, node.title)}</bdi>
									</span>,
									depth + 1,
									allowed,
								),
							)}
						</div>
						{error && <ErrorLine data-flx="forge.docs.doc-dialogs.move-modal.error-line">{error}</ErrorLine>}
					</Modal.ContentLayout>
				</Modal.Content>
				<Footer
					submitting={submitting}
					label={i18n._(DIALOG_TEXT.move)}
					data-flx="forge.docs.doc-dialogs.move-modal.footer"
				/>
			</form>
		</Modal.Root>
	);
});

export function openMoveModal(slug: string, page: PageNode): void {
	ModalCommands.push(
		modal(() => <MoveModal slug={slug} page={page} data-flx="forge.docs.doc-dialogs.open-move-modal.move-modal" />),
	);
}

// --- archive -------------------------------------------------------------------------------------------------------

const ArchiveModal = observer(function ArchiveModal({
	slug,
	page,
	openId,
}: {
	slug: string;
	page: PageNode;
	openId: string | null;
}) {
	const {i18n} = useLingui();
	const {submitting, error, run} = useSubmit();
	const below = descendantIds(DocsStore.pages, page.id);
	const submit = (event: React.FormEvent) => {
		event.preventDefault();
		void run(async () => {
			await archivePage(slug, page.id);
			// The open page went with it: back to where it was.
			if (openId && (openId === page.id || below.has(openId))) openDocs(slug, page.parent_id, 'replace');
			DocsStore.removeSubtree(page.id);
		});
	};
	return (
		<Modal.Root size="small" centered data-flx="forge.docs.doc-dialogs.archive-modal.modal-root">
			<form
				onSubmit={submit}
				noValidate
				className={styles.form}
				data-flx="forge.docs.doc-dialogs.archive-modal.form.submit"
			>
				<Modal.Header
					title={i18n._(DIALOG_TEXT.archiveTitle, {title: titleOf(i18n, page.title)})}
					data-flx="forge.docs.doc-dialogs.archive-modal.modal-header"
				/>
				<Modal.Content data-flx="forge.docs.doc-dialogs.archive-modal.modal-content">
					<Modal.ContentLayout data-flx="forge.docs.doc-dialogs.archive-modal.modal-content-layout">
						<p data-flx="forge.docs.doc-dialogs.archive-modal.p">
							{i18n._(DIALOG_TEXT.archiveBody, {count: below.size})}
						</p>
						{error && <ErrorLine data-flx="forge.docs.doc-dialogs.archive-modal.error-line">{error}</ErrorLine>}
					</Modal.ContentLayout>
				</Modal.Content>
				<Footer
					submitting={submitting}
					danger
					label={i18n._(DIALOG_TEXT.archive)}
					data-flx="forge.docs.doc-dialogs.archive-modal.footer"
				/>
			</form>
		</Modal.Root>
	);
});

export function openArchiveModal(slug: string, page: PageNode, openId: string | null): void {
	ModalCommands.push(
		modal(() => (
			<ArchiveModal
				slug={slug}
				page={page}
				openId={openId}
				data-flx="forge.docs.doc-dialogs.open-archive-modal.archive-modal"
			/>
		)),
	);
}

// --- archived pages ------------------------------------------------------------------------------------------------

const ArchivedModal = observer(function ArchivedModal({slug, canRestore}: {slug: string; canRestore: boolean}) {
	const {i18n} = useLingui();
	const [pages, setPages] = useState<Array<ArchivedPage> | null>(null);
	const [failure, setFailure] = useState<ForgeFailure | null>(null);
	const [restoring, setRestoring] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const load = () => {
		setFailure(null);
		fetchArchivedPages(slug).then(setPages, (thrown) => setFailure(forgeFailureOf(thrown)));
	};
	useEffect(load, [slug]);
	const restore = async (page: ArchivedPage) => {
		setRestoring(page.id);
		setError(null);
		try {
			const node = await restorePage(slug, page.id);
			DocsStore.upsert(node);
			setPages((list) => list?.filter((candidate) => candidate.id !== page.id) ?? null);
		} catch (thrown) {
			setError(failureText(i18n, forgeFailureOf(thrown), DIALOG_TEXT.failed));
		} finally {
			setRestoring(null);
		}
	};
	let body: React.ReactNode;
	if (failure) {
		body = (
			<ForgeError
				title={DIALOG_TEXT.archivedTitle}
				failure={failure}
				onRetry={load}
				data-flx="forge.docs.doc-dialogs.archived-modal.forge-error"
			/>
		);
	} else if (!pages) {
		body = (
			<ForgeLoading
				label={DIALOG_TEXT.archivedLoading}
				data-flx="forge.docs.doc-dialogs.archived-modal.forge-loading"
			/>
		);
	} else if (pages.length === 0) {
		body = (
			<p className={styles.muted} data-flx="forge.docs.doc-dialogs.archived-modal.muted">
				{i18n._(DIALOG_TEXT.archivedEmpty)}
			</p>
		);
	} else {
		body = (
			<ul className={styles.archivedList} data-flx="forge.docs.doc-dialogs.archived-modal.archived-list">
				{pages.map((page) => (
					<li
						key={page.id}
						className={styles.archivedRow}
						data-flx="forge.docs.doc-dialogs.archived-modal.archived-row"
					>
						<div className={styles.archivedText} data-flx="forge.docs.doc-dialogs.archived-modal.archived-text">
							<span className={styles.placeTitle} data-flx="forge.docs.doc-dialogs.archived-modal.place-title">
								{page.icon && (
									<span aria-hidden data-flx="forge.docs.doc-dialogs.archived-modal.span">
										{page.icon}
									</span>
								)}
								<bdi data-flx="forge.docs.doc-dialogs.archived-modal.bdi">{titleOf(i18n, page.title)}</bdi>
							</span>
							{page.path.length > 0 && (
								<span className={styles.muted} data-flx="forge.docs.doc-dialogs.archived-modal.muted--2">
									{i18n._(DIALOG_TEXT.archivedIn, {path: page.path.join(' / ')})}
								</span>
							)}
							<span className={styles.muted} data-flx="forge.docs.doc-dialogs.archived-modal.muted--3">
								{i18n._(DIALOG_TEXT.archivedBy, {
									name: nameOf(i18n, page.archived_by),
									date: formatWhen(page.archived_at),
								})}
							</span>
						</div>
						{canRestore && (
							<Button
								variant="secondary"
								small
								submitting={restoring === page.id}
								disabled={restoring !== null && restoring !== page.id}
								onClick={() => void restore(page)}
								data-flx="forge.docs.doc-dialogs.archived-modal.button.restore"
							>
								{i18n._(DIALOG_TEXT.restore)}
							</Button>
						)}
					</li>
				))}
			</ul>
		);
	}
	return (
		<Modal.Root size="medium" centered data-flx="forge.docs.doc-dialogs.archived-modal.modal-root">
			<Modal.Header
				title={i18n._(DIALOG_TEXT.archivedTitle)}
				data-flx="forge.docs.doc-dialogs.archived-modal.modal-header"
			/>
			<Modal.Content data-flx="forge.docs.doc-dialogs.archived-modal.modal-content">
				<Modal.ContentLayout data-flx="forge.docs.doc-dialogs.archived-modal.modal-content-layout">
					{body}
					{error && <ErrorLine data-flx="forge.docs.doc-dialogs.archived-modal.error-line">{error}</ErrorLine>}
				</Modal.ContentLayout>
			</Modal.Content>
		</Modal.Root>
	);
});

export function openArchivedModal(slug: string, canRestore: boolean): void {
	ModalCommands.push(
		modal(() => (
			<ArchivedModal
				slug={slug}
				canRestore={canRestore}
				data-flx="forge.docs.doc-dialogs.open-archived-modal.archived-modal"
			/>
		)),
	);
}

// --- access --------------------------------------------------------------------------------------------------------

type Entry = PageAccess['entries'][number];

const AccessModal = observer(function AccessModal({
	slug,
	page,
	onSaved,
}: {
	slug: string;
	page: PageNode;
	onSaved?: (access: PageAccess) => void;
}) {
	const {i18n} = useLingui();
	const [access, setAccess] = useState<PageAccess | null>(null);
	const [failure, setFailure] = useState<ForgeFailure | null>(null);
	const [restricted, setRestricted] = useState(false);
	const [entries, setEntries] = useState<Array<Entry>>([]);
	const [members, setMembers] = useState<Array<Member> | null>(null);
	const [membersFailed, setMembersFailed] = useState(false);
	const {submitting, error, run} = useSubmit();
	const roles = ProjectStore.slug === slug ? (ProjectStore.detail?.roles ?? []) : [];

	const load = () => {
		setFailure(null);
		fetchPage(slug, page.id).then(
			(detail) => {
				const current = detail.access ?? {restricted: false, entries: [], inherited_from: null};
				setAccess(current);
				setRestricted(current.restricted);
				setEntries(current.entries);
			},
			(thrown) => setFailure(forgeFailureOf(thrown)),
		);
	};
	useEffect(() => {
		load();
		fetchMembers(slug).then(setMembers, () => setMembersFailed(true));
	}, [slug, page.id]);

	const add = (kind: PageAccessEntry['kind'], id: string) => {
		if (!id) return;
		if (kind === 'role') {
			const role = roles.find((candidate) => candidate.id === id);
			if (!role) return;
			setEntries((list) =>
				withAccessEntry(list, {kind, id, level: 'read', name: role.name, color: role.color, person: null}),
			);
		} else {
			const member = members?.find((candidate) => candidate.person.id === id);
			if (!member) return;
			setEntries((list) =>
				withAccessEntry(list, {
					kind,
					id,
					level: 'read',
					name: nameOf(i18n, member.person),
					color: null,
					person: member.person,
				}),
			);
		}
	};
	const setLevel = (entry: Entry, level: Entry['level']) =>
		setEntries((list) => withAccessEntry(list, {...entry, level}));
	const remove = (entry: Entry) => setEntries((list) => withoutAccessEntry(list, entry.kind, entry.id));

	const submit = (event: React.FormEvent) => {
		event.preventDefault();
		void run(async () => {
			const saved = await setPageAccess(slug, page.id, {
				restricted,
				entries: restricted ? entries.map(({kind, id, level}) => ({kind, id, level})) : [],
			});
			DocsStore.patch(page.id, {restricted: saved.restricted});
			onSaved?.(saved);
		});
	};

	if (failure || !access) {
		return (
			<Modal.Root size="medium" centered data-flx="forge.docs.doc-dialogs.access-modal.modal-root">
				<Modal.Header title={i18n._(ACCESS_TEXT.title)} data-flx="forge.docs.doc-dialogs.access-modal.modal-header" />
				<Modal.Content data-flx="forge.docs.doc-dialogs.access-modal.modal-content">
					{failure ? (
						<ForgeError
							title={ACCESS_TEXT.title}
							failure={failure}
							onRetry={load}
							data-flx="forge.docs.doc-dialogs.access-modal.forge-error"
						/>
					) : (
						<ForgeLoading label={DOCS_TEXT.loading} data-flx="forge.docs.doc-dialogs.access-modal.forge-loading" />
					)}
				</Modal.Content>
			</Modal.Root>
		);
	}

	const listed = new Set(entries.map((entry) => `${entry.kind}:${entry.id}`));
	const roleOptions = roles
		.filter((role) => !listed.has(`role:${role.id}`))
		.map((role) => ({value: role.id, label: role.name}));
	const memberOptions = (members ?? [])
		.filter((member) => !listed.has(`user:${member.person.id}`))
		.map((member) => ({value: member.person.id, label: nameOf(i18n, member.person)}));
	const levelOptions = PAGE_LEVELS.map((level) => ({value: level, label: i18n._(LEVEL_TEXT[level])}));

	return (
		<Modal.Root size="medium" centered data-flx="forge.docs.doc-dialogs.access-modal.modal-root--2">
			<form
				onSubmit={submit}
				noValidate
				className={styles.form}
				data-flx="forge.docs.doc-dialogs.access-modal.form.submit"
			>
				<Modal.Header
					title={`${i18n._(ACCESS_TEXT.title)} · ${titleOf(i18n, page.title)}`}
					data-flx="forge.docs.doc-dialogs.access-modal.modal-header--2"
				/>
				<Modal.Content data-flx="forge.docs.doc-dialogs.access-modal.modal-content--2">
					<Modal.ContentLayout data-flx="forge.docs.doc-dialogs.access-modal.modal-content-layout">
						{access.inherited_from && (
							<p className={styles.note} data-flx="forge.docs.doc-dialogs.access-modal.note">
								{i18n._(ACCESS_TEXT.inherited, {title: titleOf(i18n, access.inherited_from.title)})}
							</p>
						)}
						<Switch
							label={i18n._(ACCESS_TEXT.restricted)}
							description={i18n._(ACCESS_TEXT.restrictedHint)}
							value={restricted}
							onChange={setRestricted}
							data-flx="forge.docs.doc-dialogs.access-modal.switch.set-restricted"
						/>
						{!restricted && (
							<p className={styles.muted} data-flx="forge.docs.doc-dialogs.access-modal.muted">
								{i18n._(ACCESS_TEXT.open)}
							</p>
						)}
						{restricted && (
							<>
								{entries.length === 0 ? (
									<p className={styles.muted} data-flx="forge.docs.doc-dialogs.access-modal.muted--2">
										{i18n._(ACCESS_TEXT.none)}
									</p>
								) : (
									<ul className={styles.accessList} data-flx="forge.docs.doc-dialogs.access-modal.access-list">
										{entries.map((entry) => (
											<li
												key={`${entry.kind}:${entry.id}`}
												className={styles.accessRow}
												data-flx="forge.docs.doc-dialogs.access-modal.access-row"
											>
												<span className={styles.accessWho} data-flx="forge.docs.doc-dialogs.access-modal.access-who">
													{entry.kind === 'user' && entry.person ? (
														<PersonLabel
															person={entry.person}
															data-flx="forge.docs.doc-dialogs.access-modal.person-label"
														/>
													) : (
														<span
															className={styles.placeTitle}
															data-flx="forge.docs.doc-dialogs.access-modal.place-title"
														>
															{entry.color && (
																<ColorDot
																	color={entry.color}
																	data-flx="forge.docs.doc-dialogs.access-modal.color-dot"
																/>
															)}
															<bdi data-flx="forge.docs.doc-dialogs.access-modal.bdi">{entry.name}</bdi>
														</span>
													)}
													<span className={styles.muted} data-flx="forge.docs.doc-dialogs.access-modal.muted--3">
														{i18n._(entry.kind === 'role' ? ACCESS_TEXT.role : ACCESS_TEXT.person)}
													</span>
												</span>
												<div className={styles.accessLevel} data-flx="forge.docs.doc-dialogs.access-modal.access-level">
													<Combobox
														value={entry.level}
														options={levelOptions}
														onChange={(level) => setLevel(entry, level as Entry['level'])}
														placeholder={i18n._(ACCESS_TEXT.levelLabel, {name: entry.name})}
														data-flx="forge.docs.doc-dialogs.access-modal.combobox.set-level"
													/>
												</div>
												<Button
													variant="ghost"
													small
													square
													icon={<XIcon size={16} data-flx="forge.docs.doc-dialogs.access-modal.x-icon" />}
													aria-label={i18n._(ACCESS_TEXT.remove, {name: entry.name})}
													onClick={() => remove(entry)}
													data-flx="forge.docs.doc-dialogs.access-modal.button.remove"
												/>
											</li>
										))}
									</ul>
								)}
								<div className={styles.accessAdd} data-flx="forge.docs.doc-dialogs.access-modal.access-add">
									{roleOptions.length > 0 && (
										<Combobox
											value=""
											options={roleOptions}
											onChange={(id) => add('role', String(id ?? ''))}
											placeholder={i18n._(ACCESS_TEXT.addRole)}
											isSearchable
											data-flx="forge.docs.doc-dialogs.access-modal.combobox.add"
										/>
									)}
									{memberOptions.length > 0 && (
										<Combobox
											value=""
											options={memberOptions}
											onChange={(id) => add('user', String(id ?? ''))}
											placeholder={i18n._(ACCESS_TEXT.addPerson)}
											isSearchable
											data-flx="forge.docs.doc-dialogs.access-modal.combobox.add--2"
										/>
									)}
								</div>
								{membersFailed && (
									<p className={styles.muted} data-flx="forge.docs.doc-dialogs.access-modal.muted--4">
										{i18n._(ACCESS_TEXT.membersFailed)}
									</p>
								)}
							</>
						)}
						{error && <ErrorLine data-flx="forge.docs.doc-dialogs.access-modal.error-line">{error}</ErrorLine>}
					</Modal.ContentLayout>
				</Modal.Content>
				<Footer
					submitting={submitting}
					label={i18n._(ACCESS_TEXT.save)}
					data-flx="forge.docs.doc-dialogs.access-modal.footer"
				/>
			</form>
		</Modal.Root>
	);
});

export function openAccessModal(slug: string, page: PageNode, onSaved?: (access: PageAccess) => void): void {
	ModalCommands.push(
		modal(() => (
			<AccessModal
				slug={slug}
				page={page}
				onSaved={onSaved}
				data-flx="forge.docs.doc-dialogs.open-access-modal.access-modal"
			/>
		)),
	);
}
