// SPDX-License-Identifier: AGPL-3.0-or-later

import styles from '@app/features/app/components/layout/GuildLayout.module.css';
import {GuildSidebar} from '@app/features/app/components/layout/GuildSidebar';
import {ForgeHeader} from '@app/features/forge/components/ForgeHeader';
import {ForgePage} from '@app/features/forge/components/ForgePage';
import {ForgeSidebar} from '@app/features/forge/components/ForgeSidebar';
import MobileLayout from '@app/features/ui/state/MobileLayout';
import {observer} from 'mobx-react-lite';

export const ForgeLayout = observer(function ForgeLayout() {
	if (MobileLayout.enabled) {
		return <ForgePage data-flx="forge.forge-layout.forge-page.mobile" />;
	}
	return (
		<div className={styles.guildLayoutContainer} data-flx="forge.forge-layout.container">
			<div className={styles.guildLayoutContent} data-flx="forge.forge-layout.content">
				<GuildSidebar
					header={<ForgeHeader data-flx="forge.forge-layout.forge-header" />}
					content={<ForgeSidebar data-flx="forge.forge-layout.forge-sidebar" />}
					data-flx="forge.forge-layout.guild-sidebar"
				/>
				<div className={styles.guildMainContent} data-flx="forge.forge-layout.main-content">
					<ForgePage data-flx="forge.forge-layout.forge-page" />
				</div>
			</div>
		</div>
	);
});
