// SPDX-License-Identifier: AGPL-3.0-or-later

import {type ProjectFields, readErrorBody} from '@app/features/forge/projects/ProjectHelpers';
import type {
	ActivityEntry,
	Invite,
	InvitePreview,
	Member,
	MyTasksResponse,
	Permission,
	ProjectDetail,
	ProjectSummary,
	ProjectsResponse,
} from '@app/features/forge/projects/ProjectTypes';
import {http} from '@app/features/platform/transport/RestTransport';
import {HttpError} from '@app/features/platform/types/EndpointError';
import {APIErrorCodes} from '@fluxer/constants/src/ApiErrorCodes';

/** Served by forge-bridge through the Fluxer server extension, like /forge/me. */
const PROJECTS = '/forge/projects';
const MCP_KEY = '/forge/mcp-key';

export const projectPath = (slug: string) => `${PROJECTS}/${encodeURIComponent(slug)}`;

export async function fetchProjects(): Promise<ProjectsResponse> {
	return (await http.get<ProjectsResponse>(PROJECTS)).body;
}

/** Forge admins only. */
export async function createProject(fields: ProjectFields): Promise<ProjectDetail> {
	return (await http.post<ProjectDetail>(PROJECTS, {body: fields})).body;
}

export async function fetchProject(slug: string): Promise<ProjectDetail> {
	return (await http.get<ProjectDetail>(projectPath(slug))).body;
}

export async function updateProject(slug: string, changes: Partial<ProjectFields>): Promise<ProjectDetail> {
	return (await http.patch<ProjectDetail>(projectPath(slug), {body: changes})).body;
}

/**
 * Links the project to a Forge HUB server (replacing any other link): its sidebar then shows the project's board and
 * docs. Needs project.settings here, and owning the server or holding Manage Server or Administrator there.
 */
export async function linkProjectServer(slug: string, guildId: string): Promise<ProjectDetail> {
	return (await http.put<ProjectDetail>(`${projectPath(slug)}/server/${encodeURIComponent(guildId)}`, {body: {}})).body;
}

/** Unlinks the project from its server (project.settings). */
export async function unlinkProjectServer(slug: string): Promise<ProjectDetail> {
	return (await http.delete<ProjectDetail>(`${projectPath(slug)}/server`)).body;
}

/** The whole list: a stage without id is new, a stage left out is deleted. */
export async function saveStages(
	slug: string,
	stages: Array<{id?: string; name: string; closes: boolean}>,
): Promise<ProjectDetail> {
	return (await http.put<ProjectDetail>(`${projectPath(slug)}/stages`, {body: {stages}})).body;
}

export async function addArea(slug: string, name: string): Promise<ProjectDetail> {
	return (await http.post<ProjectDetail>(`${projectPath(slug)}/areas`, {body: {name}})).body;
}

export async function deleteArea(slug: string, area: string): Promise<ProjectDetail> {
	return (await http.delete<ProjectDetail>(`${projectPath(slug)}/areas/${encodeURIComponent(area)}`)).body;
}

export interface RoleFields {
	name: string;
	color: string;
	permissions: Array<Permission>;
}

export async function createRole(slug: string, fields: RoleFields): Promise<ProjectDetail> {
	return (await http.post<ProjectDetail>(`${projectPath(slug)}/roles`, {body: fields})).body;
}

export async function updateRole(
	slug: string,
	role: string,
	changes: Partial<RoleFields> & {position?: number},
): Promise<ProjectDetail> {
	return (await http.patch<ProjectDetail>(`${projectPath(slug)}/roles/${encodeURIComponent(role)}`, {body: changes}))
		.body;
}

export async function deleteRole(slug: string, role: string): Promise<ProjectDetail> {
	return (await http.delete<ProjectDetail>(`${projectPath(slug)}/roles/${encodeURIComponent(role)}`)).body;
}

export async function fetchMembers(slug: string): Promise<Array<Member>> {
	return (await http.get<{members: Array<Member>}>(`${projectPath(slug)}/members`)).body.members;
}

export async function setMemberRoles(slug: string, user: string, roles: Array<string>): Promise<Member> {
	return (await http.patch<Member>(`${projectPath(slug)}/members/${encodeURIComponent(user)}`, {body: {roles}})).body;
}

/** Removes a member; with the person's own id, leaves the project. */
export async function removeMember(slug: string, user: string): Promise<void> {
	await http.delete(`${projectPath(slug)}/members/${encodeURIComponent(user)}`);
}

export async function fetchInvites(slug: string): Promise<Array<Invite>> {
	return (await http.get<{invites: Array<Invite>}>(`${projectPath(slug)}/invites`)).body.invites;
}

export interface InviteFields {
	roles: Array<string>;
	/** null: no limit. */
	max_uses: number | null;
	/** null: never expires. */
	expires_in_days: number | null;
}

export async function createInvite(slug: string, fields: InviteFields): Promise<Invite> {
	return (await http.post<Invite>(`${projectPath(slug)}/invites`, {body: fields})).body;
}

export async function revokeInvite(slug: string, code: string): Promise<void> {
	await http.delete(`${projectPath(slug)}/invites/${encodeURIComponent(code)}`);
}

export async function fetchInvitePreview(code: string): Promise<InvitePreview> {
	return (await http.get<InvitePreview>(`/forge/invites/${encodeURIComponent(code)}`)).body;
}

export async function acceptInvite(code: string): Promise<ProjectSummary> {
	return (await http.post<ProjectSummary>(`/forge/invites/${encodeURIComponent(code)}`, {body: {}})).body;
}

/** Newest first; `before` is the id of the last entry already shown. */
export async function fetchActivity(slug: string, before: number | null): Promise<Array<ActivityEntry>> {
	const query = before == null ? undefined : {before: String(before)};
	return (await http.get<{entries: Array<ActivityEntry>}>(`${projectPath(slug)}/activity`, {query})).body.entries;
}

export async function fetchMyTasks(): Promise<MyTasksResponse> {
	return (await http.get<MyTasksResponse>('/forge/my-tasks')).body;
}

export interface McpKeyStatus {
	exists: boolean;
	created_at: string | null;
	endpoint: string;
}

export interface McpKeyCreated {
	key: string;
	endpoint: string;
	created_at: string;
}

export async function fetchMcpKey(): Promise<McpKeyStatus> {
	return (await http.get<McpKeyStatus>(MCP_KEY)).body;
}

/**
 * A sudo route. Sent with an empty body: when Fluxer answers SUDO_MODE_REQUIRED, the REST client opens the usual
 * sudo verification modal (password, authenticator, passkey or email code) and repeats the request with the proof.
 */
export async function createMcpKey(): Promise<McpKeyCreated> {
	return (await http.post<McpKeyCreated>(MCP_KEY, {body: {}})).body;
}

export async function deleteMcpKey(): Promise<void> {
	await http.delete(MCP_KEY);
}

export interface ForgeFailure {
	status: number | null;
	/** The bridge's code (unauthorized, not_found, not_allowed, invalid, conflict, projects_unavailable…), or null. */
	code: string | null;
	/** The bridge's own explanation, to show as is; '' when there is none. */
	message: string;
}

export function forgeFailureOf(error: unknown): ForgeFailure {
	if (!(error instanceof HttpError)) return {status: null, code: null, message: ''};
	const body = readErrorBody(error.body);
	return {status: error.status, code: body?.code ?? null, message: body?.message ?? ''};
}

export function isConflict(failure: ForgeFailure): boolean {
	return failure.status === 409 || failure.code === 'conflict';
}

/** The person closed the sudo verification modal instead of confirming. */
export function isSudoCancelled(failure: ForgeFailure): boolean {
	return failure.code === APIErrorCodes.SUDO_MODE_REQUIRED;
}
