// SPDX-License-Identifier: AGPL-3.0-or-later

import type {CardProblem} from '@app/features/forge/board/BoardHelpers';
import type {ForgeFailure} from '@app/features/forge/projects/ProjectCommands';
import type {CardType, Priority} from '@app/features/forge/projects/ProjectTypes';
import type {I18n, MessageDescriptor} from '@lingui/core';
import {msg} from '@lingui/core/macro';

const BOARD =
	'On a project’s board in Forge HUB, the team’s Kanban board of cards in columns (one per stage). Forge is a product name.';
const CARD = 'In the dialog that shows and edits one card of a project’s board in Forge HUB. Forge is a product name.';

export const PRIORITY_TEXT: Record<Priority, MessageDescriptor> = {
	low: msg({message: 'Low', comment: `Card priority: low. Also a badge on the card. ${BOARD}`}),
	normal: msg({message: 'Normal', comment: `Card priority: normal, the default. ${BOARD}`}),
	high: msg({message: 'High', comment: `Card priority: high. Also a badge on the card. ${BOARD}`}),
	urgent: msg({message: 'Urgent', comment: `Card priority: urgent. Also a badge on the card. ${BOARD}`}),
};

export const TYPE_TEXT: Record<CardType, MessageDescriptor> = {
	feature: msg({message: 'Feature', comment: `Card type: something new to build. ${BOARD}`}),
	task: msg({message: 'Task', context: 'forge-card-type', comment: `Card type: a piece of work. ${BOARD}`}),
	bug: msg({message: 'Bug', comment: `Card type: something broken to fix. ${BOARD}`}),
};

export const BOARD_TEXT = {
	areasLabel: msg({
		message: 'Areas',
		comment: `Accessible label of the row of area tabs. Areas group cards by team. ${BOARD}`,
	}),
	allAreas: msg({message: 'All areas', comment: `The area tab that shows every area at once. ${BOARD}`}),
	newCard: msg({message: '+ New card', comment: `Primary button that opens the form for a new card. ${BOARD}`}),
	addCardToLane: msg({
		message: '+ Card',
		comment: `Button at the bottom of a column that adds a card to that stage. ${BOARD}`,
	}),
	addCardToLaneLabel: msg({
		message: 'Add a card to {stage}',
		comment: `Accessible label of the + Card button in a column. {stage} is the stage name, such as In progress. ${BOARD}`,
	}),
	settings: msg({message: 'Project settings', comment: `Button that opens the project's settings. ${BOARD}`}),
	searchPlaceholder: msg({
		message: 'Search ref, title, person or tag',
		comment: `Placeholder of the search box above the columns. "ref" is a card's reference such as CHX-12. ${BOARD}`,
	}),
	searchLabel: msg({message: 'Search cards', comment: `Accessible label of the search box. ${BOARD}`}),
	typeFilterLabel: msg({message: 'Filter by type', comment: `Accessible label of the card type filter. ${BOARD}`}),
	allTypes: msg({message: 'All types', comment: `Type filter option that shows every card. ${BOARD}`}),
	assigneeFilterLabel: msg({
		message: 'Filter by assignee',
		comment: `Accessible label of the filter by the person a card is assigned to. ${BOARD}`,
	}),
	anyone: msg({message: 'Anyone', comment: `Assignee filter option that shows every card. ${BOARD}`}),
	assignedToMe: msg({message: 'Assigned to me', comment: `Assignee filter option: cards assigned to you. ${BOARD}`}),
	nobody: msg({message: 'Nobody', comment: `Assignee filter option: cards assigned to no one. ${BOARD}`}),
	serverFilterLabel: msg({
		message: 'Filter by game server',
		comment: `Accessible label of the filter by game server (such as BR). ${BOARD}`,
	}),
	allServers: msg({
		message: 'All servers',
		context: 'forge-board',
		comment: `Game server filter option that shows every card. ${BOARD}`,
	}),
	clearFilters: msg({message: 'Clear filters', comment: `Button that resets the search and every filter. ${BOARD}`}),
	listView: msg({message: 'List view', comment: `Toggle that stacks the columns as rows. ${BOARD}`}),
	boardView: msg({message: 'Board view', comment: `Toggle that puts the columns back side by side. ${BOARD}`}),
	emptyLane: msg({message: 'No cards', comment: `Shown in a column that has no cards matching the filters. ${BOARD}`}),
	noStages: msg({
		message: 'This board has no stages yet. Add them in the project settings.',
		comment: `Shown instead of the columns when the project has no stages. ${BOARD}`,
	}),
	loading: msg({message: 'Loading the board…', comment: `Shown while the board loads. ${BOARD}`}),
	loadFailed: msg({message: 'The board couldn’t load', comment: `Title when the board didn't load. ${BOARD}`}),
	loadFailedBody: msg({
		message: 'The Forge service didn’t answer. Try again in a moment.',
		comment: `Body when something didn't load and the server sent no explanation. ${BOARD}`,
	}),
	retry: msg({message: 'Try again', comment: 'Button that retries loading the Forge page.'}),
	moveFailed: msg({
		message: 'The card couldn’t be moved.',
		comment: `Shown above the columns when dragging a card failed and the server sent no explanation. ${BOARD}`,
	}),
	dismiss: msg({message: 'Dismiss', comment: 'Button that hides an error message on the Forge board.'}),
	tasksBadge: msg({
		message: '{done}/{total} tasks',
		comment: `Badge on a card with how many checklist tasks are done out of all of them. ${BOARD}`,
	}),
	checklistProgress: msg({
		message: 'Checklist progress',
		comment: `Accessible label of the progress bar on a card. ${BOARD}`,
	}),
	blocked: msg({
		message: 'Blocked',
		context: 'forge-card-marker',
		comment: `Marker on a card that is blocked. ${BOARD}`,
	}),
	comments: msg({
		message: '{count, plural, one {# comment} other {# comments}}',
		comment: `Accessible label of the comment count on a card. ${BOARD}`,
	}),
	assignedTo: msg({
		message: 'Assigned to {name}',
		comment: `Accessible label of the assignee's avatar on a card. {name} is a person's name. ${BOARD}`,
	}),
	due: msg({message: 'Due {date}', comment: `The card's due date on the card. {date} is a date. ${BOARD}`}),
	overdue: msg({
		message: 'Overdue: {date}',
		comment: `The card's due date when it has passed. {date} is a date. ${BOARD}`,
	}),
	cardOpenFailed: msg({
		message: 'The card couldn’t be opened.',
		comment: `Error when a card's details didn't load. ${BOARD}`,
	}),
	unknownPerson: msg({
		message: 'Unknown',
		context: 'forge-person',
		comment: 'Name shown for a person Forge knows nothing about. Forge is a product name.',
	}),
};

export const CARD_TEXT = {
	newTitle: msg({message: 'New card', comment: `Title of the dialog that creates a card. ${CARD}`}),
	editTitle: msg({message: 'Edit card', comment: `Title of the dialog that edits a card. ${CARD}`}),
	viewTitle: msg({
		message: 'Card',
		comment: `Title of the dialog that shows a card the person may not edit. ${CARD}`,
	}),
	readOnly: msg({
		message: 'You can read this card but not change it.',
		comment: `Note at the top of a card the person's project roles don't let them edit. ${CARD}`,
	}),
	loading: msg({message: 'Loading the card…', comment: `Shown while a card's details load. ${CARD}`}),
	title: msg({message: 'Title', comment: `Label of the card title field. ${CARD}`}),
	type: msg({message: 'Type', context: 'forge-card', comment: `Label of the card type field. ${CARD}`}),
	area: msg({message: 'Area', comment: `Label of the field that picks the card's area. ${CARD}`}),
	noArea: msg({message: 'No area', comment: `Area option for a card without an area. ${CARD}`}),
	stage: msg({
		message: 'Stage',
		context: 'forge-card-stage',
		comment: `Label of the field that picks the card's column. ${CARD}`,
	}),
	priority: msg({message: 'Priority', comment: `Label of the card's priority field. ${CARD}`}),
	assignee: msg({message: 'Assignee', comment: `Label of the field with the member the card is assigned to. ${CARD}`}),
	unassigned: msg({message: 'Nobody', context: 'forge-card-assignee', comment: `Assignee option: nobody. ${CARD}`}),
	due: msg({message: 'Due date', comment: `Label of the card's due date field. ${CARD}`}),
	notes: msg({message: 'Description', comment: `Label of the card's description field (Markdown). ${CARD}`}),
	tags: msg({message: 'Tags (comma separated)', comment: `Label of the card's tags field. ${CARD}`}),
	servers: msg({
		message: 'Game servers',
		comment: `Heading of the toggles that tag the card with the project's game servers (such as BR). ${CARD}`,
	}),
	parent: msg({message: 'Parent card', comment: `Label of the field that picks the card this one belongs to. ${CARD}`}),
	noParent: msg({message: 'None', context: 'forge-card-parent', comment: `Parent card option: no parent. ${CARD}`}),
	blocked: msg({
		message: 'Blocked',
		context: 'forge-card-field',
		comment: `Checkbox that marks the card blocked. ${CARD}`,
	}),
	blockedReason: msg({message: 'Why is it blocked?', comment: `Label of the reason a card is blocked. ${CARD}`}),
	checklist: msg({message: 'Checklist', comment: `Heading of the card's list of tasks. ${CARD}`}),
	taskDone: msg({message: 'Done', comment: `Accessible label of a checklist task's checkbox. ${CARD}`}),
	task: msg({message: 'Task', comment: `Placeholder of a checklist task. ${CARD}`}),
	addTask: msg({message: '+ Add task', comment: `Button that adds a checklist task. ${CARD}`}),
	links: msg({message: 'Links', comment: `Heading of the card's list of links. ${CARD}`}),
	linkLabel: msg({message: 'Link name', comment: `Placeholder of a link's name. ${CARD}`}),
	linkUrl: msg({message: 'https://…', comment: `Placeholder of a web address. Keep it as an address. ${CARD}`}),
	openLink: msg({message: 'Open', comment: `Button that opens a card link in the browser. ${CARD}`}),
	addLink: msg({message: '+ Add link', comment: `Button that adds a link row. ${CARD}`}),
	pullRequests: msg({message: 'Pull requests', comment: `Heading of the card's pull request links. ${CARD}`}),
	addPullRequest: msg({message: '+ Add pull request', comment: `Button that adds a pull request link. ${CARD}`}),
	images: msg({message: 'Images', comment: `Heading of the card's images. ${CARD}`}),
	imageUrl: msg({message: 'Image address (https://…)', comment: `Placeholder of an image's web address. ${CARD}`}),
	caption: msg({message: 'Caption', comment: `Placeholder of an image caption. ${CARD}`}),
	attachedImage: msg({message: 'Attached image', comment: `Alternative text of an image without a caption. ${CARD}`}),
	enlarge: msg({message: 'Enlarge', comment: `Accessible label of the button that shows an image larger. ${CARD}`}),
	attachFiles: msg({
		message: 'Attach files',
		comment: `Button that picks PNG, JPEG or WebP files from the device. ${CARD}`,
	}),
	addImageUrl: msg({message: '+ Image address', comment: `Button that adds an image by its web address. ${CARD}`}),
	processingImages: msg({message: 'Preparing images…', comment: `Shown while attached images are shrunk. ${CARD}`}),
	children: msg({message: 'Sub-cards', comment: `Heading of the list of cards whose parent is this card. ${CARD}`}),
	remove: msg({
		message: 'Remove',
		comment: `Accessible label of the button that removes a row from the card form. ${CARD}`,
	}),
	archive: msg({message: 'Archive card', comment: `Button that archives the card, hiding it from the board. ${CARD}`}),
	archiveConfirm: msg({
		message: 'Archive this card? It leaves the board.',
		comment: `Confirmation shown before archiving a card. ${CARD}`,
	}),
	save: msg({message: 'Save', comment: `Button that saves the card. ${CARD}`}),
	created: msg({
		message: 'Created by {name}, {date}',
		comment: `Small line under the card's fields. {name} is a person, {date} a date and time. ${CARD}`,
	}),
	conflict: msg({
		message:
			'Someone changed this card while you were editing it. Reload it to see their version; your edits here will be lost.',
		comment: `Error when the card changed on the server since it was opened. ${CARD}`,
	}),
	reload: msg({message: 'Reload card', comment: `Button that loads the latest version of the card. ${CARD}`}),
	saveFailed: msg({
		message: 'The card couldn’t be saved. Try again in a moment.',
		comment: `Error when saving failed and the server sent no explanation. ${CARD}`,
	}),
	imageUnsupported: msg({
		message: 'Choose a PNG, JPEG or WebP image of up to 12 MB.',
		comment: `Error for an attached file that isn't a supported image. ${CARD}`,
	}),
	imageTooBig: msg({
		message: 'Choose a smaller image.',
		comment: `Error when an image can't be shrunk enough. ${CARD}`,
	}),
	imageReadFailed: msg({
		message: 'That image couldn’t be read.',
		comment: `Error when a file can't be decoded. ${CARD}`,
	}),
	waitForImages: msg({
		message: 'Wait for the images to finish.',
		comment: `Error when saving while images are being prepared. ${CARD}`,
	}),
};

export const COMMENT_TEXT = {
	heading: msg({message: 'Comments', comment: `Heading of the card's comments. ${CARD}`}),
	empty: msg({message: 'No comments yet.', comment: `Shown when the card has no comments. ${CARD}`}),
	placeholder: msg({message: 'Write a comment', comment: `Placeholder of the new comment box (Markdown). ${CARD}`}),
	send: msg({message: 'Comment', context: 'forge-comment-send', comment: `Button that posts the comment. ${CARD}`}),
	delete: msg({message: 'Delete comment', comment: `Accessible label of the button that deletes a comment. ${CARD}`}),
	edited: msg({message: '(edited)', comment: `Shown after a comment that was edited. ${CARD}`}),
	failed: msg({
		message: 'That didn’t work. Try again in a moment.',
		comment: `Error when posting or deleting a comment failed and the server sent no explanation. ${CARD}`,
	}),
	saveFirst: msg({
		message: 'Comments open once the card is created.',
		comment: `Shown in place of the comments while creating a new card. ${CARD}`,
	}),
};

const PROBLEM_TEXT = {
	titleMissing: msg({message: 'Enter a title.', comment: `Card form error. ${CARD}`}),
	titleLong: msg({message: 'Use at most {max} characters for the title.', comment: `Card form error. ${CARD}`}),
	areaLong: msg({message: 'Use at most {max} characters for the area.', comment: `Card form error. ${CARD}`}),
	notesLong: msg({message: 'Use at most {max} characters for the description.', comment: `Card form error. ${CARD}`}),
	blockedLong: msg({
		message: 'Use at most {max} characters for why it is blocked.',
		comment: `Card form error. ${CARD}`,
	}),
	dueInvalid: msg({message: 'Enter a valid due date.', comment: `Card form error. ${CARD}`}),
	tags: msg({message: 'Use at most {max} tags.', comment: `Card form error. ${CARD}`}),
	tagLong: msg({message: 'Use at most {max} characters per tag.', comment: `Card form error. ${CARD}`}),
	links: msg({message: 'Use at most {max} links.', comment: `Card form error. ${CARD}`}),
	linkLabelLong: msg({message: 'Use at most {max} characters per link name.', comment: `Card form error. ${CARD}`}),
	linkInvalid: msg({message: 'Every link needs a valid http or https address.', comment: `Card form error. ${CARD}`}),
	tasks: msg({message: 'Use at most {max} checklist tasks.', comment: `Card form error. ${CARD}`}),
	taskEmpty: msg({message: 'Fill in or remove the empty tasks.', comment: `Card form error. ${CARD}`}),
	taskLong: msg({message: 'Use at most {max} characters per task.', comment: `Card form error. ${CARD}`}),
	images: msg({message: 'Use at most {max} images per card.', comment: `Card form error. ${CARD}`}),
	captionLong: msg({message: 'Use at most {max} characters per caption.', comment: `Card form error. ${CARD}`}),
	imageInvalid: msg({
		message: 'Every image needs a valid http or https address.',
		comment: `Card form error. ${CARD}`,
	}),
	imageTooBig: msg({message: 'One of the images is too big. Attach it again.', comment: `Card form error. ${CARD}`}),
	pullRequests: msg({message: 'Use at most {max} pull requests.', comment: `Card form error. ${CARD}`}),
	pullRequestInvalid: msg({
		message: 'Every pull request needs a valid http or https address.',
		comment: `Card form error. ${CARD}`,
	}),
	cardTooBig: msg({
		message: 'The card is too big. Remove some images or link to them instead.',
		comment: `Card form error. ${CARD}`,
	}),
};

export function cardProblemText(i18n: I18n, problem: CardProblem): string {
	switch (problem.code) {
		case 'title_missing':
			return i18n._(PROBLEM_TEXT.titleMissing);
		case 'too_long': {
			const text = {
				title: PROBLEM_TEXT.titleLong,
				area: PROBLEM_TEXT.areaLong,
				notes: PROBLEM_TEXT.notesLong,
				blocked_reason: PROBLEM_TEXT.blockedLong,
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
		case 'too_many_pull_requests':
			return i18n._(PROBLEM_TEXT.pullRequests, {max: problem.max});
		case 'pull_request_invalid':
			return i18n._(PROBLEM_TEXT.pullRequestInvalid);
		case 'card_too_big':
			return i18n._(PROBLEM_TEXT.cardTooBig);
	}
}

/** The bridge's own message when it sent one, otherwise the fallback. */
export function failureText(i18n: I18n, failure: ForgeFailure | null, fallback: MessageDescriptor): string {
	return failure?.message || i18n._(fallback);
}
