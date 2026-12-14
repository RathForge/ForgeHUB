# SPDX-License-Identifier: AGPL-3.0-or-later
# forge-bridge's image. Build the bundle first (pnpm --filter forge_bridge build), then build with
# forge_bridge/ as the context: the repository's .dockerignore leaves out every dist folder.
FROM node:22-trixie-slim@sha256:8aab0e10f343ab58893adc2250a47ec2bd1d3bf0d255e2d971a3045abbaea4e1

ENV NODE_ENV=production
WORKDIR /opt/forge-bridge
COPY dist/ ./
# The board's SQLite file lives here, in a volume. A new named volume takes this folder's owner (uid 65532, the user
# deploy/forgehub/compose.yaml runs the bridge as).
RUN mkdir -p /var/lib/forge-bridge && chown 65532:65532 /var/lib/forge-bridge
USER node
# node:sqlite is still marked experimental in Node 22; the board uses only its stable core.
CMD ["node", "--enable-source-maps", "--disable-warning=ExperimentalWarning", "main.mjs"]
