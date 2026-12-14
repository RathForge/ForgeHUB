// SPDX-License-Identifier: AGPL-3.0-or-later

import {ForgeHome} from '@app/features/forge/components/ForgeHome';
import {openForgeView, useForgeView} from '@app/features/forge/components/ForgeNavigation';
import styles from '@app/features/forge/components/ForgePage.module.css';
import {availableStaffSections, STAFF_LABELS} from '@app/features/forge/components/ForgeSidebar';
import {JoinPage} from '@app/features/forge/projects/JoinPage';
import {MyTasks} from '@app/features/forge/projects/MyTasks';
import type {ForgeView, StaffSection} from '@app/features/forge/projects/ProjectHelpers';
import {ProjectPage} from '@app/features/forge/projects/ProjectPage';
import ProjectsStore from '@app/features/forge/projects/ProjectsStore';
import {NAV_TEXT} from '@app/features/forge/projects/ProjectText';
import {ForgeInbox} from '@app/features/forge/staff/ForgeInbox';
import {ForgePlayers} from '@app/features/forge/staff/ForgePlayers';
import {ForgeServers} from '@app/features/forge/staff/ForgeServers';
import {staffViewAvailable} from '@app/features/forge/staff/StaffAccess';
import ForgeAccess from '@app/features/forge/state/ForgeAccess';
import {SegmentedTabs} from '@app/features/ui/segmented_tabs/SegmentedTabs';
import MobileLayout from '@app/features/ui/state/MobileLayout';
import {useLingui} from '@lingui/react/macro';
import {observer} from 'mobx-react-lite';
import {useEffect} from 'react';

/** On phones there is no sidebar: these tabs switch between the home page, My tasks and the staff tools. */
type MobileTab = 'home' | 'tasks' | StaffSection;

function mobileTabOf(view: ForgeView): MobileTab {
	if (view.kind === 'staff' || view.kind === 'tasks') return view.kind === 'staff' ? view.section : 'tasks';
	return 'home';
}

function openMobileTab(tab: MobileTab): void {
	if (tab === 'home' || tab === 'tasks') openForgeView({kind: tab});
	else openForgeView({kind: 'staff', section: tab});
}

const MobileSwitcher = observer(function MobileSwitcher({view}: {view: ForgeView}) {
	const {i18n} = useLingui();
	const tabs: Array<{id: MobileTab; label: string}> = [
		{id: 'home', label: i18n._(NAV_TEXT.home)},
		{id: 'tasks', label: i18n._(NAV_TEXT.myTasks)},
		...availableStaffSections().map((section) => ({id: section, label: i18n._(STAFF_LABELS[section])})),
	];
	return (
		<SegmentedTabs<MobileTab>
			className={styles.switcher}
			ariaLabel={i18n._(NAV_TEXT.navLabel)}
			selectedTab={mobileTabOf(view)}
			onTabChange={openMobileTab}
			tabs={tabs}
			data-flx="forge.forge-page.mobile-switcher.switcher"
		/>
	);
});

function ViewBody({view}: {view: ForgeView}) {
	switch (view.kind) {
		case 'home':
			return <ForgeHome data-flx="forge.forge-page.view-body.forge-home" />;
		case 'tasks':
			return <MyTasks data-flx="forge.forge-page.view-body.my-tasks" />;
		case 'project':
			return (
				<ProjectPage slug={view.slug} section={{kind: 'board'}} data-flx="forge.forge-page.view-body.project-page" />
			);
		case 'docs':
			return (
				<ProjectPage
					slug={view.slug}
					section={{kind: 'docs', page: view.page}}
					data-flx="forge.forge-page.view-body.project-page--3"
				/>
			);
		case 'settings':
			return (
				<ProjectPage
					slug={view.slug}
					section={{kind: 'settings', tab: view.tab}}
					data-flx="forge.forge-page.view-body.project-page--2"
				/>
			);
		case 'join':
			return <JoinPage code={view.code} data-flx="forge.forge-page.view-body.join-page" />;
		case 'staff':
			if (!staffViewAvailable(view.section)) return <ForgeHome data-flx="forge.forge-page.view-body.forge-home--2" />;
			if (view.section === 'inbox') return <ForgeInbox data-flx="forge.forge-page.view-body.forge-inbox" />;
			if (view.section === 'servers') return <ForgeServers data-flx="forge.forge-page.view-body.forge-servers" />;
			return <ForgePlayers data-flx="forge.forge-page.view-body.forge-players" />;
	}
}

export const ForgePage = observer(function ForgePage() {
	const view = useForgeView();
	useEffect(() => {
		void ForgeAccess.load();
	}, []);
	useEffect(() => ProjectsStore.watch(), []);
	const showSwitcher =
		MobileLayout.enabled && view.kind !== 'project' && view.kind !== 'settings' && view.kind !== 'docs';
	return (
		<div className={styles.column} data-flx="forge.forge-page.column">
			{showSwitcher && <MobileSwitcher view={view} data-flx="forge.forge-page.mobile-switcher" />}
			<ViewBody view={view} data-flx="forge.forge-page.view-body" />
		</div>
	);
});
