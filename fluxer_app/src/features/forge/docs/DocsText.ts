// SPDX-License-Identifier: AGPL-3.0-or-later

import type {PageLevel} from '@app/features/forge/docs/DocTypes';
import type {MessageDescriptor} from '@lingui/core';
import {msg} from '@lingui/core/macro';

const DOCS =
	'In Docs, a Forge HUB project’s wiki: a tree of pages (design documents, specs, notes) written in a rich text editor, each of which can link to other pages and to cards of the project’s Kanban board. Forge is a product name.';
const TREE = `In the list of a project’s pages on the left of Docs. ${DOCS}`;
const PAGE = `On one open page of Docs: its title, its content and what is linked to it. ${DOCS}`;
const EDITOR = `Inside the rich text editor of a page of Docs, where [[ mentions a page and @ mentions a card. ${DOCS}`;
const DIALOG = `In a dialog about one page of Docs. ${DOCS}`;
const ACCESS = `In the dialog that restricts who may open or edit one page of Docs (and the pages inside it), like Notion’s page sharing. Roles are a project’s roles, such as Lead or Developer. ${DOCS}`;

export const DOCS_TEXT = {
	tab: msg({message: 'Docs', comment: `Tab of a project with its pages, next to Board and Settings. ${DOCS}`}),
	loading: msg({message: 'Loading the pages…', comment: `Shown while the list of pages loads. ${DOCS}`}),
	loadFailed: msg({message: 'The pages couldn’t load', comment: `Title when the list of pages didn't load. ${DOCS}`}),
	emptyTitle: msg({message: 'No pages yet', comment: `Title shown when a project has no page. ${DOCS}`}),
	emptyBody: msg({
		message: 'Pages hold the project’s design documents, specs and notes, and link to its cards.',
		comment: `Body shown when a project has no page. ${DOCS}`,
	}),
	emptyReadOnly: msg({
		message: 'Nobody has written a page here yet.',
		comment: `Shown when a project has no page and the person may not create one. ${DOCS}`,
	}),
	createFirst: msg({
		message: 'Create the first page',
		comment: `Button shown when a project has no page yet. ${DOCS}`,
	}),
	pickPage: msg({
		message: 'Choose a page from the list, or search for one.',
		comment: `Shown on the right when no page is open yet. ${DOCS}`,
	}),
	untitled: msg({message: 'Untitled', context: 'forge-page', comment: `A page with no title. ${DOCS}`}),
	restricted: msg({
		message: 'Restricted',
		context: 'forge-page',
		comment: `Mark on a page that only some roles or people may open. ${DOCS}`,
	}),
};

export const TREE_TEXT = {
	label: msg({message: 'Pages', context: 'forge-docs', comment: `Accessible label of the tree of pages. ${TREE}`}),
	newPage: msg({message: 'New page', comment: `Button that creates a top-level page. ${TREE}`}),
	addInside: msg({
		message: 'Add a page inside {title}',
		comment: `Accessible label of the + button on a page's row. {title} is the page's title. ${TREE}`,
	}),
	expand: msg({message: 'Show the pages inside {title}', comment: `Accessible label of a row's arrow. ${TREE}`}),
	collapse: msg({message: 'Hide the pages inside {title}', comment: `Accessible label of a row's arrow. ${TREE}`}),
	actions: msg({
		message: 'Actions for {title}',
		comment: `Accessible label of the ⋯ button of a page's row. {title} is the page's title. ${TREE}`,
	}),
	archived: msg({message: 'Archived pages', comment: `Button that lists the project's archived pages. ${TREE}`}),
	moveFailed: msg({
		message: 'The page couldn’t be moved.',
		comment: `Shown under the tree when dragging a page failed and the server sent no explanation. ${TREE}`,
	}),
	dismiss: msg({message: 'Dismiss', context: 'forge-docs', comment: `Button that hides an error message. ${TREE}`}),
	searchLabel: msg({
		message: 'Search this project’s pages and cards',
		comment: `Accessible label of the search box above the tree. ${TREE}`,
	}),
	searchPlaceholder: msg({
		message: 'Search pages and cards',
		comment: `Placeholder of the search box above the tree. ${TREE}`,
	}),
	searching: msg({message: 'Searching…', context: 'forge-docs', comment: `Shown while a search runs. ${TREE}`}),
	noResults: msg({
		message: 'Nothing found for “{query}”.',
		comment: `Shown when a search finds nothing. {query} is what was typed. ${TREE}`,
	}),
	searchFailed: msg({
		message: 'The search didn’t work. Try again in a moment.',
		comment: `Shown when a search failed and the server sent no explanation. ${TREE}`,
	}),
	resultsLabel: msg({message: 'Search results', comment: `Accessible label of the list of search results. ${TREE}`}),
	cardResult: msg({
		message: 'Card · {stage}',
		comment: `Kind of a search result that is a card of the board, with its stage (such as In progress). ${TREE}`,
	}),
};

export const PAGE_TEXT = {
	loading: msg({message: 'Loading the page…', comment: `Shown while a page loads. ${PAGE}`}),
	loadFailed: msg({message: 'The page couldn’t load', comment: `Title when a page didn't load. ${PAGE}`}),
	pathLabel: msg({message: 'Where this page is', comment: `Accessible label of the breadcrumb above a page. ${PAGE}`}),
	titleLabel: msg({message: 'Page title', comment: `Accessible label of the title field of a page. ${PAGE}`}),
	iconLabel: msg({
		message: 'Change the icon',
		comment: `Accessible label of the emoji button beside the title. ${PAGE}`,
	}),
	removeIcon: msg({message: 'Remove the icon', comment: `Button that clears a page's emoji. ${PAGE}`}),
	iconFailed: msg({
		message: 'The icon couldn’t be changed.',
		comment: `Error when changing a page's emoji failed and the server sent no explanation. ${PAGE}`,
	}),
	actions: msg({message: 'Page actions', comment: `Accessible label of the ⋯ button beside a page's title. ${PAGE}`}),
	readOnly: msg({
		message: 'You can read this page, but not change it.',
		comment: `Shown above a page the person may not edit. ${PAGE}`,
	}),
	editedBy: msg({
		message: 'Last edited by {name}, {date}',
		comment: `Who saved a page last and when. {date} is a date and time. ${PAGE}`,
	}),
	saving: msg({message: 'Saving…', context: 'forge-page', comment: `Save status of a page while it saves. ${PAGE}`}),
	unsaved: msg({message: 'Unsaved changes', comment: `Save status of a page with changes not yet saved. ${PAGE}`}),
	saveFailed: msg({
		message: 'Couldn’t save: {reason}',
		comment: `Save status when a save failed. {reason} is the server's explanation, a sentence. ${PAGE}`,
	}),
	saveFailedPlain: msg({
		message: 'The page couldn’t be saved.',
		comment: `The reason in "Couldn't save" when the server sent no explanation. ${PAGE}`,
	}),
	gone: msg({message: 'This page no longer exists.', comment: `Shown when a page was archived meanwhile. ${PAGE}`}),
	conflict: msg({
		message: '{name} saved this page after you opened it. Your changes aren’t saved yet.',
		comment: `Banner when someone else saved the page while the person was editing it. ${PAGE}`,
	}),
	loadTheirs: msg({
		message: 'Load their version',
		comment: `Button in the conflict banner that drops the person's changes and shows the other save. ${PAGE}`,
	}),
	keepMine: msg({
		message: 'Keep mine',
		comment: `Button in the conflict banner that saves the person's version over the other one. ${PAGE}`,
	}),
	unopenable: msg({
		message: 'This page’s content can’t be opened in the editor, so it is shown as text, read only.',
		comment: `Note shown instead of the editor when a page's stored content can't be opened. ${PAGE}`,
	}),
	noText: msg({
		message: 'This page has no text.',
		comment: `Shown when a page can't be opened and has no text. ${PAGE}`,
	}),
	editorLoading: msg({message: 'Loading the editor…', comment: `Shown while the page editor loads. ${PAGE}`}),
	children: msg({message: 'Pages inside', comment: `Heading of the list of a page's sub-pages. ${PAGE}`}),
	linkedFrom: msg({
		message: 'Linked from',
		comment: `Heading of the list of pages that link to or mention this page. ${PAGE}`,
	}),
	copyLink: msg({
		message: 'Copy link',
		context: 'forge-page',
		comment: `Menu item that copies a page's address. ${PAGE}`,
	}),
	rename: msg({message: 'Rename', context: 'forge-page', comment: `Menu item that renames a page. ${PAGE}`}),
	moveTo: msg({message: 'Move to…', comment: `Menu item that moves a page under another one. ${PAGE}`}),
	moveUp: msg({
		message: 'Move up',
		context: 'forge-page',
		comment: `Menu item that moves a page above its previous sibling. ${PAGE}`,
	}),
	moveDown: msg({
		message: 'Move down',
		context: 'forge-page',
		comment: `Menu item that moves a page below its next sibling. ${PAGE}`,
	}),
	addInside: msg({message: 'Add a page inside', comment: `Menu item that creates a sub-page. ${PAGE}`}),
	restrict: msg({
		message: 'Page access…',
		comment: `Menu item that opens the dialog restricting who may open a page. ${PAGE}`,
	}),
	archive: msg({message: 'Archive', context: 'forge-page', comment: `Menu item that archives a page. ${PAGE}`}),
};

export const CARDS_TEXT = {
	title: msg({message: 'Linked cards', comment: `Heading of the cards of the board linked to a page. ${PAGE}`}),
	none: msg({message: 'No cards are linked to this page.', comment: `Shown when a page has no linked card. ${PAGE}`}),
	numberLabel: msg({
		message: 'Card to link',
		comment: `Accessible label of the field where the person types a card number to link to the page. ${PAGE}`,
	}),
	numberPlaceholder: msg({
		message: 'Card number, like {example}',
		comment: `Placeholder of the card number field. {example} is a card reference such as CRXBRA-12. ${PAGE}`,
	}),
	link: msg({message: 'Link', context: 'forge-card', comment: `Button that links a card to the page. ${PAGE}`}),
	unlink: msg({message: 'Unlink', comment: `Button that takes a card off the page (the card stays). ${PAGE}`}),
	unlinkLabel: msg({
		message: 'Unlink {ref}',
		comment: `Accessible label of the Unlink button. {ref} is a card reference such as CRXBRA-12. ${PAGE}`,
	}),
	numberInvalid: msg({
		message: 'Type the number of a card of this project, like {example}.',
		comment: `Error for a card number that can't be read. {example} is a card reference such as CRXBRA-12. ${PAGE}`,
	}),
	failed: msg({
		message: 'That didn’t work. Try again in a moment.',
		context: 'forge-page',
		comment: `Error when linking or unlinking a card failed and the server sent no explanation. ${PAGE}`,
	}),
	blocked: msg({message: 'Blocked', context: 'forge-page', comment: `Badge on a linked card that is blocked. ${PAGE}`}),
	unassigned: msg({
		message: 'Unassigned',
		context: 'forge-page',
		comment: `Shown for a linked card with nobody assigned. ${PAGE}`,
	}),
	open: msg({message: 'Open {ref}', comment: `Accessible label of a linked card's row, which opens the card. ${PAGE}`}),
};

export const EDITOR_TEXT = {
	content: msg({message: 'Page content', comment: `Accessible label of the editor of a page. ${EDITOR}`}),
	pagesGroup: msg({
		message: 'Pages',
		context: 'forge-editor',
		comment: `Heading of the pages in the [[ menu. ${EDITOR}`,
	}),
	cardsGroup: msg({
		message: 'Cards',
		context: 'forge-editor',
		comment: `Heading of the cards in the @ menu. ${EDITOR}`,
	}),
	forgeGroup: msg({
		message: 'Pages and cards',
		comment: `Heading of Forge's own items in the / menu (links to pages, card mentions). ${EDITOR}`,
	}),
	topLevel: msg({message: 'Top level', comment: `Where a page sits when it is not inside another page. ${EDITOR}`}),
	pageRow: msg({
		message: 'Page link',
		comment: `Item of the / menu that puts a link to a page on its own line. ${EDITOR}`,
	}),
	pageRowHint: msg({
		message: 'A page of this project, on a line of its own',
		comment: `Description of the Page link item of the / menu. ${EDITOR}`,
	}),
	mentionPage: msg({message: 'Mention a page', comment: `Item of the / menu that opens the [[ menu. ${EDITOR}`}),
	mentionPageHint: msg({
		message: 'Or type [[ anywhere',
		comment: `Description of the Mention a page item of the / menu. Keep [[ as is. ${EDITOR}`,
	}),
	mentionCard: msg({message: 'Mention a card', comment: `Item of the / menu that opens the @ menu. ${EDITOR}`}),
	mentionCardHint: msg({
		message: 'Or type @ anywhere',
		comment: `Description of the Mention a card item of the / menu. Keep @ as is. ${EDITOR}`,
	}),
	featureSections: msg({
		message: 'Feature page sections',
		comment: `Item of the / menu that adds the headings of a feature page. ${EDITOR}`,
	}),
	featureSectionsHint: msg({
		message: 'Objective, Scope, Behavior and the rest',
		comment: `Description of the Feature page sections item of the / menu. ${EDITOR}`,
	}),
	noAccess: msg({
		message: 'No access',
		context: 'forge-mention',
		comment: `What a mention of a page or card shows when the person may not see it. ${EDITOR}`,
	}),
	deletedPage: msg({
		message: 'Deleted page',
		comment: `What a mention of a page shows when the page was archived. ${EDITOR}`,
	}),
	menuBlocks: msg({message: 'Blocks to insert', comment: `Accessible label of the / menu. ${EDITOR}`}),
	menuPages: msg({message: 'Pages to mention', comment: `Accessible label of the [[ menu. ${EDITOR}`}),
	menuCards: msg({message: 'Cards to mention', comment: `Accessible label of the @ menu. ${EDITOR}`}),
};

export const DIALOG_TEXT = {
	newTitle: msg({
		message: 'New page',
		context: 'forge-dialog',
		comment: `Title of the dialog that creates a page. ${DIALOG}`,
	}),
	newInsideTitle: msg({
		message: 'New page inside {title}',
		comment: `Title of the dialog that creates a sub-page. {title} is the parent page's title. ${DIALOG}`,
	}),
	titleField: msg({message: 'Title', context: 'forge-page', comment: `Label of a page's title field. ${DIALOG}`}),
	template: msg({message: 'Starts with', comment: `Label of the choice of what a new page contains. ${DIALOG}`}),
	blank: msg({message: 'Blank page', comment: `Template: an empty page. ${DIALOG}`}),
	blankHint: msg({message: 'An empty page.', comment: `Description of the Blank page template. ${DIALOG}`}),
	feature: msg({message: 'Feature page', comment: `Template: the sections of a feature specification. ${DIALOG}`}),
	featureHint: msg({
		message: 'Objective, Scope, Behavior, Acceptance criteria, Open questions and Linked work.',
		comment: `Description of the Feature page template. ${DIALOG}`,
	}),
	create: msg({message: 'Create page', comment: `Button that creates the page. ${DIALOG}`}),
	titleMissing: msg({message: 'A page needs a title.', comment: `Error for an empty title. ${DIALOG}`}),
	failed: msg({
		message: 'That didn’t work. Try again in a moment.',
		context: 'forge-dialog',
		comment: `Error when a change to a page failed and the server sent no explanation. ${DIALOG}`,
	}),
	renameTitle: msg({message: 'Rename page', comment: `Title of the dialog that renames a page. ${DIALOG}`}),
	renameSave: msg({message: 'Rename', context: 'forge-dialog', comment: `Button that renames the page. ${DIALOG}`}),
	moveTitle: msg({
		message: 'Move {title}',
		comment: `Title of the dialog that moves a page. {title} is the page's title. ${DIALOG}`,
	}),
	moveIntro: msg({
		message: 'It goes in last, with every page inside it.',
		comment: `Explanation in the move dialog: the page becomes the last sub-page of the place chosen. ${DIALOG}`,
	}),
	topLevel: msg({
		message: 'Top level',
		context: 'forge-dialog',
		comment: `Place for a page not inside another one. ${DIALOG}`,
	}),
	move: msg({
		message: 'Move',
		context: 'forge-dialog',
		comment: `Button that moves the page to the place chosen. ${DIALOG}`,
	}),
	archiveTitle: msg({
		message: 'Archive {title}?',
		comment: `Title of the dialog that confirms archiving a page. {title} is the page's title. ${DIALOG}`,
	}),
	archiveBody: msg({
		message:
			'{count, plural, =0 {The page leaves the tree.} one {The page and the page inside it leave the tree.} other {The page and the # pages inside it leave the tree.}} Someone who can archive pages can restore them from Archived pages.',
		comment: `Body of the dialog that confirms archiving a page. ${DIALOG}`,
	}),
	archive: msg({message: 'Archive', context: 'forge-dialog', comment: `Button that archives the page. ${DIALOG}`}),
	archivedTitle: msg({
		message: 'Archived pages',
		context: 'forge-dialog',
		comment: `Title of the list of archived pages. ${DIALOG}`,
	}),
	archivedLoading: msg({message: 'Loading archived pages…', comment: `Shown while archived pages load. ${DIALOG}`}),
	archivedEmpty: msg({message: 'No page is archived.', comment: `Shown when there is no archived page. ${DIALOG}`}),
	archivedBy: msg({
		message: 'Archived by {name}, {date}',
		comment: `Who archived a page and when. {date} is a date and time. ${DIALOG}`,
	}),
	archivedIn: msg({
		message: 'In {path}',
		comment: `Where an archived page was. {path} is a list of page titles separated by slashes. ${DIALOG}`,
	}),
	restore: msg({
		message: 'Restore',
		context: 'forge-dialog',
		comment: `Button that brings an archived page back. ${DIALOG}`,
	}),
};

export const ACCESS_TEXT = {
	title: msg({message: 'Page access', comment: `Title of the dialog. ${ACCESS}`}),
	restricted: msg({message: 'Only these roles and people', comment: `Switch that turns the restriction on. ${ACCESS}`}),
	restrictedHint: msg({
		message:
			'A restriction narrows what roles allow, never widens it, and covers the pages inside this one. Whoever can restrict pages always sees it.',
		comment: `Explanation under the switch. ${ACCESS}`,
	}),
	open: msg({
		message: 'Everyone in the project who can read docs can open this page.',
		comment: `Shown when the page isn't restricted. ${ACCESS}`,
	}),
	inherited: msg({
		message: 'This page is also inside {title}, which is restricted: only people who may open that page see this one.',
		comment: `Note when a page above this one is restricted. {title} is that page's title. ${ACCESS}`,
	}),
	none: msg({
		message: 'Nobody is listed yet: only those who can restrict pages will see it.',
		comment: `Shown when the restriction is on and no role or person is listed. ${ACCESS}`,
	}),
	role: msg({message: 'Role', context: 'forge-access', comment: `Kind of an entry: a project role. ${ACCESS}`}),
	person: msg({message: 'Person', context: 'forge-access', comment: `Kind of an entry: one member. ${ACCESS}`}),
	addRole: msg({message: 'Add a role', comment: `Picker that adds a role to the list. ${ACCESS}`}),
	addPerson: msg({message: 'Add a person', comment: `Picker that adds a member to the list. ${ACCESS}`}),
	levelLabel: msg({
		message: 'What {name} may do',
		comment: `Accessible label of the read/edit choice of an entry. {name} is a role or a person. ${ACCESS}`,
	}),
	remove: msg({
		message: 'Remove {name}',
		comment: `Accessible label of the button that takes an entry off the list. ${ACCESS}`,
	}),
	membersFailed: msg({
		message: 'The members couldn’t load, so only roles can be added.',
		comment: `Shown when the member list didn't load. ${ACCESS}`,
	}),
	save: msg({message: 'Save', context: 'forge-access', comment: `Button that saves the page's access. ${ACCESS}`}),
};

export const LEVEL_TEXT: Record<PageLevel, MessageDescriptor> = {
	read: msg({message: 'Can read', comment: `Access level: may open the page. ${ACCESS}`}),
	edit: msg({message: 'Can edit', comment: `Access level: may open and change the page. ${ACCESS}`}),
};

export const CARD_PAGES_TEXT = {
	title: msg({
		message: 'Pages',
		context: 'forge-card',
		comment: `Heading of the pages of Docs linked to a card, in the dialog of one card. ${DOCS}`,
	}),
	open: msg({message: 'Open {title} in Docs', comment: `Accessible label of a linked page. ${DOCS}`}),
};
