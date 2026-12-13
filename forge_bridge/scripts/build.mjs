// SPDX-License-Identifier: AGPL-3.0-or-later

// Bundles forge-bridge and its NATS client into dist/main.mjs, so the image needs only Node.

import {build} from 'esbuild';

await build({
	entryPoints: ['src/main.ts'],
	outfile: 'dist/main.mjs',
	bundle: true,
	platform: 'node',
	format: 'esm',
	target: 'node22',
	sourcemap: 'linked',
	legalComments: 'linked',
	banner: {js: "import {createRequire} from 'node:module';const require=createRequire(import.meta.url);"},
	logLevel: 'info',
});
