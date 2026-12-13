// SPDX-License-Identifier: AGPL-3.0-or-later

import {msg} from '@lingui/core/macro';
import type React from 'react';

export const APPLICATION_ICON_DESCRIPTOR = msg({
	message: '{productName} application icon',
	comment: 'Accessible label for the application icon.',
});

export const FluxerIconMark = (props: React.SVGProps<SVGSVGElement>) => (
	<svg
		xmlns="http://www.w3.org/2000/svg"
		viewBox="0 0 512 512"
		role="img"
		data-flx="ui.icons.fluxer-icon.img"
		{...props}
	>
		<rect fill="var(--brand-primary)" height={512} rx={256} width={512} data-flx="ui.icons.fluxer-icon.rect" />
		<path
			fill="var(--brand-primary-fill)"
			d="M256 76L292 235.84L256 335.92L220 235.84ZM207.4 144.04L183.64 249.16L222.52 298.84L185.8 346.36L209.2 436L147.64 338.08L178.6 298.84L146.2 256.72ZM365.8 256.72L333.4 298.84L364.36 338.08L302.8 436L326.2 346.36L289.48 298.84L328.36 249.16L304.6 144.04Z"
			data-flx="ui.icons.fluxer-icon.path"
		/>
	</svg>
);
