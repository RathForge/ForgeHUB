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

The panel client is not written yet: the panel's API is in forge-platform, which isn't readable from where this was built. Until then every linked user gets `not_configured`. The interface to implement is `PanelClient` in `src/Panel.ts`.

## Set up on an instance

1. In the admin panel, add a connection provider for Discord with the id `discord` (OAuth2, authorization `https://discord.com/oauth2/authorize`, token `https://discord.com/api/oauth2/token`, user info `https://discord.com/api/users/@me`, scope `identify`, id path `id`, name path `username`).
2. Set `FLUXER_API_EXTENSIONS` on the API to the contents of `extension.json`. Its `user_connections: ["discord"]` makes Fluxer forward each user's verified Discord link with the request.
3. Run forge-bridge where it can reach the instance's NATS server:

   ```sh
   FORGE_BRIDGE_NATS_URL=nats://127.0.0.1:4222 pnpm --filter forge_bridge start
   ```

| Variable | Default | What it sets |
| --- | --- | --- |
| `FORGE_BRIDGE_NATS_URL` | `nats://127.0.0.1:4222` | The NATS server Fluxer's API uses |
| `FORGE_BRIDGE_NATS_TOKEN` | none | The NATS token, if the server needs one |
| `FORGE_BRIDGE_SUBJECT` | `forge.bridge` | Must match `subject` in `extension.json` |
| `FORGE_DISCORD_PROVIDER` | `discord` | The id of the Discord connection provider |

## Tests

```sh
pnpm --filter forge_bridge test
```

The NATS test runs when `FORGE_BRIDGE_TEST_NATS_URL` points at a NATS server, for example `nats-server -p 4333` and `FORGE_BRIDGE_TEST_NATS_URL=nats://127.0.0.1:4333`.

## Fluxer change it relies on

Fluxer extensions only received the user's id. Forge HUB adds an opt-in `user_connections` list to an extension's config: Fluxer then includes the user's verified links to those providers (provider id, account id, account name) with each route call. See `fluxer_api/src/api/extension/ExtensionUserConnections.ts`.
