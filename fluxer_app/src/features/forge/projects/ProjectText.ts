// SPDX-License-Identifier: AGPL-3.0-or-later

import type {Permission} from '@app/features/forge/projects/ProjectTypes';
import type {MessageDescriptor} from '@lingui/core';
import {msg} from '@lingui/core/macro';

const FORGE = 'Forge and Forge HUB are product names; keep them untranslated.';
const PROJECTS = `In Forge, projects are games or products (such as Chronix BR), each with its own board, members and roles. ${FORGE}`;
const NEW = `In the dialog where a Forge admin creates a project, and in a project's General settings. ${PROJECTS}`;
const JOIN = `On the page that opens an invite link to a project. ${PROJECTS}`;
const TASKS = `On the My tasks page: the open cards assigned to the person, across their projects. ${PROJECTS}`;
const MCP = `In the dialog that explains how to let an AI assistant work in the person's projects. Claude, Claude Code and Codex are product names; MCP (Model Context Protocol) is a technical name; keep them untranslated. ${FORGE}`;
const ROLE = `In a project's role editor: each permission of a role, with one line saying what it lets members do. ${PROJECTS}`;

export const NAV_TEXT = {
	navLabel: msg({
		message: 'Forge sections',
		comment: 'Accessible label of the list of Forge sections. Forge is a product name.',
	}),
	home: msg({
		message: 'Overview',
		comment: `Forge section with the person's projects and their staff access status. ${FORGE}`,
	}),
	projects: msg({message: 'Projects', comment: `Heading of the person's projects in the Forge sidebar. ${PROJECTS}`}),
	myTasks: msg({message: 'My tasks', comment: `Forge section with the open cards assigned to the person. ${PROJECTS}`}),
	newProject: msg({
		message: 'New project',
		comment: `Button that opens the dialog that creates a project. ${PROJECTS}`,
	}),
	staffTools: msg({
		message: 'Staff tools',
		comment: `Heading of the staff sections (inbox, servers, players) in the Forge sidebar. ${FORGE}`,
	}),
	noProjects: msg({
		message: 'No projects yet',
		comment: `Shown in the sidebar when the person has no project. ${PROJECTS}`,
	}),
	connectAi: msg({
		message: 'Connect Claude or Codex',
		comment: `Button that explains how to let an AI assistant work in the person's projects. ${MCP}`,
	}),
};

export const HOME_TEXT = {
	title: msg({message: 'Projects', context: 'forge-home', comment: `Title of the Forge home page. ${PROJECTS}`}),
	intro: msg({
		message: 'The projects you belong to. To join another one, ask its lead for an invite link.',
		comment: `Intro of the Forge home page. ${PROJECTS}`,
	}),
	empty: msg({
		message: 'You aren’t in any project yet. Ask a project lead for an invite link.',
		comment: `Shown on the Forge home page when the person has no project. ${PROJECTS}`,
	}),
	loading: msg({message: 'Loading your projects…', comment: `Shown while the projects list loads. ${PROJECTS}`}),
	loadFailed: msg({
		message: 'Your projects couldn’t load',
		comment: `Title when the projects list didn't load. ${PROJECTS}`,
	}),
	members: msg({
		message: '{count, plural, one {# member} other {# members}}',
		comment: `How many members a project has. ${PROJECTS}`,
	}),
	staffTitle: msg({
		message: 'Staff tools',
		comment: `Heading of the staff access status on the Forge home page. ${FORGE}`,
	}),
};

export const PROJECT_TEXT = {
	loading: msg({message: 'Loading the project…', comment: `Shown while a project loads. ${PROJECTS}`}),
	loadFailed: msg({message: 'The project couldn’t load', comment: `Title when a project didn't load. ${PROJECTS}`}),
	board: msg({message: 'Board', comment: `Tab of a project with its Kanban board. ${PROJECTS}`}),
	settings: msg({
		message: 'Settings',
		context: 'forge-project',
		comment: `Tab of a project with its settings. ${PROJECTS}`,
	}),
	viewsLabel: msg({
		message: 'Project views',
		comment: `Accessible label of the project's Board and Settings tabs. ${PROJECTS}`,
	}),
	failed: msg({
		message: 'That didn’t work. Try again in a moment.',
		comment: `Error when a change failed and the server sent no explanation. ${PROJECTS}`,
	}),
};

export const NEW_PROJECT_TEXT = {
	title: msg({
		message: 'New project',
		context: 'forge-dialog',
		comment: `Title of the dialog that creates a project. ${NEW}`,
	}),
	name: msg({
		message: 'Name',
		context: 'forge-project',
		comment: `Label of the project's name, such as Chronix BR. ${NEW}`,
	}),
	slug: msg({
		message: 'Address name',
		comment: `Label of the project's short name used in its links, such as chronix-br. ${NEW}`,
	}),
	slugHint: msg({
		message: 'Lower case letters, digits and dashes, like chronix-br. It is part of the project’s links.',
		comment: `Help under the address name field. Keep chronix-br as is. ${NEW}`,
	}),
	key: msg({
		message: 'Card key',
		comment: `Label of the prefix of the project's card references (CRXBRA in CRXBRA-12). ${NEW}`,
	}),
	keyHint: msg({
		message: '2 to 8 capital letters or digits, starting with a letter. Cards read {example}.',
		comment: `Help under the card key field. {example} is a card reference such as CRXBRA-12. ${NEW}`,
	}),
	color: msg({message: 'Colour', context: 'forge-project', comment: `Label of the project's colour. ${NEW}`}),
	servers: msg({
		message: 'Game servers',
		context: 'forge-project',
		comment: `Heading of the project's game servers, which cards can be tagged with. ${NEW}`,
	}),
	serversHint: msg({
		message: 'Cards can be tagged with these codes, like BR.',
		comment: `Help under the game servers heading. Keep BR as is. ${NEW}`,
	}),
	serverCode: msg({message: 'Code', comment: `Placeholder of a game server's code, such as BR. ${NEW}`}),
	serverName: msg({message: 'Server name', comment: `Placeholder of a game server's name. ${NEW}`}),
	addServer: msg({message: '+ Add game server', comment: `Button that adds a game server row. ${NEW}`}),
	removeServer: msg({
		message: 'Remove game server',
		comment: `Accessible label of the button that removes a row. ${NEW}`,
	}),
	create: msg({message: 'Create project', comment: `Button that creates the project. ${NEW}`}),
	nameMissing: msg({message: 'Enter a name.', comment: `Error when the project name is empty. ${NEW}`}),
	slugInvalid: msg({
		message: 'The address name takes lower case letters, digits and dashes (chronix-br).',
		comment: `Error for an invalid address name. Keep chronix-br as is. ${NEW}`,
	}),
	keyInvalid: msg({
		message: 'The card key is 2 to 8 capital letters or digits, starting with a letter (CRXBRA).',
		comment: `Error for an invalid card key. Keep CRXBRA as is. ${NEW}`,
	}),
	serverCodeInvalid: msg({
		message: 'A game server code is 1 to 8 capital letters or digits (BR).',
		comment: `Error for an invalid game server code. Keep BR as is. ${NEW}`,
	}),
	serverRepeated: msg({message: 'Two game servers have the same code.', comment: `Error for repeated codes. ${NEW}`}),
};

export const JOIN_TEXT = {
	loading: msg({message: 'Loading the invite…', comment: `Shown while the invite loads. ${JOIN}`}),
	title: msg({message: 'Join {name}', comment: `Title of the invite page. {name} is the project's name. ${JOIN}`}),
	body: msg({
		message: 'You’re invited to this project with these roles:',
		comment: `Shown above the roles the invite gives. ${JOIN}`,
	}),
	bodyNoRoles: msg({
		message: 'You’re invited to this project.',
		comment: `Shown when the invite gives no role. ${JOIN}`,
	}),
	accept: msg({message: 'Join project', comment: `Button that accepts the invite. ${JOIN}`}),
	alreadyMember: msg({
		message: 'You’re already a member of this project.',
		comment: `Shown when the person is already in the project. ${JOIN}`,
	}),
	open: msg({message: 'Open the project', comment: `Button that opens the project's board. ${JOIN}`}),
	failedTitle: msg({message: 'This invite doesn’t work', comment: `Title when the invite couldn't be loaded. ${JOIN}`}),
	failedBody: msg({
		message: 'It may have expired or been revoked. Ask for a new link.',
		comment: `Body when the invite couldn't be loaded and the server sent no explanation. ${JOIN}`,
	}),
};

export const TASKS_TEXT = {
	title: msg({message: 'My tasks', context: 'forge-page', comment: `Title of the My tasks page. ${TASKS}`}),
	intro: msg({
		message: 'Open cards assigned to you, across your projects.',
		comment: `Intro of the My tasks page. ${TASKS}`,
	}),
	loading: msg({message: 'Loading your tasks…', comment: `Shown while the tasks load. ${TASKS}`}),
	loadFailed: msg({message: 'Your tasks couldn’t load', comment: `Title when the tasks didn't load. ${TASKS}`}),
	empty: msg({message: 'Nothing is assigned to you right now.', comment: `Shown when there are no tasks. ${TASKS}`}),
	openBoard: msg({message: 'Open board', comment: `Button that opens a project's board. ${TASKS}`}),
};

export const MCP_TEXT = {
	title: msg({message: 'Connect Claude or Codex', comment: `Title of the dialog. ${MCP}`}),
	intro: msg({
		message:
			'An MCP key lets Claude Code, Codex or another MCP client work in your projects as you, wherever your roles allow it. Anyone with the key can do what you can, so keep it private.',
		comment: `Intro of the connect dialog. ${MCP}`,
	}),
	loading: msg({message: 'Checking your key…', comment: `Shown while the dialog checks for an MCP key. ${MCP}`}),
	hasKey: msg({
		message: 'You have a key, created {date}.',
		comment: `Status when the person has an MCP key. {date} is a date and time. ${MCP}`,
	}),
	noKey: msg({message: 'You don’t have a key yet.', comment: `Status when the person has no MCP key. ${MCP}`}),
	endpoint: msg({message: 'Endpoint', comment: `Label of the MCP server address. ${MCP}`}),
	createKey: msg({message: 'Create key', comment: `Button that creates an MCP key. ${MCP}`}),
	replaceKey: msg({
		message: 'Replace key',
		comment: `Button that creates a new MCP key, replacing the old one. ${MCP}`,
	}),
	replaceNote: msg({
		message: 'A new key replaces the old one; anything still using the old key stops working.',
		comment: `Note under the replace key button. ${MCP}`,
	}),
	removeKey: msg({message: 'Remove key', comment: `Button that deletes the MCP key. ${MCP}`}),
	keyShownOnce: msg({
		message: 'This is your new key. Copy it now: it won’t be shown again.',
		comment: `Shown above a newly created MCP key. ${MCP}`,
	}),
	key: msg({message: 'Key', context: 'forge-mcp-key', comment: `Label of the newly created MCP key. ${MCP}`}),
	copy: msg({message: 'Copy', comment: `Button that copies a value from the connect dialog. ${MCP}`}),
	claudeCode: msg({message: 'Claude Code: run this in a terminal', comment: `Heading above a command line. ${MCP}`}),
	codex: msg({
		message: 'Codex: add this to ~/.codex/config.toml',
		comment: `Heading above a config snippet. Keep the file path as is. ${MCP}`,
	}),
	keyPlaceholderNote: msg({
		message: 'Replace YOUR_KEY with your key. Create one if you lost it.',
		comment: `Shown under the config snippets when the key isn't on screen. YOUR_KEY appears in the snippets; keep it as is. ${MCP}`,
	}),
	failed: msg({
		message: 'That didn’t work. Try again in a moment.',
		comment: `Error in the connect dialog when the server sent no explanation. ${MCP}`,
	}),
};

export const PERMISSION_AREA_TEXT: Record<'project' | 'docs' | 'board' | 'tools', MessageDescriptor> = {
	project: msg({message: 'Project', comment: `Heading of the project permissions. ${ROLE}`}),
	docs: msg({message: 'Docs', comment: `Heading of the permissions over the project's documentation pages. ${ROLE}`}),
	board: msg({message: 'Board', context: 'forge-permissions', comment: `Heading of the board permissions. ${ROLE}`}),
	tools: msg({message: 'Tools', comment: `Heading of the permissions for tools such as AI assistants. ${ROLE}`}),
};

export const PERMISSION_TEXT: Record<Permission, {name: MessageDescriptor; description: MessageDescriptor}> = {
	'project.view': {
		name: msg({message: 'View the project', comment: `${ROLE}`}),
		description: msg({message: 'See the project at all.', comment: `${ROLE}`}),
	},
	'project.settings': {
		name: msg({message: 'Manage the project', comment: `${ROLE}`}),
		description: msg({
			message: 'Rename it, change its card key and game servers, and see its activity.',
			comment: `${ROLE}`,
		}),
	},
	'members.invite': {
		name: msg({message: 'Invite people', comment: `${ROLE}`}),
		description: msg({message: 'Create invite links with roles no higher than their own.', comment: `${ROLE}`}),
	},
	'members.manage': {
		name: msg({message: 'Manage members', comment: `${ROLE}`}),
		description: msg({message: 'Change members’ roles, remove members and delete any comment.', comment: `${ROLE}`}),
	},
	'roles.manage': {
		name: msg({message: 'Manage roles', comment: `${ROLE}`}),
		description: msg({message: 'Create, change and delete roles.', comment: `${ROLE}`}),
	},
	'docs.read': {
		name: msg({message: 'Read docs', comment: `${ROLE}`}),
		description: msg({message: 'Read the project’s pages.', comment: `${ROLE}`}),
	},
	'docs.create': {
		name: msg({message: 'Create docs', comment: `${ROLE}`}),
		description: msg({message: 'Create pages.', comment: `${ROLE}`}),
	},
	'docs.edit': {
		name: msg({message: 'Edit docs', comment: `${ROLE}`}),
		description: msg({message: 'Edit any page.', comment: `${ROLE}`}),
	},
	'docs.archive': {
		name: msg({message: 'Archive docs', comment: `${ROLE}`}),
		description: msg({message: 'Archive and move pages.', comment: `${ROLE}`}),
	},
	'docs.restrict': {
		name: msg({message: 'Restrict docs', comment: `${ROLE}`}),
		description: msg({
			message: 'Restrict a page to chosen roles or people, and always see restricted pages.',
			comment: `${ROLE}`,
		}),
	},
	'cards.read': {
		name: msg({message: 'See the board', comment: `${ROLE}`}),
		description: msg({message: 'See the board and its cards.', comment: `${ROLE}`}),
	},
	'cards.create': {
		name: msg({message: 'Create cards', comment: `${ROLE}`}),
		description: msg({message: 'Add cards to the board.', comment: `${ROLE}`}),
	},
	'cards.edit': {
		name: msg({message: 'Edit any card', comment: `${ROLE}`}),
		description: msg({message: 'Change every card on the board.', comment: `${ROLE}`}),
	},
	'cards.edit_own': {
		name: msg({message: 'Edit own cards', comment: `${ROLE}`}),
		description: msg({message: 'Change cards they created or are assigned to.', comment: `${ROLE}`}),
	},
	'cards.move': {
		name: msg({message: 'Move cards', comment: `${ROLE}`}),
		description: msg({message: 'Change a card’s stage and its place in a column.', comment: `${ROLE}`}),
	},
	'cards.archive': {
		name: msg({message: 'Archive cards', comment: `${ROLE}`}),
		description: msg({message: 'Take cards off the board.', comment: `${ROLE}`}),
	},
	'cards.comment': {
		name: msg({message: 'Comment', context: 'forge-permission', comment: `${ROLE}`}),
		description: msg({message: 'Comment on cards.', comment: `${ROLE}`}),
	},
	'board.configure': {
		name: msg({message: 'Configure the board', comment: `${ROLE}`}),
		description: msg({message: 'Change the board’s stages and areas.', comment: `${ROLE}`}),
	},
	'mcp.use': {
		name: msg({message: 'Use Claude or Codex', comment: `${ROLE}`}),
		description: msg({
			message: 'Connect an AI assistant to this project. It never does more than its owner can.',
			comment: `${ROLE}`,
		}),
	},
};

const SERVER_SIDEBAR = `In a Forge HUB server's channel sidebar, above the channels: the projects linked to the server, each with its Board and Docs. A server is a chat community. ${PROJECTS}`;

export const GUILD_PROJECT_TEXT = {
	heading: msg({
		message: 'Projects',
		context: 'forge-server-sidebar',
		comment: `Accessible label of the block that lists the server's projects. ${SERVER_SIDEBAR}`,
	}),
	project: msg({
		message: '{name}, project',
		comment: `Accessible label of a project's row, which shows or hides its Board and Docs. {name} is the project's name. ${SERVER_SIDEBAR}`,
	}),
	board: msg({
		message: '{name} board',
		comment: `Accessible label of the row that opens a project's Kanban board. {name} is the project's name. ${SERVER_SIDEBAR}`,
	}),
	docs: msg({
		message: '{name} docs',
		comment: `Accessible label of the row that opens a project's docs (its pages). {name} is the project's name. ${SERVER_SIDEBAR}`,
	}),
	unavailableTitle: msg({
		message: 'This project isn’t available here',
		comment: `Title shown when a server's address leads to a project that isn't linked to that server, or that the person can't see. ${SERVER_SIDEBAR}`,
	}),
	unavailableBody: msg({
		message: 'It isn’t linked to this server any more, or you don’t have access to it.',
		comment: `Body under "This project isn't available here". ${SERVER_SIDEBAR}`,
	}),
	backToServer: msg({
		message: 'Back to the server',
		comment: `Button under "This project isn't available here" that opens the server's channels. ${SERVER_SIDEBAR}`,
	}),
};
