// SPDX-License-Identifier: AGPL-3.0-or-later

import {formatDue} from '@app/features/forge/board/BoardHelpers';
import {openCardModal} from '@app/features/forge/board/BoardModals';
import {BOARD_TEXT, PRIORITY_TEXT} from '@app/features/forge/board/BoardText';
import {TypeIcon} from '@app/features/forge/board/CardTile';
import {openProject} from '@app/features/forge/components/ForgeNavigation';
import type {TaskCard} from '@app/features/forge/projects/ProjectHelpers';
import {ColorDot, ForgeError, ForgeLoading} from '@app/features/forge/projects/ProjectParts';
import styles from '@app/features/forge/projects/Projects.module.css';
import {TASKS_TEXT} from '@app/features/forge/projects/ProjectText';
import TasksStore from '@app/features/forge/projects/TasksStore';
import {Button} from '@app/features/ui/button/Button';
import {useLingui} from '@lingui/react/macro';
import {clsx} from 'clsx';
import {observer} from 'mobx-react-lite';
import type React from 'react';
import {useEffect} from 'react';

function TaskRow({card}: {card: TaskCard}) {
	const {i18n} = useLingui();
	return (
		<li data-flx="forge.projects.my-tasks.task-row.li">
			<button
				type="button"
				className={styles.taskRow}
				onClick={() => openCardModal({slug: card.project.slug, number: card.number})}
				data-flx="forge.projects.my-tasks.task-row.task-row.open-card-modal.button"
			>
				<TypeIcon type={card.type} data-flx="forge.projects.my-tasks.task-row.type-icon" />
				<span className={styles.ref} data-flx="forge.projects.my-tasks.task-row.ref">
					{card.ref}
				</span>
				<span className={styles.taskTitle} data-flx="forge.projects.my-tasks.task-row.task-title">
					{card.title}
				</span>
				<span className={styles.taskMeta} data-flx="forge.projects.my-tasks.task-row.task-meta">
					{card.blocked && (
						<span className={styles.danger} data-flx="forge.projects.my-tasks.task-row.danger">
							{i18n._(BOARD_TEXT.blocked)}
						</span>
					)}
					<span data-flx="forge.projects.my-tasks.task-row.stage">{card.stage_name}</span>
					{card.priority !== 'normal' && (
						<span data-flx="forge.projects.my-tasks.task-row.span">{i18n._(PRIORITY_TEXT[card.priority])}</span>
					)}
					{card.area && <span data-flx="forge.projects.my-tasks.task-row.span--2">{card.area}</span>}
					{card.due && (
						<span data-flx="forge.projects.my-tasks.task-row.span--3">
							{i18n._(BOARD_TEXT.due, {date: formatDue(card.due)})}
						</span>
					)}
				</span>
			</button>
		</li>
	);
}

/** /channels/@forge/tasks: open cards assigned to the person, grouped by project. */
export const MyTasks = observer(function MyTasks() {
	const {i18n} = useLingui();
	useEffect(() => TasksStore.watch(), []);
	let body: React.ReactNode;
	if (TasksStore.state === 'idle' || TasksStore.state === 'loading') {
		body = <ForgeLoading label={TASKS_TEXT.loading} data-flx="forge.projects.my-tasks.forge-loading" />;
	} else if (TasksStore.state === 'error') {
		body = (
			<ForgeError
				title={TASKS_TEXT.loadFailed}
				failure={TasksStore.failure}
				onRetry={() => void TasksStore.refresh()}
				data-flx="forge.projects.my-tasks.forge-error"
			/>
		);
	} else if (TasksStore.groups.length === 0) {
		body = (
			<p className={styles.muted} data-flx="forge.projects.my-tasks.muted">
				{i18n._(TASKS_TEXT.empty)}
			</p>
		);
	} else {
		body = TasksStore.groups.map(({project, cards}) => (
			<section key={project.slug} className={styles.group} data-flx="forge.projects.my-tasks.group">
				<div className={styles.groupHead} data-flx="forge.projects.my-tasks.group-head">
					<h3 className={clsx(styles.projectTitle, styles.groupTitle)} data-flx="forge.projects.my-tasks.project-title">
						<ColorDot color={project.color} data-flx="forge.projects.my-tasks.color-dot" />
						<bdi data-flx="forge.projects.my-tasks.bdi">{project.name}</bdi>
						<span className={styles.key} data-flx="forge.projects.my-tasks.key">
							{project.key}
						</span>
					</h3>
					<Button
						variant="secondary"
						small
						onClick={() => openProject(project.slug)}
						data-flx="forge.projects.my-tasks.button.open-project"
					>
						{i18n._(TASKS_TEXT.openBoard)}
					</Button>
				</div>
				<ul className={styles.taskList} data-flx="forge.projects.my-tasks.task-list">
					{cards.map((card) => (
						<TaskRow key={card.id} card={card} data-flx="forge.projects.my-tasks.task-row" />
					))}
				</ul>
			</section>
		));
	}
	return (
		<div className={styles.view} data-flx="forge.projects.my-tasks.view">
			<h2 className={styles.viewTitle} data-flx="forge.projects.my-tasks.view-title">
				{i18n._(TASKS_TEXT.title)}
			</h2>
			<p className={styles.muted} data-flx="forge.projects.my-tasks.muted--2">
				{i18n._(TASKS_TEXT.intro)}
			</p>
			{body}
		</div>
	);
});
