# forge-bridge

forge-bridge is the service behind Forge HUB's Forge tabs. Fluxer's API checks the user's login, then forwards each Forge route over its internal message bus (NATS) to forge-bridge, which answers it. forge-bridge asks the Rath Forge staff panel who is staff, and keeps the staff board.

## Routes

| Route | Answers |
| --- | --- |
| `GET /forge/me` | The user's linked Discord account and their staff panel role and grants |

`GET /forge/me` returns `panel.status`, which the Forge page uses to pick what to show:

| Status | Meaning |
| --- | --- |
| `needs_discord` | The user hasn't linked Discord in Settings > Connections |
| `not_configured` | Discord is linked, but forge-bridge has no panel client yet |
| `no_role` | The panel has no role for this Discord account |
| `unavailable` | The panel didn't answer |
| `ok` | `panel.access` holds the role and grants |

It asks the staff panel (forge-platform) what each linked staff member may do: `GET /api/hub/me` with the panel's `hub` service token and the member's Discord id (`src/PanelHttp.ts`). Without a panel address and token, every linked user gets `not_configured`.

### Staff views

The panel's read views (`src/views/StaffViews.ts`), asked as the person's linked Discord account through the panel's Forge HUB API (`/api/hub/…`), so each shows exactly what their panel role shows. The panel's JSON comes back as it is; its refusals come back as `no_role`, `not_allowed`, `not_found`, `invalid`, `rate_limited`, `feature_off`, `server_unreachable` or `panel_error`, with the panel's key as `panel_key`. Nothing here writes.

| Route | Answers | Panel route | Needs |
| --- | --- | --- | --- |
| `GET /forge/inbox` | The ticket queue (`status`, `server`, `category`, `claimedBy`, `opener`, `q`, `sort`, `page`) | `/api/hub/tickets` | `tickets.read` |
| `GET /forge/inbox/:id` | One ticket and its messages (no appeals; files by name only) | `/api/hub/tickets/:id` | `tickets.read` |
| `GET /forge/servers` | The game servers and their status | `/api/hub/servers` | `server.view` |
| `GET /forge/players` | A player search on one server or `all` (`server`, `q`, `limit`) | `/api/hub/players` | `players.view` |
| `GET /forge/players/:server/:accountId` | One account: characters, bans and warnings, without personal data | `/api/hub/players/:server/:accountId` | `players.view` |

### Board

The staff board (`src/board/`) is kept by the bridge itself, in a SQLite file (`FORGE_BOARD_DB`); the panel only says who is staff. Its routes answer staff with a panel role (asked by Discord id, and kept for 30 seconds), and refuse others with `needs_discord`, `no_role` or `board_unavailable`.

| Route | Answers |
| --- | --- |
| `GET /forge/board` | The stages, the areas and a summary of every card that isn't archived |
| `GET /forge/board/cards/:id` | One card in full |
| `POST /forge/board/areas` | Adds an area |
| `POST /forge/board/cards` | Adds a card |
| `PATCH /forge/board/cards/:id` | Changes a card; `revision` must be its current one, or it answers 409 `conflict` |
| `POST /forge/board/cards/:id/move` | Moves a card to the end of another stage |
| `DELETE /forge/board/cards/:id` | Archives a card |
| `GET`, `POST`, `DELETE /forge/board/mcp-key` | The person's MCP key: whether there is one, a new one (a sudo route, shown once), or none |
| `POST /forge/mcp` | The board as an MCP server, for the key in `X-Forge-Key` (no Fluxer login) |
| `POST /forge/discord/interactions` | Discord's `/card` (`/cartao`) command, signed by Discord (no Fluxer login) |

New and moved cards are posted to a channel webhook when `FORGE_BOARD_WEBHOOK_URL` is set. The notices wait in the board's file and are tried again until the channel takes them.

## Set up on an instance

1. In the admin panel, add a connection provider for Discord with the id `discord` (OAuth2, authorization `https://discord.com/oauth2/authorize`, token `https://discord.com/api/oauth2/token`, user info `https://discord.com/api/users/@me`, scope `identify`, id path `id`, name path `username`).
2. Set `FLUXER_API_EXTENSIONS` on the API to the contents of [`deploy/forgehub/extensions.json`](../deploy/forgehub/extensions.json), or `FLUXER_API_EXTENSIONS_FILE` to its path. Its `user_connections: ["discord"]` makes Fluxer forward each user's verified Discord link with the request.
3. Run forge-bridge where it can reach the instance's NATS server:

   ```sh
   FORGE_BRIDGE_NATS_URL=nats://127.0.0.1:4222 pnpm --filter forge_bridge start
   ```

| Variable | Default | What it sets |
| --- | --- | --- |
| `FORGE_BRIDGE_NATS_URL` | `nats://127.0.0.1:4222` | The NATS server Fluxer's API uses |
| `FORGE_BRIDGE_NATS_TOKEN` | none | The NATS token, if the server needs one |
| `FORGE_BRIDGE_NATS_TOKEN_FILE` | none | A file with the NATS token, in place of `FORGE_BRIDGE_NATS_TOKEN` |
| `FORGE_BRIDGE_SUBJECT` | `forge.bridge` | Must match `subject` in `extensions.json` |
| `FORGE_DISCORD_PROVIDER` | `discord` | The id of the Discord connection provider |
| `FORGE_PANEL_SOCKET` | none | A Unix socket that forwards to the panel (how the bridge reaches it from a container) |
| `FORGE_PANEL_URL` | none | The panel's loopback URL, such as `http://127.0.0.1:27100`, in place of `FORGE_PANEL_SOCKET` |
| `FORGE_PANEL_TOKEN` | none | The panel's `hub` service token (`forge-panel-cli service-token issue --service hub`) |
| `FORGE_PANEL_TOKEN_FILE` | none | A file with that token, in place of `FORGE_PANEL_TOKEN` |
| `FORGE_BOARD_DB` | none | The board's SQLite file; without it the board routes answer `board_unavailable` |
| `FORGE_PUBLIC_ORIGIN` | none | Forge HUB's public origin, such as `https://forgehub.example.com` (needed with `FORGE_BOARD_DB`) |
| `FORGE_BOARD_WEBHOOK_URL` | none | A channel webhook for board notices (or `FORGE_BOARD_WEBHOOK_URL_FILE`) |
| `FORGE_DISCORD_APPLICATION_ID`, `FORGE_DISCORD_GUILD_ID`, `FORGE_DISCORD_PUBLIC_KEY` | none | Discord's `/card` command: the application, the team server and the application's public key (all three or none) |

Two one-off commands run in the same image: `node main.mjs board-import <fluxer.sqlite>` copies the Chronix team board's areas and cards once, and `FORGE_DISCORD_BOT_TOKEN=… node main.mjs discord-register` registers the Discord command on the team server.

## Image

`pnpm --filter forge_bridge build` bundles the bridge into `dist/main.mjs`, and `Dockerfile` puts that on Node. The `forgehub images` workflow builds and pushes it, and [`deploy/forgehub`](../deploy/forgehub) runs it next to Forge HUB.

## Tests

```sh
pnpm --filter forge_bridge test
```

The NATS test runs when `FORGE_BRIDGE_TEST_NATS_URL` points at a NATS server, for example `nats-server -p 4333` and `FORGE_BRIDGE_TEST_NATS_URL=nats://127.0.0.1:4333`.

## Fluxer change it relies on

Fluxer extensions only received the user's id. Forge HUB adds an opt-in `user_connections` list to an extension's config: Fluxer then includes the user's verified links to those providers (provider id, account id, account name) with each route call. See `fluxer_api/src/api/extension/ExtensionUserConnections.ts`.
