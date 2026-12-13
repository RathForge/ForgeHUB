# forge-bridge

forge-bridge is the service behind Forge HUB's Forge tabs. Fluxer's API checks the user's login, then forwards each Forge route over its internal message bus (NATS) to forge-bridge, which answers it. forge-bridge will talk to the Rath Forge staff panel and the Rathforge Hub on the staff member's behalf.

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

## Image

`pnpm --filter forge_bridge build` bundles the bridge into `dist/main.mjs`, and `Dockerfile` puts that on Node. The `forgehub images` workflow builds and pushes it, and [`deploy/forgehub`](../deploy/forgehub) runs it next to Forge HUB.

## Tests

```sh
pnpm --filter forge_bridge test
```

The NATS test runs when `FORGE_BRIDGE_TEST_NATS_URL` points at a NATS server, for example `nats-server -p 4333` and `FORGE_BRIDGE_TEST_NATS_URL=nats://127.0.0.1:4333`.

## Fluxer change it relies on

Fluxer extensions only received the user's id. Forge HUB adds an opt-in `user_connections` list to an extension's config: Fluxer then includes the user's verified links to those providers (provider id, account id, account name) with each route call. See `fluxer_api/src/api/extension/ExtensionUserConnections.ts`.
