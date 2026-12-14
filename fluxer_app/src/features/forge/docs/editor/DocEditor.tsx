// SPDX-License-Identifier: AGPL-3.0-or-later

// The one place BlockNote lives. Loaded on its own (PageView.tsx imports it lazily), so the editor, Mantine and
// ProseMirror stay out of the main bundle, and so do their styles.
//
// The editor works on its own JSON, never on HTML, and what it produces isn't trusted: the bridge checks every save
// against an allow-list (forge_bridge/src/projects/Blocks.ts). The schema (DocEditorSchema.tsx) is that same list, so
// nothing the menus offer can be refused on save.
//
// Three menus open while typing:
//   /    the blocks a page may contain, and Forge's own: a page link on its own line, a page or card mention, and the
//        feature page's sections
//   [[   the project's pages, narrowed by what is typed: choosing one mentions it in the sentence
//   @    the project's cards, the same way (when the person can see the board)

import '@blocknote/mantine/style.css';
import type {DocEditorProps} from '@app/features/forge/docs/DocEditorTypes';
import {featureSectionBlocks, isAllowedLink, matchCards, matchPages, pathTo} from '@app/features/forge/docs/DocHelpers';
import {EDITOR_TEXT} from '@app/features/forge/docs/DocsText';
import styles from '@app/features/forge/docs/editor/DocEditor.module.css';
import {docSchema} from '@app/features/forge/docs/editor/DocEditorSchema';
import {ReferencesProvider} from '@app/features/forge/docs/editor/DocReferences';
import {filterSuggestionItems, insertOrUpdateBlockForSlashMenu, type PartialBlock} from '@blocknote/core';
import {SuggestionMenu} from '@blocknote/core/extensions';
import {en, pt} from '@blocknote/core/locales';
import {BlockNoteView, type Theme} from '@blocknote/mantine';
import {
	BlockNoteContext,
	type DefaultReactSuggestionItem,
	FilePanelController,
	type FilePanelProps,
	FormattingToolbar,
	FormattingToolbarController,
	getDefaultReactSlashMenuItems,
	getFormattingToolbarItems,
	SuggestionMenuController,
	UploadTab,
	useComponentsContext,
	useCreateBlockNote,
	useDictionary,
} from '@blocknote/react';
import {useLingui} from '@lingui/react/macro';
import {FileTextIcon, LayoutIcon, LinkSimpleIcon, SquaresFourIcon} from '@phosphor-icons/react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';

type Block = PartialBlock<
	typeof docSchema.blockSchema,
	typeof docSchema.inlineContentSchema,
	typeof docSchema.styleSchema
>;

/** The editor's own "/" items the bridge would refuse (their blocks aren't in the schema either). */
const NOT_IN_SLASH_MENU = new Set(['video', 'audio', 'file', 'toggle_list']);

const PAGE_TRIGGER = '[[';
const CARD_TRIGGER = '@';
const ICON = {size: 18, 'aria-hidden': true} as const;

// The app's own colours, so the editor follows the theme (Fluxer's CSS variables).
const THEME: Theme = {
	colors: {
		editor: {text: 'var(--text-primary)', background: 'transparent'},
		menu: {text: 'var(--text-primary)', background: 'var(--background-secondary)'},
		tooltip: {text: 'var(--text-primary)', background: 'var(--background-tertiary)'},
		hovered: {text: 'var(--text-primary)', background: 'var(--background-modifier-hover)'},
		selected: {text: 'var(--text-on-brand-primary, #ffffff)', background: 'var(--brand-primary)'},
		disabled: {text: 'var(--text-secondary)', background: 'var(--background-secondary)'},
		shadow: 'rgba(0, 0, 0, 0.35)',
		border: 'var(--background-modifier-accent)',
		sideMenu: 'var(--text-secondary)',
	},
	borderRadius: 6,
	fontFamily: 'var(--font-sans)',
};

/**
 * An image comes from an upload and from nowhere else: the bridge refuses any address but its own. So the panel on
 * an image block has the editor's Upload tab and not its Embed tab (which asks for an address).
 */
function UploadPanel({blockId}: FilePanelProps) {
	const Components = useComponentsContext();
	const dictionary = useDictionary();
	const [loading, setLoading] = useState(false);
	if (!Components) return null;
	const name = dictionary.file_panel.upload.title;
	return (
		<Components.FilePanel.Root
			className="bn-panel"
			defaultOpenTab={name}
			openTab={name}
			setOpenTab={() => {}}
			loading={loading}
			tabs={[
				{
					name,
					tabPanel: (
						<UploadTab
							blockId={blockId}
							setLoading={setLoading}
							data-flx="forge.docs.editor.doc-editor.upload-panel.upload-tab"
						/>
					),
				},
			]}
			data-flx="forge.docs.editor.doc-editor.upload-panel.components-file-panel-root"
		/>
	);
}

/** The formatting toolbar without "Replace image", which opens the panel with the Embed tab. */
function Toolbar() {
	return (
		<FormattingToolbar data-flx="forge.docs.editor.doc-editor.toolbar.formatting-toolbar">
			{getFormattingToolbarItems().filter((item) => item.key !== 'replaceFileButton')}
		</FormattingToolbar>
	);
}

export default function DocEditor({
	pageId,
	initialContent,
	editable,
	language,
	colorScheme,
	references,
	mentions,
	uploadImage,
	resolveImage,
	onReady,
	onChange,
}: DocEditorProps) {
	const {i18n} = useLingui();
	// The editor is made once per page; what it calls is whatever the page view handed in last.
	const latest = useRef({uploadImage, resolveImage, mentions, pageId});
	useEffect(() => {
		latest.current = {uploadImage, resolveImage, mentions, pageId};
	}, [uploadImage, resolveImage, mentions, pageId]);

	const editor = useCreateBlockNote({
		schema: docSchema,
		// An empty page starts with the editor's own empty paragraph.
		initialContent: initialContent.length > 0 ? (initialContent as Array<Block>) : undefined,
		dictionary: language === 'pt' ? pt : en,
		// The bridge's own rule: the web, a mail address, or a path of the app under /channels/.
		links: {isValidLink: isAllowedLink},
		domAttributes: {
			editor: {role: 'textbox', 'aria-multiline': 'true', 'aria-label': i18n._(EDITOR_TEXT.content)},
		},
		uploadFile: (file) => latest.current.uploadImage(file),
		resolveFileUrl: (url) => latest.current.resolveImage(url),
	});

	useEffect(() => {
		// Through JSON: the editor's own objects carry `undefined` values and aren't to be shared.
		onReady({getContent: () => JSON.parse(JSON.stringify(editor.document)) as Array<unknown>});
	}, [editor, onReady]);

	// "/page link" opens the [[ menu to put a page on a line of its own; typing [[ mentions one in the sentence.
	const pageRow = useRef(false);

	const openMenu = useCallback(
		(trigger: string) =>
			editor
				.getExtension(SuggestionMenu)
				?.openSuggestionMenu(trigger, {deleteTriggerCharacter: true, ignoreQueryLength: true}),
		[editor],
	);

	const slashItems = useCallback((): Array<DefaultReactSuggestionItem> => {
		const own = getDefaultReactSlashMenuItems(editor).filter(
			(item) => !NOT_IN_SLASH_MENU.has((item as {key?: string}).key ?? ''),
		);
		const group = i18n._(EDITOR_TEXT.forgeGroup);
		const forge: Array<DefaultReactSuggestionItem> = [
			{
				title: i18n._(EDITOR_TEXT.pageRow),
				subtext: i18n._(EDITOR_TEXT.pageRowHint),
				aliases: ['page', 'link', 'subpage', 'pagina', 'página'],
				group,
				icon: <LinkSimpleIcon {...ICON} data-flx="forge.docs.editor.doc-editor.slash-items.link-simple-icon" />,
				onItemClick: () => {
					pageRow.current = true;
					openMenu(PAGE_TRIGGER);
				},
			},
			{
				title: i18n._(EDITOR_TEXT.mentionPage),
				subtext: i18n._(EDITOR_TEXT.mentionPageHint),
				aliases: ['mention', 'page', 'mencionar', '[['],
				badge: PAGE_TRIGGER,
				group,
				icon: <FileTextIcon {...ICON} data-flx="forge.docs.editor.doc-editor.slash-items.file-text-icon" />,
				onItemClick: () => {
					pageRow.current = false;
					openMenu(PAGE_TRIGGER);
				},
			},
			...(latest.current.mentions.cards
				? [
						{
							title: i18n._(EDITOR_TEXT.mentionCard),
							subtext: i18n._(EDITOR_TEXT.mentionCardHint),
							aliases: ['card', 'task', 'cartao', 'cartão', '@'],
							badge: CARD_TRIGGER,
							group,
							icon: <SquaresFourIcon {...ICON} data-flx="forge.docs.editor.doc-editor.slash-items.squares-four-icon" />,
							onItemClick: () => openMenu(CARD_TRIGGER),
						},
					]
				: []),
			{
				title: i18n._(EDITOR_TEXT.featureSections),
				subtext: i18n._(EDITOR_TEXT.featureSectionsHint),
				aliases: ['feature', 'template', 'sections', 'spec', 'modelo'],
				group,
				icon: <LayoutIcon {...ICON} data-flx="forge.docs.editor.doc-editor.slash-items.layout-icon" />,
				onItemClick: () => {
					const [first, ...rest] = featureSectionBlocks() as Array<Block>;
					const placed = insertOrUpdateBlockForSlashMenu(editor, first);
					editor.insertBlocks(rest, placed, 'after');
				},
			},
		];
		return [...own, ...forge];
	}, [editor, i18n, openMenu]);

	const pageItems = useCallback(
		async (query: string): Promise<Array<DefaultReactSuggestionItem>> => {
			const {mentions: source, pageId: openId} = latest.current;
			const pages = source.pages();
			const group = i18n._(EDITOR_TEXT.pagesGroup);
			return matchPages(pages, query, openId).map((page) => {
				const above = pathTo(pages, page.id)
					.slice(0, -1)
					.map((ancestor) => ancestor.title);
				return {
					title: page.title,
					subtext: above.length > 0 ? above.join(' / ') : i18n._(EDITOR_TEXT.topLevel),
					group,
					icon: page.icon ? (
						<span aria-hidden data-flx="forge.docs.editor.doc-editor.page-items.span">
							{page.icon}
						</span>
					) : (
						<FileTextIcon {...ICON} data-flx="forge.docs.editor.doc-editor.page-items.file-text-icon" />
					),
					onItemClick: () => {
						if (pageRow.current) {
							pageRow.current = false;
							insertOrUpdateBlockForSlashMenu(editor, {type: 'pageLink', props: {pageId: page.id}});
						} else {
							editor.insertInlineContent([{type: 'pageMention', props: {pageId: page.id}}, ' ']);
						}
					},
				};
			});
		},
		[editor, i18n],
	);

	const cardItems = useCallback(
		async (query: string): Promise<Array<DefaultReactSuggestionItem>> => {
			const load = latest.current.mentions.cards;
			if (!load) return [];
			let board: Awaited<ReturnType<typeof load>>;
			try {
				board = await load();
			} catch {
				return [];
			}
			const group = i18n._(EDITOR_TEXT.cardsGroup);
			return matchCards(board.cards, query).map((card) => ({
				title: `${card.ref} ${card.title}`,
				subtext: board.stages.find((stage) => stage.id === card.stage)?.name ?? card.stage,
				group,
				icon: <SquaresFourIcon {...ICON} data-flx="forge.docs.editor.doc-editor.card-items.squares-four-icon" />,
				onItemClick: () => editor.insertInlineContent([{type: 'cardMention', props: {cardId: card.id}}, ' ']),
			}));
		},
		[editor, i18n],
	);

	// Screen readers: the open menu gets a name, and the text box loses "expanded" (a text box can't be expanded).
	const frame = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const root = frame.current;
		if (!root) return;
		const names: Record<string, string> = {
			'/': i18n._(EDITOR_TEXT.menuBlocks),
			[PAGE_TRIGGER]: i18n._(EDITOR_TEXT.menuPages),
			[CARD_TRIGGER]: i18n._(EDITOR_TEXT.menuCards),
		};
		const tidy = () => {
			root.querySelector('[role="textbox"][aria-expanded]')?.removeAttribute('aria-expanded');
			const menu = root.ownerDocument.getElementById('bn-suggestion-menu');
			if (menu && !menu.hasAttribute('aria-label')) {
				const trigger = editor.getExtension(SuggestionMenu)?.store.state?.triggerCharacter ?? '';
				if (names[trigger]) menu.setAttribute('aria-label', names[trigger]);
			}
		};
		const observer = new MutationObserver(tidy);
		observer.observe(root, {subtree: true, childList: true, attributes: true, attributeFilter: ['aria-expanded']});
		tidy();
		return () => observer.disconnect();
	}, [editor, i18n]);

	const context = useMemo(() => ({colorSchemePreference: colorScheme}), [colorScheme]);

	return (
		<div ref={frame} className={styles.frame} data-flx="forge.docs.editor.doc-editor.frame">
			<ReferencesProvider value={references} data-flx="forge.docs.editor.doc-editor.references-provider">
				<BlockNoteContext.Provider value={context} data-flx="forge.docs.editor.doc-editor.block-note-context-provider">
					<BlockNoteView
						editor={editor}
						editable={editable}
						theme={THEME}
						slashMenu={false}
						filePanel={false}
						formattingToolbar={false}
						onChange={onChange}
						className={styles.editor}
						data-flx="forge.docs.editor.doc-editor.editor"
					>
						<FilePanelController
							filePanel={UploadPanel}
							data-flx="forge.docs.editor.doc-editor.file-panel-controller"
						/>
						<FormattingToolbarController
							formattingToolbar={Toolbar}
							data-flx="forge.docs.editor.doc-editor.formatting-toolbar-controller"
						/>
						<SuggestionMenuController
							triggerCharacter="/"
							getItems={async (query) => filterSuggestionItems(slashItems(), query)}
							data-flx="forge.docs.editor.doc-editor.suggestion-menu-controller"
						/>
						<SuggestionMenuController
							triggerCharacter={PAGE_TRIGGER}
							getItems={pageItems}
							// Typed: a mention in the sentence, whatever the "/" menu asked for before.
							shouldOpen={() => {
								pageRow.current = false;
								return true;
							}}
							data-flx="forge.docs.editor.doc-editor.suggestion-menu-controller--2"
						/>
						{mentions.cards && (
							<SuggestionMenuController
								triggerCharacter={CARD_TRIGGER}
								getItems={cardItems}
								// Not in the middle of a word: the @ in a mail address is an @.
								shouldOpen={(tr) => {
									const from = tr.selection.$from;
									const before = from.parent.textBetween(0, from.parentOffset, undefined, '￼');
									return before === '' || /\s$/.test(before);
								}}
								data-flx="forge.docs.editor.doc-editor.suggestion-menu-controller--3"
							/>
						)}
					</BlockNoteView>
				</BlockNoteContext.Provider>
			</ReferencesProvider>
		</div>
	);
}
