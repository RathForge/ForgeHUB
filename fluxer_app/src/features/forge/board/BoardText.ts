// SPDX-License-Identifier: AGPL-3.0-or-later

import type {BoardFailure} from '@app/features/forge/board/BoardCommands';
import type {CardProblem} from '@app/features/forge/board/BoardHelpers';
import type {Priority, StageId} from '@app/features/forge/board/BoardTypes';
import type {I18n, MessageDescriptor} from '@lingui/core';
import {msg} from '@lingui/core/macro';

const BOARD = 'On the Forge board, the staff team’s Kanban board of cards in lanes. Forge is a product name.';

export const STAGE_TEXT: Record<StageId, MessageDescriptor> = {
	ideas: msg({message: 'Ideas', comment: `Name of the first lane, for cards that are only ideas. ${BOARD}`}),
	planned: msg({message: 'Planned', comment: `Name of the lane for cards that are planned but not started. ${BOARD}`}),
	in_progress: msg({message: 'In progress', comment: `Name of the lane for cards being worked on. ${BOARD}`}),
	review: msg({message: 'In review', comment: `Name of the lane for cards waiting for review. ${BOARD}`}),
	done: msg({message: 'Done', comment: `Name of the last lane, for finished cards. ${BOARD}`}),
};

export const PRIORITY_TEXT: Record<Priority, MessageDescriptor> = {
	low: msg({message: 'Low', comment: `Card priority: low. Also a badge on the card. ${BOARD}`}),
	normal: msg({message: 'Normal', comment: `Card priority: normal, the default. ${BOARD}`}),
	high: msg({message: 'High', comment: `Card priority: high. Also a badge on the card. ${BOARD}`}),
	urgent: msg({message: 'Urgent', comment: `Card priority: urgent. Also a badge on the card. ${BOARD}`}),
};

export const BOARD_TEXT = {
	navLabel: msg({
		message: 'Forge sections',
		comment: 'Accessible label of the list of Forge sections. Forge is a product name.',
	}),
	overview: msg({
		message: 'Overview',
		comment: 'Forge section with the staff member’s access status. Also the board tab that shows every area at once.',
	}),
	board: msg({message: 'Board', comment: `Forge section with the team’s Kanban board. ${BOARD}`}),
	openBoard: msg({message: 'Open the board', comment: `Button on the Forge overview that opens the board. ${BOARD}`}),
	areasLabel: msg({
		message: 'Areas',
		comment: `Accessible label of the row of area tabs. Areas group cards by team. ${BOARD}`,
	}),
	allAreasTitle: msg({message: 'Whole board', comment: `Heading when the Overview tab shows every area. ${BOARD}`}),
	addArea: msg({message: '+ Area', comment: `Button that adds a new area tab. Keep it short. ${BOARD}`}),
	newCard: msg({message: '+ New card', comment: `Primary button that opens the form for a new card. ${BOARD}`}),
	addCardToLane: msg({
		message: '+ Card',
		comment: `Button at the bottom of a lane that adds a card to that lane. ${BOARD}`,
	}),
	addCardToLaneLabel: msg({
		message: 'Add a card to {stage}',
		comment: `Accessible label of the + Card button in a lane. {stage} is the lane name, such as In progress. ${BOARD}`,
	}),
	searchPlaceholder: msg({
		message: 'Search title, person or tag',
		comment: `Placeholder of the search box above the lanes. ${BOARD}`,
	}),
	searchLabel: msg({message: 'Search cards', comment: `Accessible label of the search box. ${BOARD}`}),
	priorityFilterLabel: msg({
		message: 'Filter by priority',
		comment: `Accessible label of the priority filter. ${BOARD}`,
	}),
	allPriorities: msg({message: 'All priorities', comment: `Priority filter option that shows every card. ${BOARD}`}),
	listView: msg({message: 'List view', comment: `Toggle that stacks the lanes as rows. ${BOARD}`}),
	boardView: msg({message: 'Board view', comment: `Toggle that puts the lanes back side by side. ${BOARD}`}),
	connectAi: msg({
		message: 'Connect Claude or Codex',
		comment: `Button that explains how to let an AI assistant use the board. Claude and Codex are product names; keep them untranslated. ${BOARD}`,
	}),
	emptyLane: msg({message: 'No cards', comment: `Shown in a lane that has no cards matching the filters. ${BOARD}`}),
	loading: msg({message: 'Loading the board…', comment: `Shown while the board loads. ${BOARD}`}),
	loadFailed: msg({message: 'The board couldn’t load', comment: `Title when the board didn't load. ${BOARD}`}),
	loadFailedBody: msg({
		message: 'The Forge service didn’t answer. Try again in a moment.',
		comment: `Body when the board didn't load and the server sent no explanation. ${BOARD}`,
	}),
	retry: msg({message: 'Try again', comment: 'Button that retries loading the Forge page.'}),
	moveFailed: msg({
		message: 'The card couldn’t be moved.',
		comment: `Shown above the lanes when dragging a card to another lane failed and the server sent no explanation. ${BOARD}`,
	}),
	dismiss: msg({message: 'Dismiss', comment: 'Button that hides an error message on the Forge board.'}),
	linksBadge: msg({
		message: '{count, plural, one {# link} other {# links}}',
		comment: `Badge on a card with how many links it has. ${BOARD}`,
	}),
	imagesBadge: msg({
		message: '{count, plural, one {# image} other {# images}}',
		comment: `Badge on a card with how many images it has. ${BOARD}`,
	}),
	tasksBadge: msg({
		message: '{done}/{total} tasks',
		comment: `Badge on a card with how many checklist tasks are done out of all of them. ${BOARD}`,
	}),
	checklistProgress: msg({
		message: 'Checklist progress',
		comment: `Accessible label of the progress bar on a card. ${BOARD}`,
	}),
	cardOpenFailed: msg({
		message: 'The card couldn’t be opened.',
		comment: `Error when a card's details didn't load. ${BOARD}`,
	}),
};

export const AREA_TEXT = {
	title: msg({message: 'New area', comment: `Title of the dialog that adds an area tab. ${BOARD}`}),
	name: msg({message: 'Area name', comment: `Label of the area name field. ${BOARD}`}),
	create: msg({message: 'Add area', comment: `Button that creates the area. ${BOARD}`}),
	nameMissing: msg({message: 'Enter a name.', comment: `Error when the area name is empty. ${BOARD}`}),
	exists: msg({
		message: 'There is already an area with this name.',
		comment: `Error for a repeated area name. ${BOARD}`,
	}),
};

export const CARD_TEXT = {
	newTitle: msg({message: 'New card', comment: `Title of the dialog that creates a card. ${BOARD}`}),
	editTitle: msg({message: 'Edit card', comment: `Title of the dialog that edits a card. ${BOARD}`}),
	loading: msg({message: 'Loading the card…', comment: `Shown while a card's details load. ${BOARD}`}),
	title: msg({message: 'Title', comment: `Label of the card title field. ${BOARD}`}),
	area: msg({message: 'Area', comment: `Label of the field that picks the card's area. ${BOARD}`}),
	stage: msg({
		message: 'Stage',
		context: 'forge-card-stage',
		comment: `Label of the field that picks the card's lane. ${BOARD}`,
	}),
	owner: msg({message: 'Owner', comment: `Label of the field with the person responsible for the card. ${BOARD}`}),
	due: msg({message: 'Due date', comment: `Label of the card's due date field. ${BOARD}`}),
	notes: msg({message: 'Description', comment: `Label of the card's description field. ${BOARD}`}),
	priority: msg({message: 'Priority', comment: `Label of the card's priority field. ${BOARD}`}),
	tags: msg({message: 'Tags (comma separated)', comment: `Label of the card's tags field. ${BOARD}`}),
	checklist: msg({message: 'Checklist', comment: `Heading of the card's list of tasks. ${BOARD}`}),
	taskDone: msg({message: 'Done', comment: `Accessible label of a checklist task's checkbox. ${BOARD}`}),
	task: msg({message: 'Task', comment: `Placeholder of a checklist task. ${BOARD}`}),
	addTask: msg({message: '+ Add task', comment: `Button that adds a checklist task. ${BOARD}`}),
	links: msg({message: 'Links', comment: `Heading of the card's list of links. ${BOARD}`}),
	linkLabel: msg({message: 'Link name', comment: `Placeholder of a link's name. ${BOARD}`}),
	linkUrl: msg({message: 'https://…', comment: `Placeholder of a link's address. Keep it as an address. ${BOARD}`}),
	openLink: msg({message: 'Open', comment: `Button that opens a card link in the browser. ${BOARD}`}),
	addLink: msg({message: '+ Add link', comment: `Button that adds a link row. ${BOARD}`}),
	images: msg({message: 'Images', comment: `Heading of the card's images. ${BOARD}`}),
	imageUrl: msg({message: 'Image address (https://…)', comment: `Placeholder of an image's web address. ${BOARD}`}),
	caption: msg({message: 'Caption', comment: `Placeholder of an image caption. ${BOARD}`}),
	attachedImage: msg({message: 'Attached image', comment: `Alternative text of an image without a caption. ${BOARD}`}),
	enlarge: msg({message: 'Enlarge', comment: `Accessible label of the button that shows an image larger. ${BOARD}`}),
	attachFiles: msg({
		message: 'Attach files',
		comment: `Button that picks PNG, JPEG or WebP files from the device. ${BOARD}`,
	}),
	addImageUrl: msg({message: '+ Image address', comment: `Button that adds an image by its web address. ${BOARD}`}),
	processingImages: msg({message: 'Preparing images…', comment: `Shown while attached images are shrunk. ${BOARD}`}),
	remove: msg({
		message: 'Remove',
		comment: `Accessible label of the button that removes a row from the card form. ${BOARD}`,
	}),
	archive: msg({message: 'Archive card', comment: `Button that archives the card, hiding it from the board. ${BOARD}`}),
	archiveConfirm: msg({
		message: 'Archive this card? It leaves the board.',
		comment: `Confirmation shown before archiving a card. ${BOARD}`,
	}),
	save: msg({message: 'Save', comment: `Button that saves the card. ${BOARD}`}),
	conflict: msg({
		message:
			'Someone changed this card while you were editing it. Reload it to see their version; your edits here will be lost.',
		comment: `Error when the card changed on the server since it was opened. ${BOARD}`,
	}),
	reload: msg({message: 'Reload card', comment: `Button that loads the latest version of the card. ${BOARD}`}),
	saveFailed: msg({
		message: 'The card couldn’t be saved. Try again in a moment.',
		comment: `Error when saving failed and the server sent no explanation. ${BOARD}`,
	}),
	imageUnsupported: msg({
		message: 'Choose a PNG, JPEG or WebP image of up to 12 MB.',
		comment: `Error for an attached file that isn't a supported image. ${BOARD}`,
	}),
	imageTooBig: msg({
		message: 'Choose a smaller image.',
		comment: `Error when an image can't be shrunk enough. ${BOARD}`,
	}),
	imageReadFailed: msg({
		message: 'That image couldn’t be read.',
		comment: `Error when a file can't be decoded. ${BOARD}`,
	}),
	waitForImages: msg({
		message: 'Wait for the images to finish.',
		comment: `Error when saving while images are being prepared. ${BOARD}`,
	}),
};

const PROBLEM_TEXT = {
	titleMissing: msg({message: 'Enter a title.', comment: `Card form error. ${BOARD}`}),
	areaMissing: msg({
		message: 'Choose an area. Add one with + Area first if there are none.',
		comment: `Card form error. ${BOARD}`,
	}),
	titleLong: msg({message: 'Use at most {max} characters for the title.', comment: `Card form error. ${BOARD}`}),
	areaLong: msg({message: 'Use at most {max} characters for the area.', comment: `Card form error. ${BOARD}`}),
	ownerLong: msg({message: 'Use at most {max} characters for the owner.', comment: `Card form error. ${BOARD}`}),
	notesLong: msg({message: 'Use at most {max} characters for the description.', comment: `Card form error. ${BOARD}`}),
	dueInvalid: msg({message: 'Enter a valid due date.', comment: `Card form error. ${BOARD}`}),
	tags: msg({message: 'Use at most {max} tags.', comment: `Card form error. ${BOARD}`}),
	tagLong: msg({message: 'Use at most {max} characters per tag.', comment: `Card form error. ${BOARD}`}),
	links: msg({message: 'Use at most {max} links.', comment: `Card form error. ${BOARD}`}),
	linkLabelLong: msg({message: 'Use at most {max} characters per link name.', comment: `Card form error. ${BOARD}`}),
	linkInvalid: msg({
		message: 'Every link needs a valid http or https address.',
		comment: `Card form error. ${BOARD}`,
	}),
	tasks: msg({message: 'Use at most {max} checklist tasks.', comment: `Card form error. ${BOARD}`}),
	taskEmpty: msg({message: 'Fill in or remove the empty tasks.', comment: `Card form error. ${BOARD}`}),
	taskLong: msg({message: 'Use at most {max} characters per task.', comment: `Card form error. ${BOARD}`}),
	images: msg({message: 'Use at most {max} images per card.', comment: `Card form error. ${BOARD}`}),
	captionLong: msg({message: 'Use at most {max} characters per caption.', comment: `Card form error. ${BOARD}`}),
	imageInvalid: msg({
		message: 'Every image needs a valid http or https address.',
		comment: `Card form error. ${BOARD}`,
	}),
	imageTooBig: msg({message: 'One of the images is too big. Attach it again.', comment: `Card form error. ${BOARD}`}),
	detailsTooBig: msg({
		message: 'The card is too big. Remove some images or link to them instead.',
		comment: `Card form error. ${BOARD}`,
	}),
};

export function cardProblemText(i18n: I18n, problem: CardProblem): string {
	switch (problem.code) {
		case 'title_missing':
			return i18n._(PROBLEM_TEXT.titleMissing);
		case 'area_missing':
			return i18n._(PROBLEM_TEXT.areaMissing);
		case 'too_long': {
			const text = {
				title: PROBLEM_TEXT.titleLong,
				area: PROBLEM_TEXT.areaLong,
				owner: PROBLEM_TEXT.ownerLong,
				notes: PROBLEM_TEXT.notesLong,
			}[problem.field];
			return i18n._(text, {max: problem.max});
		}
		case 'due_invalid':
			return i18n._(PROBLEM_TEXT.dueInvalid);
		case 'too_many_tags':
			return i18n._(PROBLEM_TEXT.tags, {max: problem.max});
		case 'tag_too_long':
			return i18n._(PROBLEM_TEXT.tagLong, {max: problem.max});
		case 'too_many_links':
			return i18n._(PROBLEM_TEXT.links, {max: problem.max});
		case 'link_label_too_long':
			return i18n._(PROBLEM_TEXT.linkLabelLong, {max: problem.max});
		case 'link_invalid':
			return i18n._(PROBLEM_TEXT.linkInvalid);
		case 'too_many_tasks':
			return i18n._(PROBLEM_TEXT.tasks, {max: problem.max});
		case 'task_empty':
			return i18n._(PROBLEM_TEXT.taskEmpty);
		case 'task_too_long':
			return i18n._(PROBLEM_TEXT.taskLong, {max: problem.max});
		case 'too_many_images':
			return i18n._(PROBLEM_TEXT.images, {max: problem.max});
		case 'caption_too_long':
			return i18n._(PROBLEM_TEXT.captionLong, {max: problem.max});
		case 'image_invalid':
			return i18n._(PROBLEM_TEXT.imageInvalid);
		case 'image_too_big':
			return i18n._(PROBLEM_TEXT.imageTooBig);
		case 'details_too_big':
			return i18n._(PROBLEM_TEXT.detailsTooBig);
	}
}

/** The bridge's own message when it sent one, otherwise the fallback. */
export function failureText(i18n: I18n, failure: BoardFailure | null, fallback: MessageDescriptor): string {
	return failure?.message || i18n._(fallback);
}

export const MCP_TEXT = {
	title: msg({
		message: 'Connect Claude or Codex',
		comment: `Title of the dialog that explains how to let an AI assistant use the board. Claude and Codex are product names. ${BOARD}`,
	}),
	intro: msg({
		message:
			'An MCP key lets Claude Code, Codex or another MCP client read and change the board as you. Anyone with the key can do what you can on the board, so keep it private.',
		comment: `Intro of the connect dialog. MCP (Model Context Protocol) is a technical name; keep it. Claude Code and Codex are product names. ${BOARD}`,
	}),
	loading: msg({message: 'Checking your key…', comment: `Shown while the dialog checks for an MCP key. ${BOARD}`}),
	hasKey: msg({
		message: 'You have a key, created {date}.',
		comment: `Status when the person has an MCP key. {date} is a date and time. ${BOARD}`,
	}),
	noKey: msg({message: 'You don’t have a key yet.', comment: `Status when the person has no MCP key. ${BOARD}`}),
	endpoint: msg({message: 'Endpoint', comment: `Label of the MCP server address. ${BOARD}`}),
	createKey: msg({message: 'Create key', comment: `Button that creates an MCP key. ${BOARD}`}),
	replaceKey: msg({
		message: 'Replace key',
		comment: `Button that creates a new MCP key, replacing the old one. ${BOARD}`,
	}),
	replaceNote: msg({
		message: 'A new key replaces the old one; anything still using the old key stops working.',
		comment: `Note under the replace key button. ${BOARD}`,
	}),
	removeKey: msg({message: 'Remove key', comment: `Button that deletes the MCP key. ${BOARD}`}),
	keyShownOnce: msg({
		message: 'This is your new key. Copy it now: it won’t be shown again.',
		comment: `Shown above a newly created MCP key. ${BOARD}`,
	}),
	key: msg({message: 'Key', context: 'forge-mcp-key', comment: `Label of the newly created MCP key. ${BOARD}`}),
	copy: msg({message: 'Copy', comment: `Button that copies a value from the connect dialog. ${BOARD}`}),
	claudeCode: msg({
		message: 'Claude Code: run this in a terminal',
		comment: `Heading above a command line. Claude Code is a product name. ${BOARD}`,
	}),
	codex: msg({
		message: 'Codex: add this to ~/.codex/config.toml',
		comment: `Heading above a config snippet. Codex is a product name; keep the file path as is. ${BOARD}`,
	}),
	keyPlaceholderNote: msg({
		message: 'Replace YOUR_KEY with your key. Create one if you lost it.',
		comment: `Shown under the config snippets when the key isn't on screen. YOUR_KEY appears in the snippets; keep it as is. ${BOARD}`,
	}),
	failed: msg({
		message: 'That didn’t work. Try again in a moment.',
		comment: `Error in the connect dialog when the server sent no explanation. ${BOARD}`,
	}),
};
