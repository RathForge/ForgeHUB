// SPDX-License-Identifier: AGPL-3.0-or-later

// One open page: where it is, its icon and title, whether it is saved, the editor, and what is linked to it.
//
// Saving. The title and the document are saved together (PUT .../pages/:page) 1.5 seconds after the last change, and
// when the focus leaves the title or the text. One save runs at a time; what changed meanwhile is saved right after.
// Every save names the revision it started from. When someone else saved in between, the bridge stores nothing and
// says who (409 `conflict`): the banner then offers their version or ours, and nothing saves by itself until then.
// Opening a page never saves it: only what the person does in the editor counts as a change.
//
// A rename made from this screen's menus (PATCH, which also moves the revision) is not someone else's change: the
// dialog announces the revision it made (DocsStore.announce), and when that is the very next revision after the one
// this page works from, the page carries on from it, keeping the editor and whatever is unsaved in it.
//
// A page the editor can't open arrives without its content and with its plain text instead (the bridge checks the
// stored document as it checks a save); the editor is never started on it. Should the editor still throw, the
// boundary below shows the same text.

import {EmojiPickerPopout} from '@app/features/emoji/components/popouts/EmojiPickerPopout';
import type {FlatEmoji} from '@app/features/emoji/types/EmojiTypes';
import {openCardModal} from '@app/features/forge/board/BoardModals';
import {failureText} from '@app/features/forge/board/BoardText';
import {fetchPage, pageConflictOf, renamePage, savePage} from '@app/features/forge/docs/DocCommands';
import type {
	DocEditorHandle,
	DocEditorProps,
	DocMentionSource,
	DocReferenceLookup,
} from '@app/features/forge/docs/DocEditorTypes';
import {resolveImage, uploadImage} from '@app/features/forge/docs/DocFiles';
import {blocksToText, cardMentionView, PAGE_LIMITS, pageMentionView} from '@app/features/forge/docs/DocHelpers';
import {openPageMenu} from '@app/features/forge/docs/DocMenu';
import {openDocs, pageHref} from '@app/features/forge/docs/DocNavigation';
import styles from '@app/features/forge/docs/Docs.module.css';
import DocsStore from '@app/features/forge/docs/DocsStore';
import {DOCS_TEXT, PAGE_TEXT} from '@app/features/forge/docs/DocsText';
import type {PageCard, PageDetail, PageNode, PageRef} from '@app/features/forge/docs/DocTypes';
import {Breadcrumb, EditorPlaceholder, LinkedCards, PageList, Unopenable} from '@app/features/forge/docs/PageParts';
import {type ForgeFailure, forgeFailureOf} from '@app/features/forge/projects/ProjectCommands';
import {can} from '@app/features/forge/projects/ProjectHelpers';
import {ErrorLine, ForgeError, ForgeLoading, formatWhen, nameOf} from '@app/features/forge/projects/ProjectParts';
import ProjectStore from '@app/features/forge/projects/ProjectStore';
import ProjectsStore from '@app/features/forge/projects/ProjectsStore';
import {createNamedLoadableComponent} from '@app/features/platform/components/loadable/LoadableComponent';
import Theme from '@app/features/theme/state/Theme';
import {Button} from '@app/features/ui/button/Button';
import {Popout} from '@app/features/ui/popover/PopoverPopout';
import {ThemeTypes} from '@fluxer/constants/src/UserConstants';
import {useLingui} from '@lingui/react/macro';
import {DotsThreeIcon, SmileyIcon, WarningIcon} from '@phosphor-icons/react';
import {observer} from 'mobx-react-lite';
import type React from 'react';
import {Component, type ReactNode, useCallback, useEffect, useMemo, useRef, useState} from 'react';

const SAVE_DELAY_MS = 1500;

/** BlockNote, Mantine and ProseMirror, in a chunk of their own that loads when a page opens. */
const DocEditor = createNamedLoadableComponent<DocEditorProps>({
	displayName: 'DocEditor',
	load: async () =>
		(await import(/* webpackChunkName: "forge-doc-editor" */ '@app/features/forge/docs/editor/DocEditor')).default,
	LoadingComponent: EditorPlaceholder,
});

/** If the editor throws on the stored document after all, show the page's text instead of losing the screen. */
class EditorBoundary extends Component<
	{children: ReactNode; fallback: ReactNode; onFailed: () => void},
	{failed: boolean}
> {
	override state = {failed: false};
	static getDerivedStateFromError() {
		return {failed: true};
	}
	override componentDidCatch() {
		this.props.onFailed();
	}
	override render() {
		return this.state.failed ? this.props.fallback : this.props.children;
	}
}

type SaveState = {kind: 'saved'} | {kind: 'saving'} | {kind: 'unsaved'} | {kind: 'error'; message: string};

/** /channels/@forge/p/:slug/docs/:page: loads the page, then shows it. */
export const PageView = observer(function PageView({slug, pageId}: {slug: string; pageId: string}) {
	const [detail, setDetail] = useState<PageDetail | null>(null);
	const [failure, setFailure] = useState<ForgeFailure | null>(null);
	const load = useCallback(() => {
		setFailure(null);
		setDetail(null);
		let current = true;
		fetchPage(slug, pageId).then(
			(page) => current && setDetail(page),
			(thrown) => current && setFailure(forgeFailureOf(thrown)),
		);
		return () => {
			current = false;
		};
	}, [slug, pageId]);
	useEffect(load, [load]);
	if (failure) {
		return (
			<ForgeError
				title={PAGE_TEXT.loadFailed}
				failure={failure}
				onRetry={failure.status === 404 ? undefined : load}
				data-flx="forge.docs.page-view.forge-error"
			/>
		);
	}
	if (!detail || detail.id !== pageId) {
		return <ForgeLoading label={PAGE_TEXT.loading} data-flx="forge.docs.page-view.forge-loading" />;
	}
	return <OpenPage key={detail.id} slug={slug} detail={detail} data-flx="forge.docs.page-view.open-page" />;
});

const OpenPage = observer(function OpenPage({slug, detail: loaded}: {slug: string; detail: PageDetail}) {
	const {i18n} = useLingui();
	const pageId = loaded.id;
	const [detail, setDetail] = useState(loaded);
	const [title, setTitle] = useState(loaded.title);
	const [icon, setIcon] = useState(loaded.icon);
	const [iconError, setIconError] = useState<string | null>(null);
	const [status, setStatus] = useState<SaveState>({kind: 'saved'});
	const [edited, setEdited] = useState({by: nameOf(i18n, loaded.updated_by), at: loaded.updated_at});
	const [conflict, setConflict] = useState<{name: string} | null>(null);
	const [reloading, setReloading] = useState(false);
	// What the editor starts from; a new key replaces the editor (their version loaded).
	const [document_, setDocument] = useState({key: 0, content: loaded.content, text: loaded.text});
	const [editorFailed, setEditorFailed] = useState(false);
	const unopenable = document_.content === null || editorFailed;
	const editable = detail.can.edit && !unopenable;
	// The page's text when the editor can't show it: the bridge's, or read from the document the editor threw on.
	const fallbackText = document_.text ?? blocksToText(document_.content ?? []);

	// The save machinery reads and writes these outside rendering: a save that ends must see what was typed meanwhile.
	const titleRef = useRef(loaded.title);
	const base = useRef(loaded.revision);
	const handle = useRef<DocEditorHandle | null>(null);
	const dirty = useRef(false);
	const saving = useRef(false);
	const blocked = useRef(false);
	const touched = useRef(false);
	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	const mounted = useRef(true);
	const ownChange = useRef<{revision: number; title?: string} | null>(null);
	const saveRef = useRef<(force?: boolean) => void>(() => {});

	/** Carries on from this screen's own rename when it made the very next revision. Answers whether it did. */
	const takeOwnChange = useCallback((): boolean => {
		const change = ownChange.current;
		ownChange.current = null;
		if (!change || change.revision !== base.current + 1) return false;
		base.current = change.revision;
		if (change.title !== undefined) {
			titleRef.current = change.title;
			if (mounted.current) setTitle(change.title);
		}
		return true;
	}, []);

	const runSave = useCallback(
		async (force: boolean) => {
			clearTimeout(timer.current);
			if (saving.current || (!dirty.current && !force)) return;
			let content: Array<unknown> | undefined;
			try {
				content = handle.current?.getContent();
			} catch {
				content = undefined;
			}
			// No editor (still loading, or it can't open the page): nothing of ours to save yet.
			if (!content) return;
			const sentTitle = titleRef.current.trim() || i18n._(DOCS_TEXT.untitled);
			saving.current = true;
			dirty.current = false;
			if (mounted.current) setStatus({kind: 'saving'});
			try {
				const saved = await savePage(slug, pageId, {
					title: sentTitle,
					content,
					revision: base.current,
					...(force ? {force: true} : {}),
				});
				saving.current = false;
				base.current = saved.revision;
				blocked.current = false;
				takeOwnChange();
				DocsStore.patch(pageId, {title: sentTitle});
				if (!mounted.current) {
					// The page was left while this save ran: what was typed meanwhile still goes out.
					if (dirty.current) saveRef.current();
					return;
				}
				setConflict(null);
				setEdited({by: nameOf(i18n, ProjectsStore.me), at: saved.updated_at});
				if (dirty.current) {
					setStatus({kind: 'unsaved'});
					timer.current = setTimeout(() => saveRef.current(), SAVE_DELAY_MS);
				} else {
					setStatus({kind: 'saved'});
				}
			} catch (thrown) {
				saving.current = false;
				dirty.current = true;
				const other = pageConflictOf(thrown);
				if (other) {
					// This screen's own rename went in while the save was on its way: carry on from it and save again.
					if (ownChange.current && ownChange.current.revision === other.revision && takeOwnChange()) {
						return saveRef.current();
					}
					blocked.current = true;
					if (mounted.current) {
						setConflict({name: nameOf(i18n, other.updated_by)});
						setStatus({kind: 'unsaved'});
					}
					return;
				}
				const failure = forgeFailureOf(thrown);
				const message =
					failure.status === 404 ? i18n._(PAGE_TEXT.gone) : failureText(i18n, failure, PAGE_TEXT.saveFailedPlain);
				if (mounted.current) setStatus({kind: 'error', message});
			}
		},
		[i18n, pageId, slug, takeOwnChange],
	);

	useEffect(() => {
		saveRef.current = (force = false) => void runSave(force);
	}, [runSave]);

	const schedule = useCallback(() => {
		dirty.current = true;
		setStatus((was) => (was.kind === 'saving' ? was : {kind: 'unsaved'}));
		if (blocked.current) return;
		clearTimeout(timer.current);
		timer.current = setTimeout(() => saveRef.current(), SAVE_DELAY_MS);
	}, []);

	const flush = useCallback(() => {
		if (dirty.current && !blocked.current) saveRef.current();
	}, []);

	// A rename from this screen's menus.
	useEffect(
		() =>
			DocsStore.onOwnChange((change) => {
				if (change.pageId !== pageId) return;
				ownChange.current = {revision: change.revision, title: change.title};
				if (!saving.current) takeOwnChange();
			}),
		[pageId, takeOwnChange],
	);

	// Leaving the page saves what is unsaved; closing the tab with something unsaved asks first.
	useEffect(() => {
		mounted.current = true;
		const warn = (event: BeforeUnloadEvent) => {
			if (!dirty.current && !saving.current) return;
			event.preventDefault();
			event.returnValue = '';
		};
		window.addEventListener('beforeunload', warn);
		return () => {
			window.removeEventListener('beforeunload', warn);
			mounted.current = false;
			clearTimeout(timer.current);
			if (dirty.current && !blocked.current) saveRef.current();
		};
	}, []);

	const onReady = useCallback(
		(ready: DocEditorHandle) => {
			handle.current = ready;
			// The title changed while the editor was loading.
			if (dirty.current && !blocked.current) schedule();
		},
		[schedule],
	);

	const onEditorChange = useCallback(() => {
		// The editor tidies a document as it opens it; only what the person does counts.
		if (!touched.current) return;
		schedule();
	}, [schedule]);

	const loadTheirs = async () => {
		setReloading(true);
		try {
			const fresh = await fetchPage(slug, pageId);
			clearTimeout(timer.current);
			base.current = fresh.revision;
			titleRef.current = fresh.title;
			dirty.current = false;
			blocked.current = false;
			touched.current = false;
			handle.current = null;
			ownChange.current = null;
			DocsStore.patch(pageId, {title: fresh.title, icon: fresh.icon});
			setDetail(fresh);
			setTitle(fresh.title);
			setIcon(fresh.icon);
			setEdited({by: nameOf(i18n, fresh.updated_by), at: fresh.updated_at});
			setConflict(null);
			setStatus({kind: 'saved'});
			setEditorFailed(false);
			setDocument((was) => ({key: was.key + 1, content: fresh.content, text: fresh.text}));
		} catch (thrown) {
			setStatus({kind: 'error', message: failureText(i18n, forgeFailureOf(thrown), PAGE_TEXT.saveFailedPlain)});
		} finally {
			setReloading(false);
		}
	};

	const keepMine = () => {
		blocked.current = false;
		setConflict(null);
		saveRef.current(true);
	};

	const chooseIcon = async (next: string | null) => {
		if (next === icon) return;
		const was = icon;
		setIcon(next);
		setIconError(null);
		DocsStore.patch(pageId, {icon: next});
		try {
			// A new icon isn't an edit of the page: the revision stays.
			await renamePage(slug, pageId, {icon: next});
		} catch (thrown) {
			setIcon(was);
			DocsStore.patch(pageId, {icon: was});
			setIconError(failureText(i18n, forgeFailureOf(thrown), PAGE_TEXT.iconFailed));
		}
	};

	// What the references in the text show, as the tree and the board have them now.
	const references = useMemo<DocReferenceLookup>(
		() => ({
			page: (id) => pageMentionView(id, DocsStore.byId, detail.references.pages, DocsStore.can.restrict),
			card: (id) => cardMentionView(id, detail.references.cards, DocsStore.cards ?? [], DocsStore.stages),
			pageHref: (id) => pageHref(slug, id),
			openPage: (id) => openDocs(slug, id),
			openCard: (number) => openCardModal({slug, number}),
		}),
		[detail.references, slug],
	);

	const canReadCards = can(ProjectStore.permissions, 'cards.read');
	const mentions = useMemo<DocMentionSource>(
		() => ({
			pages: () => DocsStore.pages,
			cards: canReadCards
				? async () => {
						await DocsStore.loadCards();
						return {cards: DocsStore.cards ?? [], stages: DocsStore.stages};
					}
				: null,
		}),
		[canReadCards],
	);
	const upload = useCallback((file: File) => uploadImage(slug, pageId, file), [slug, pageId]);
	const resolve = useCallback((url: string) => resolveImage(slug, url), [slug]);

	// The tree is fresher than the page's answer for titles and icons (a rename elsewhere on this screen).
	const live = (ref: PageRef): PageRef => {
		const node = DocsStore.byId.get(ref.id);
		return node ? {id: node.id, title: node.title, icon: node.icon} : ref;
	};
	const path = detail.path.map(live);
	const treeChildren = DocsStore.pages
		.filter((page) => page.parent_id === pageId)
		.sort((a, b) => a.position - b.position);
	const children: Array<PageRef> = DocsStore.state === 'ready' ? treeChildren : detail.children.map(live);
	const node: PageNode = DocsStore.byId.get(pageId) ?? {
		id: pageId,
		parent_id: detail.parent_id,
		position: 0,
		title,
		icon,
		restricted: detail.access?.restricted ?? false,
	};

	const statusText = (() => {
		switch (status.kind) {
			case 'saving':
				return i18n._(PAGE_TEXT.saving);
			case 'unsaved':
				return i18n._(PAGE_TEXT.unsaved);
			case 'error':
				return i18n._(PAGE_TEXT.saveFailed, {reason: status.message});
			default:
				return i18n._(PAGE_TEXT.editedBy, {name: edited.by, date: formatWhen(edited.at)});
		}
	})();

	const language: DocEditorProps['language'] = i18n.locale.toLowerCase().startsWith('pt') ? 'pt' : 'en';
	const colorScheme: DocEditorProps['colorScheme'] = Theme.effectiveTheme === ThemeTypes.LIGHT ? 'light' : 'dark';

	const markTouched = () => {
		touched.current = true;
	};

	const iconButton = (
		<button
			type="button"
			className={styles.iconButton}
			aria-label={i18n._(PAGE_TEXT.iconLabel)}
			disabled={!detail.can.edit}
			data-flx="forge.docs.page-view.open-page.icon-button"
		>
			{icon ? (
				<span aria-hidden data-flx="forge.docs.page-view.open-page.span">
					{icon}
				</span>
			) : (
				<SmileyIcon
					size={28}
					aria-hidden
					className={styles.mutedIcon}
					data-flx="forge.docs.page-view.open-page.smiley-icon"
				/>
			)}
		</button>
	);

	return (
		<article className={styles.page} data-flx="forge.docs.page-view.open-page.page">
			<div className={styles.pageTop} data-flx="forge.docs.page-view.open-page.page-top">
				<Breadcrumb slug={slug} path={path} data-flx="forge.docs.page-view.open-page.breadcrumb" />
				<span className={styles.saveStatus} role="status" data-flx="forge.docs.page-view.open-page.save-status">
					{statusText}
				</span>
				<Button
					variant="ghost"
					small
					square
					icon={<DotsThreeIcon size={18} weight="bold" data-flx="forge.docs.page-view.open-page.dots-three-icon" />}
					aria-label={i18n._(PAGE_TEXT.actions)}
					onClick={(event: React.MouseEvent) =>
						openPageMenu(event, i18n, {
							slug,
							page: node,
							openId: pageId,
							rights: {
								edit: detail.can.edit,
								create: detail.can.create,
								archive: detail.can.archive,
								restrict: detail.can.restrict,
							},
							onAccessSaved: (access) => setDetail((was) => ({...was, access})),
						})
					}
					data-flx="forge.docs.page-view.open-page.button.open-page-menu"
				/>
			</div>

			{conflict && (
				<div className={styles.conflict} role="alert" data-flx="forge.docs.page-view.open-page.conflict">
					<WarningIcon size={18} aria-hidden data-flx="forge.docs.page-view.open-page.warning-icon" />
					<span className={styles.conflictText} data-flx="forge.docs.page-view.open-page.conflict-text">
						{i18n._(PAGE_TEXT.conflict, {name: conflict.name})}
					</span>
					<Button
						variant="secondary"
						small
						submitting={reloading}
						onClick={() => void loadTheirs()}
						data-flx="forge.docs.page-view.open-page.button.load-theirs"
					>
						{i18n._(PAGE_TEXT.loadTheirs)}
					</Button>
					<Button
						variant="primary"
						small
						disabled={reloading}
						onClick={keepMine}
						data-flx="forge.docs.page-view.open-page.button.keep-mine"
					>
						{i18n._(PAGE_TEXT.keepMine)}
					</Button>
				</div>
			)}

			<header className={styles.pageHeader} data-flx="forge.docs.page-view.open-page.page-header">
				{detail.can.edit ? (
					<Popout
						position="bottom-start"
						render={({onClose}) => (
							<div className={styles.iconPicker} data-flx="forge.docs.page-view.open-page.icon-picker">
								{icon && (
									<Button
										variant="ghost"
										small
										onClick={() => {
											onClose();
											void chooseIcon(null);
										}}
										data-flx="forge.docs.page-view.open-page.button.choose-icon"
									>
										{i18n._(PAGE_TEXT.removeIcon)}
									</Button>
								)}
								<EmojiPickerPopout
									channelId={null}
									handleSelect={(emoji: FlatEmoji) => {
										if (emoji.surrogates) void chooseIcon(emoji.surrogates);
									}}
									onClose={onClose}
									data-flx="forge.docs.page-view.open-page.emoji-picker-popout"
								/>
							</div>
						)}
						data-flx="forge.docs.page-view.open-page.popout"
					>
						{iconButton}
					</Popout>
				) : (
					icon && (
						<span className={styles.iconStatic} aria-hidden data-flx="forge.docs.page-view.open-page.icon-static">
							{icon}
						</span>
					)
				)}
				{editable ? (
					<input
						className={styles.titleInput}
						value={title}
						maxLength={PAGE_LIMITS.title}
						aria-label={i18n._(PAGE_TEXT.titleLabel)}
						placeholder={i18n._(DOCS_TEXT.untitled)}
						onChange={(event) => {
							setTitle(event.target.value);
							titleRef.current = event.target.value;
							schedule();
						}}
						onKeyDown={(event) => {
							if (event.key === 'Enter') {
								event.preventDefault();
								event.currentTarget.blur();
							}
						}}
						onBlur={flush}
						data-flx="forge.docs.page-view.open-page.title-input.flush"
					/>
				) : (
					<h1 className={styles.titleStatic} data-flx="forge.docs.page-view.open-page.title-static">
						{title || i18n._(DOCS_TEXT.untitled)}
					</h1>
				)}
			</header>
			{iconError && <ErrorLine data-flx="forge.docs.page-view.open-page.error-line">{iconError}</ErrorLine>}
			{!detail.can.edit && !unopenable && (
				<p className={styles.muted} data-flx="forge.docs.page-view.open-page.muted">
					{i18n._(PAGE_TEXT.readOnly)}
				</p>
			)}

			{/* biome-ignore lint/a11y/noStaticElementInteractions: only notes that the person did something in the editor */}
			<div
				className={styles.editorArea}
				onKeyDownCapture={markTouched}
				onPointerDownCapture={markTouched}
				onPasteCapture={markTouched}
				onDropCapture={markTouched}
				onCutCapture={markTouched}
				onBlur={(event) => {
					if (!event.currentTarget.contains(event.relatedTarget as Node | null)) flush();
				}}
				data-flx="forge.docs.page-view.open-page.editor-area"
			>
				{unopenable ? (
					<Unopenable text={fallbackText} data-flx="forge.docs.page-view.open-page.unopenable" />
				) : (
					<EditorBoundary
						key={document_.key}
						fallback={<Unopenable text={fallbackText} data-flx="forge.docs.page-view.open-page.unopenable--2" />}
						onFailed={() => setEditorFailed(true)}
						data-flx="forge.docs.page-view.open-page.editor-boundary"
					>
						<DocEditor
							pageId={pageId}
							initialContent={document_.content ?? []}
							editable={editable}
							language={language}
							colorScheme={colorScheme}
							references={references}
							mentions={mentions}
							uploadImage={upload}
							resolveImage={resolve}
							onReady={onReady}
							onChange={onEditorChange}
							data-flx="forge.docs.page-view.open-page.doc-editor"
						/>
					</EditorBoundary>
				)}
			</div>

			<PageList
				slug={slug}
				title={i18n._(PAGE_TEXT.children)}
				pages={children}
				data-flx="forge.docs.page-view.open-page.page-list"
			/>
			<PageList
				slug={slug}
				title={i18n._(PAGE_TEXT.linkedFrom)}
				pages={detail.linked_from.map(live)}
				data-flx="forge.docs.page-view.open-page.page-list--2"
			/>
			{(canReadCards || detail.cards.length > 0) && (
				<LinkedCards
					slug={slug}
					pageId={pageId}
					projectKey={detail.project.key}
					cards={detail.cards}
					canLink={detail.can.link_cards}
					onChange={(cards: Array<PageCard>) => setDetail((was) => ({...was, cards}))}
					data-flx="forge.docs.page-view.open-page.linked-cards"
				/>
			)}
		</article>
	);
});
