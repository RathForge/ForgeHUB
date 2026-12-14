// SPDX-License-Identifier: AGPL-3.0-or-later

import type {SettingsTab} from '@app/features/forge/projects/ProjectHelpers';
import type {MessageDescriptor} from '@lingui/core';
import {msg} from '@lingui/core/macro';

const SETTINGS =
	'In a project’s settings in Forge HUB. Projects are games or products (such as Chronix BR), each with its own board, members and roles. Forge is a product name.';

export const SETTINGS_TAB_TEXT: Record<SettingsTab, MessageDescriptor> = {
	general: msg({
		message: 'General',
		context: 'forge-settings',
		comment: `Settings tab: name, address, key, colour and game servers. ${SETTINGS}`,
	}),
	board: msg({
		message: 'Board',
		context: 'forge-settings',
		comment: `Settings tab: the board's stages and areas. ${SETTINGS}`,
	}),
	roles: msg({message: 'Roles', comment: `Settings tab: the project's roles and their permissions. ${SETTINGS}`}),
	members: msg({message: 'Members', comment: `Settings tab: the project's members. ${SETTINGS}`}),
	invites: msg({message: 'Invites', comment: `Settings tab: the project's invite links. ${SETTINGS}`}),
	activity: msg({message: 'Activity', comment: `Settings tab: the log of every change in the project. ${SETTINGS}`}),
};

export const SETTINGS_TEXT = {
	tabsLabel: msg({message: 'Settings sections', comment: `Accessible label of the settings tabs. ${SETTINGS}`}),
	readOnly: msg({
		message: 'Your roles let you see this but not change it.',
		comment: `Note at the top of a settings tab the person may not change. ${SETTINGS}`,
	}),
	save: msg({message: 'Save changes', comment: `Button that saves a settings tab. ${SETTINGS}`}),
	saved: msg({message: 'Saved.', comment: `Shown after the settings were saved. ${SETTINGS}`}),
	moveUp: msg({message: 'Move up', comment: `Accessible label of the button that moves a row up. ${SETTINGS}`}),
	moveDown: msg({message: 'Move down', comment: `Accessible label of the button that moves a row down. ${SETTINGS}`}),
	confirm: msg({message: 'Yes, go ahead', comment: `Button that confirms a destructive change. ${SETTINGS}`}),
	you: msg({message: '(you)', comment: `Shown after the person's own name in a list of members. ${SETTINGS}`}),
	slugNote: msg({
		message: 'Changing the address name changes the project’s links; old links stop working.',
		comment: `Note under the address name in General settings. ${SETTINGS}`,
	}),
};

export const BOARD_SETTINGS_TEXT = {
	stages: msg({message: 'Stages', comment: `Heading of the board's stages. ${SETTINGS}`}),
	stagesIntro: msg({
		message:
			'The board’s columns, left to right. Cards in a closing stage count as finished and leave My tasks. A stage that still holds cards can’t be deleted.',
		comment: `Intro of the stages list. My tasks is a Forge page; keep its name as translated there. ${SETTINGS}`,
	}),
	stageName: msg({message: 'Stage name', comment: `Placeholder and label of a stage's name. ${SETTINGS}`}),
	closes: msg({message: 'Closing', comment: `Checkbox that marks a stage as finished work (Done, Live). ${SETTINGS}`}),
	deleteStage: msg({
		message: 'Delete stage',
		comment: `Accessible label of the button that removes a stage. ${SETTINGS}`,
	}),
	addStage: msg({message: '+ Add stage', comment: `Button that adds a stage. ${SETTINGS}`}),
	saveStages: msg({message: 'Save stages', comment: `Button that saves the stages. ${SETTINGS}`}),
	stageNameMissing: msg({message: 'Every stage needs a name.', comment: `Error when a stage has no name. ${SETTINGS}`}),
	areas: msg({message: 'Areas', context: 'forge-settings', comment: `Heading of the board's areas. ${SETTINGS}`}),
	areasIntro: msg({
		message: 'Areas group cards by team or topic. An area that cards still use can’t be deleted.',
		comment: `Intro of the areas list. ${SETTINGS}`,
	}),
	noAreas: msg({message: 'No areas yet.', comment: `Shown when the board has no areas. ${SETTINGS}`}),
	newArea: msg({message: 'New area', comment: `Placeholder and label of the new area's name. ${SETTINGS}`}),
	addArea: msg({message: 'Add area', comment: `Button that adds the area. ${SETTINGS}`}),
	deleteArea: msg({
		message: 'Delete area {name}',
		comment: `Accessible label of the button that deletes an area. {name} is the area. ${SETTINGS}`,
	}),
	areaExists: msg({
		message: 'There is already an area with this name.',
		comment: `Error for a repeated area name. ${SETTINGS}`,
	}),
};

export const ROLES_TEXT = {
	intro: msg({
		message:
			'Members hold one or more roles, and each role is a set of permissions. The arrows set the order roles are listed in. You can’t grant permissions you don’t hold.',
		comment: `Intro of the Roles tab. ${SETTINGS}`,
	}),
	newRole: msg({message: 'New role', comment: `Button that opens the editor for a new role. ${SETTINGS}`}),
	edit: msg({message: 'Edit', context: 'forge-role', comment: `Button that opens a role in the editor. ${SETTINGS}`}),
	delete: msg({message: 'Delete', context: 'forge-role', comment: `Button that deletes a role. ${SETTINGS}`}),
	deleteConfirm: msg({
		message: 'Delete the role {name}? Its members keep their other roles.',
		comment: `Confirmation before deleting a role. {name} is the role. ${SETTINGS}`,
	}),
	members: msg({
		message: '{count, plural, one {# member} other {# members}}',
		comment: `How many members hold a role. ${SETTINGS}`,
	}),
	editTitle: msg({message: 'Edit role', comment: `Title of the role editor for an existing role. ${SETTINGS}`}),
	newTitle: msg({
		message: 'New role',
		context: 'forge-dialog',
		comment: `Title of the role editor for a new role. ${SETTINGS}`,
	}),
	name: msg({message: 'Role name', comment: `Label of a role's name. ${SETTINGS}`}),
	color: msg({message: 'Colour', context: 'forge-role', comment: `Label of a role's colour. ${SETTINGS}`}),
	permissions: msg({message: 'Permissions', comment: `Heading of a role's permissions. ${SETTINGS}`}),
	notHeld: msg({
		message: 'You don’t hold this permission, so you can’t grant or take it away.',
		comment: `Shown under a permission the person can't change. ${SETTINGS}`,
	}),
	docsNote: msg({
		message: 'Docs arrive in the next update; these permissions take effect then.',
		comment: `Note under the Docs permissions. ${SETTINGS}`,
	}),
	save: msg({message: 'Save role', comment: `Button that saves a role. ${SETTINGS}`}),
	nameMissing: msg({message: 'Enter a name.', comment: `Error when a role has no name. ${SETTINGS}`}),
};

export const MEMBERS_TEXT = {
	loading: msg({message: 'Loading members…', comment: `Shown while the members load. ${SETTINGS}`}),
	loadFailed: msg({message: 'The members couldn’t load', comment: `Title when the members didn't load. ${SETTINGS}`}),
	joined: msg({message: 'Joined {date}', comment: `When a member joined. {date} is a date. ${SETTINGS}`}),
	noRoles: msg({message: 'No roles', comment: `Shown for a member who holds no role. ${SETTINGS}`}),
	changeRoles: msg({message: 'Change roles', comment: `Button that edits a member's roles. ${SETTINGS}`}),
	rolesTitle: msg({
		message: 'Roles of {name}',
		comment: `Title of the dialog that changes a member's roles. {name} is a person. ${SETTINGS}`,
	}),
	saveRoles: msg({message: 'Save roles', comment: `Button that saves a member's roles. ${SETTINGS}`}),
	remove: msg({message: 'Remove', context: 'forge-member', comment: `Button that removes a member. ${SETTINGS}`}),
	removeConfirm: msg({
		message: 'Remove {name} from the project?',
		comment: `Confirmation before removing a member. {name} is a person. ${SETTINGS}`,
	}),
	leave: msg({message: 'Leave project', comment: `Button that makes the person leave the project. ${SETTINGS}`}),
	leaveConfirm: msg({
		message: 'Leave this project? You’ll need a new invite to come back.',
		comment: `Confirmation before leaving the project. ${SETTINGS}`,
	}),
};

export const INVITES_TEXT = {
	intro: msg({
		message: 'Anyone with a Forge HUB account who opens an invite link joins with the invite’s roles.',
		comment: `Intro of the Invites tab. ${SETTINGS}`,
	}),
	newInvite: msg({message: 'New invite', comment: `Heading of the form that creates an invite. ${SETTINGS}`}),
	roles: msg({message: 'Roles', context: 'forge-invite', comment: `Heading of the roles an invite gives. ${SETTINGS}`}),
	maxUses: msg({message: 'Max uses', comment: `Label of how many times an invite can be used. ${SETTINGS}`}),
	maxUsesHint: msg({message: 'Empty: no limit.', comment: `Help under the max uses field. ${SETTINGS}`}),
	expiresIn: msg({message: 'Expires after (days)', comment: `Label of how many days an invite lasts. ${SETTINGS}`}),
	expiresHint: msg({message: 'Empty: never expires.', comment: `Help under the expiry field. ${SETTINGS}`}),
	create: msg({message: 'Create invite', comment: `Button that creates an invite. ${SETTINGS}`}),
	rolesMissing: msg({message: 'Choose at least one role.', comment: `Error when no role is chosen. ${SETTINGS}`}),
	numberInvalid: msg({
		message: 'Enter a whole number from 1 to {max}, or leave it empty.',
		comment: `Error for an invalid max uses or days. ${SETTINGS}`,
	}),
	list: msg({message: 'Active invites', comment: `Heading of the list of invites. ${SETTINGS}`}),
	loading: msg({message: 'Loading invites…', comment: `Shown while the invites load. ${SETTINGS}`}),
	loadFailed: msg({message: 'The invites couldn’t load', comment: `Title when the invites didn't load. ${SETTINGS}`}),
	empty: msg({message: 'No invites.', comment: `Shown when the project has no invites. ${SETTINGS}`}),
	copyLink: msg({message: 'Copy link', comment: `Button that copies an invite link. ${SETTINGS}`}),
	revoke: msg({message: 'Revoke', comment: `Button that revokes an invite. ${SETTINGS}`}),
	revokeConfirm: msg({message: 'Revoke this invite?', comment: `Confirmation before revoking an invite. ${SETTINGS}`}),
	uses: msg({
		message: '{uses, plural, one {# use} other {# uses}}',
		comment: `How many times an invite without a limit was used. ${SETTINGS}`,
	}),
	usesOf: msg({
		message: '{uses} of {max} uses',
		comment: `How many times an invite was used out of its limit. ${SETTINGS}`,
	}),
	expires: msg({message: 'Expires {date}', comment: `When an invite expires. {date} is a date and time. ${SETTINGS}`}),
	neverExpires: msg({message: 'Never expires', comment: `Shown for an invite without an expiry. ${SETTINGS}`}),
	createdBy: msg({message: 'Created by {name}', comment: `Who created an invite. {name} is a person. ${SETTINGS}`}),
};

export const ACTIVITY_TEXT = {
	loading: msg({message: 'Loading activity…', comment: `Shown while the activity loads. ${SETTINGS}`}),
	loadFailed: msg({message: 'The activity couldn’t load', comment: `Title when the activity didn't load. ${SETTINGS}`}),
	empty: msg({message: 'Nothing has happened here yet.', comment: `Shown when the activity is empty. ${SETTINGS}`}),
	intro: msg({
		message: 'Every change in the project, newest first.',
		comment: `Intro of the Activity tab. ${SETTINGS}`,
	}),
	loadMore: msg({message: 'Load more', comment: `Button that loads older activity. ${SETTINGS}`}),
};

const SERVER = `In a project's General settings, the section that links the project to a Forge HUB server (a chat community, not a game server): the server's sidebar then shows the project's Board and Docs. ${SETTINGS}`;

export const SERVER_SETTINGS_TEXT = {
	title: msg({message: 'Forge HUB server', comment: `Heading of the section. ${SERVER}`}),
	intro: msg({
		message:
			'Link this project to a server: its sidebar then shows the project’s Board and Docs above the channels, to the server’s members who are also in this project. Being in the server doesn’t give access to the project, and the project’s roles don’t change the server’s.',
		comment: `Intro of the section. ${SERVER}`,
	}),
	notLinked: msg({message: 'Not linked to a server.', comment: `Shown when the project has no server. ${SERVER}`}),
	unknownServer: msg({
		message: 'A server you aren’t in',
		comment: `Shown instead of the linked server's name when the person isn't in that server. ${SERVER}`,
	}),
	open: msg({
		message: 'Open',
		context: 'forge-server',
		comment: `Button that opens the linked server. ${SERVER}`,
	}),
	unlink: msg({
		message: 'Unlink',
		context: 'forge-server',
		comment: `Button that unlinks the project from its server. ${SERVER}`,
	}),
	unlinkQuestion: msg({
		message: 'Its sidebar stops showing this project. Unlink?',
		comment: `Asked before unlinking the project from its server. ${SERVER}`,
	}),
	linkHeading: msg({
		message: 'Link to a server',
		comment: `Label of the server picker when the project has no server. ${SERVER}`,
	}),
	moveHeading: msg({
		message: 'Link to another server instead',
		comment: `Label of the server picker when the project already has a server (a project has at most one). ${SERVER}`,
	}),
	pick: msg({message: 'Choose a server', comment: `Placeholder of the server picker. ${SERVER}`}),
	link: msg({message: 'Link', context: 'forge-server', comment: `Button that links the chosen server. ${SERVER}`}),
	whoCanLink: msg({
		message: 'You can link a server you own, or one where you have {manage} or {admin}.',
		comment: `Help under the server picker. {manage} and {admin} are permission names (Manage Community, Administrator) as the app shows them. ${SERVER}`,
	}),
	noServers: msg({
		message:
			'You don’t manage any other server. You can link a server you own, or one where you have {manage} or {admin}.',
		comment: `Shown instead of the picker when the person manages no server. {manage} and {admin} are permission names as the app shows them. ${SERVER}`,
	}),
	create: msg({
		message: 'Create a server for this project',
		comment: `Button that starts creating a new server for the project. ${SERVER}`,
	}),
	createExplain: msg({
		message:
			'This creates a new server named “{name}”, with you as its owner, and links this project to it. You can rename it and set up its channels and roles afterwards.',
		comment: `Shown before the person confirms creating a server. {name} is the project's name, used as the server's name. ${SERVER}`,
	}),
	createConfirm: msg({
		message: 'Create and link',
		comment: `Button that creates the server and links the project to it. ${SERVER}`,
	}),
	createFailed: msg({
		message: 'The server couldn’t be created.',
		comment: `Error when creating the server failed without an explanation. ${SERVER}`,
	}),
	createdNotLinked: msg({
		message:
			'The server “{name}” was created, but the project couldn’t be linked to it: {reason} Choose it above to try again.',
		comment: `Error when the server was created but linking failed. {name} is the server's name; {reason} is the explanation, a sentence. ${SERVER}`,
	}),
};
