// SPDX-License-Identifier: AGPL-3.0-or-later

import {CardMentionChip, PageLinkRow, PageMentionChip} from '@app/features/forge/docs/editor/DocReferences';
import {BlockNoteSchema, defaultBlockSpecs, defaultInlineContentSpecs} from '@blocknote/core';
import {createReactBlockSpec, createReactInlineContentSpec} from '@blocknote/react';

/**
 * What a page may contain, as the editor knows it: the editor's own blocks that the bridge allows
 * (forge_bridge/src/projects/Blocks.ts, ALLOWED_BLOCK_TYPES), and Forge's three references, the same as the website's
 * (components/hub/docs/editor-schema.tsx), so its pages open here unchanged:
 *
 *   a block       pageLink     {pageId}   a page on a line of its own
 *   inline items  pageMention  {pageId}   a page mentioned in a sentence
 *                 cardMention  {cardId}   a card mentioned in a sentence
 *
 * Each stores the id and nothing else; what it shows is looked up when it is drawn (DocReferences.tsx). Audio,
 * video, file and toggle-list blocks are left out: the bridge refuses them.
 */

const {paragraph, heading, bulletListItem, numberedListItem, checkListItem, quote, codeBlock, table, image, divider} =
	defaultBlockSpecs;

// A reference's one prop is its id. The editor wants a default for every prop; an empty id refers to nothing and the
// bridge refuses it (it asks for a UUID), so nothing here ever saves one.
const pageLink = createReactBlockSpec(
	{type: 'pageLink', propSchema: {pageId: {default: ''}}, content: 'none'},
	{
		render: ({block}) => (
			<PageLinkRow pageId={block.props.pageId} data-flx="forge.docs.editor.doc-editor-schema.page-link-row" />
		),
	},
);

const pageMention = createReactInlineContentSpec(
	{type: 'pageMention', propSchema: {pageId: {default: ''}}, content: 'none'},
	{
		render: ({inlineContent}) => (
			<PageMentionChip
				pageId={inlineContent.props.pageId}
				data-flx="forge.docs.editor.doc-editor-schema.page-mention-chip"
			/>
		),
	},
);

const cardMention = createReactInlineContentSpec(
	{type: 'cardMention', propSchema: {cardId: {default: ''}}, content: 'none'},
	{
		render: ({inlineContent}) => (
			<CardMentionChip
				cardId={inlineContent.props.cardId}
				data-flx="forge.docs.editor.doc-editor-schema.card-mention-chip"
			/>
		),
	},
);

export const docSchema = BlockNoteSchema.create({
	blockSpecs: {
		paragraph,
		heading,
		bulletListItem,
		numberedListItem,
		checkListItem,
		quote,
		codeBlock,
		table,
		image,
		divider,
		pageLink: pageLink(),
	},
	inlineContentSpecs: {...defaultInlineContentSpecs, pageMention, cardMention},
});
