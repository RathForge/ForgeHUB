# SPDX-License-Identifier: AGPL-3.0-or-later
# forge-bridge's image. Build the bundle first (pnpm --filter forge_bridge build), then build with
# forge_bridge/ as the context: the repository's .dockerignore leaves out every dist folder.
FROM node:22-trixie-slim@sha256:8aab0e10f343ab58893adc2250a47ec2bd1d3bf0d255e2d971a3045abbaea4e1

ENV NODE_ENV=production
WORKDIR /opt/forge-bridge
COPY dist/ ./
USER node
CMD ["node", "--enable-source-maps", "main.mjs"]
