# forge-bridge

forge-bridge is the service behind Forge HUB's Forge tabs. Fluxer's API checks the user's login, then forwards each Forge route over its internal message bus (NATS) to forge-bridge, which answers it. forge-bridge asks the Rath Forge staff panel who is staff, and keeps Forge's projects: their roles, members and boards.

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

### Projects

Projects (`src/projects/`) are kept by the bridge itself, in a SQLite file (`FORGE_BOARD_DB`); the design is [docs/forge/PROJECTS_DESIGN.md](../docs/forge/PROJECTS_DESIGN.md) and the shapes are in [`ProjectTypes.ts`](./src/projects/ProjectTypes.ts). They don't need Discord or a panel role: each project has its own roles, each a set of permissions (`project.view`, `cards.create`, `roles.manage`…), and the bridge checks them on every request, wherever it comes from (the app, MCP or Discord). Nobody can hand out a permission they don't hold, and a project always keeps someone who can manage its members and roles. Forge admins (`FORGE_ADMIN_USERS`) create projects and may act in all of them. Every change goes to the project's activity list.

| Route | Answers | Needs |
| --- | --- | --- |
| `GET /forge/projects` | The person, whether they are a Forge admin, and the projects they can see with their permissions | |
| `POST /forge/projects` | Creates a project; its creator becomes its Lead | Forge admin |
| `GET`, `PATCH /forge/projects/:project` | The project with its stages, areas, game servers and roles; changes its name, address, key, colour, game servers | `project.view`; `project.settings` |
| `PUT /forge/projects/:project/stages` | The board's stages, in order (a stage with cards can't be removed) | `board.configure` |
| `POST`, `DELETE /forge/projects/:project/areas[/:area]` | Adds or removes an area (not one in use) | `board.configure` |
| `POST`, `PATCH`, `DELETE /forge/projects/:project/roles[/:role]` | Creates, changes, reorders or deletes a role | `roles.manage` |
| `PUT /forge/projects/:project/server/:guild` | Links the project to a Forge HUB server, whose sidebar then shows its board and docs to members who can see them. Fluxer checks the caller is in the server (the route's `guild_param`) and forwards their permissions there | `project.settings`, and Manage Server, Administrator or ownership in that server |
| `DELETE /forge/projects/:project/server` | Unlinks it | `project.settings` |
| `GET /forge/projects/:project/members` | The members and their roles | `project.view` |
| `PATCH`, `DELETE /forge/projects/:project/members/:user` | Changes a member's roles, or removes them (anyone can leave) | `members.manage` |
| `GET`, `POST`, `DELETE /forge/projects/:project/invites[/:code]` | Invite links with roles, a number of uses and an expiry | `members.invite` |
| `GET`, `POST /forge/invites/:code` | What an invite gives; accepts it | signed in |
| `GET /forge/projects/:project/activity` | Who changed what, newest first, 50 at a time (`before`) | `project.settings` |
| `GET /forge/projects/:project/board` | The stages, areas, game servers, members and a summary of every card | `cards.read` |
| `POST /forge/projects/:project/cards` | Adds a card, numbered per project (`CRX-12`) | `cards.create` |
| `GET`, `PATCH /forge/projects/:project/cards/:number` | One card with its comments and sub-cards; changes it (`revision` must be current, or 409 `conflict`) | `cards.read`; `cards.edit`, or `cards.edit_own` for your own or assigned cards, plus `cards.move` to change its stage |
| `POST /forge/projects/:project/cards/:number/move` | Moves a card to a stage, above another card (`before`) or at the end | `cards.move` |
| `DELETE /forge/projects/:project/cards/:number` | Archives a card | `cards.archive` |
| `POST /forge/projects/:project/cards/:number/comments`, `DELETE /forge/projects/:project/comments/:id` | Adds a comment; deletes one (its author, or `members.manage`) | `cards.comment` |
| `GET /forge/my-tasks` | The person's open cards across projects | `cards.read` in each |
| `GET`, `POST`, `DELETE /forge/mcp-key` | The person's MCP key: whether there is one, a new one (a sudo route, shown once), or none | signed in |
| `POST /forge/mcp` | Projects as an MCP server, for the key in `X-Forge-Key` (no Fluxer login), in projects where its owner holds `mcp.use` | `mcp.use` |
| `POST /forge/discord/interactions` | Discord's `/card` (`/cartao`) command, signed by Discord (no Fluxer login), as the Forge HUB user who linked that Discord account | `cards.create` |

Refusals are `{code, message}`: `unauthorized`, `not_found` (also for a project you can't see), `not_allowed`, `invalid`, `conflict` or `projects_unavailable`. New and moved cards are posted to a channel webhook when `FORGE_BOARD_WEBHOOK_URL` is set; the notices wait in the file and are tried again until the channel takes them.

The first staff board's file is moved into projects on start: if it had cards, they become the project **Chronix** (`chronix`, key `CRX`) with its areas, and the old tables stay as `legacy_cards` and `legacy_areas`. Its members are whoever a Forge admin invites.

### Docs

Each project has nested pages (`src/projects/Docs.ts`, shapes in [`DocTypes.ts`](./src/projects/DocTypes.ts)), written in the same editor as the Rath Forge Hub website (BlockNote 0.57) so its pages move over unchanged. Every document is checked against an allow-list before it is stored ([`Blocks.ts`](./src/projects/Blocks.ts), ported from the website): only the editor's own block types, props and styles, links to the web, mail or the app, images uploaded here, at most 800,000 bytes. Page mentions, card mentions and page rows store an id only; what they show is looked up for each reader.

A page can be **restricted** to some roles and people, each for reading or editing. The restriction covers its sub-pages, only ever narrows what the roles allow, and never keeps out `docs.restrict` holders. A page someone can't read answers 404, like one that doesn't exist. Search is SQLite FTS5 over page and card text, accents ignored.

| Route | Answers | Needs |
| --- | --- | --- |
| `GET`, `POST /forge/projects/:project/pages` | The pages the person may read, in tree order, with what they may do; creates a page (blank or the feature template), at the top level or under a page they may edit | `docs.read`; `docs.create` |
| `GET /forge/projects/:project/pages/:page` | The page: content, path, sub-pages, pages linking to it, linked cards, what its mentions show, and its restriction for `docs.restrict` | `docs.read` |
| `PUT /forge/projects/:project/pages/:page` | Saves the title and content (`revision` must be current, or 409 `conflict` with who saved; `force` saves anyway) | `docs.edit`, not restricted to reading |
| `PATCH /forge/projects/:project/pages/:page` | Renames it (an edit) or changes its icon (not an edit) | `docs.edit` |
| `DELETE /forge/projects/:project/pages/:page`, `POST …/pages/:page/move`, `POST …/pages/:page/restore`, `GET …/archived-pages` | Archives a page with its sub-pages; moves it under another page or reorders it; brings an archived page back with what was archived with it; lists archived pages | `docs.archive` |
| `PUT /forge/projects/:project/pages/:page/access` | Restricts a page to roles and people, or lifts its restriction | `docs.restrict` |
| `POST /forge/projects/:project/pages/:page/files`, `GET …/files/:file` | Uploads an image (PNG, JPEG, GIF or WebP as a data: URL, checked by its first bytes); serves it to whoever may read its page | `docs.edit`; `docs.read` |
| `PUT`, `DELETE /forge/projects/:project/pages/:page/cards/:number` | Links a card to the page, or unlinks it (cards show their linked pages) | `docs.edit` and `cards.read` |
| `GET /forge/search?q=…[&project=slug]` | Pages and cards matching the words, across the projects the person can see | `docs.read` / `cards.read` in each |

Images live in the same SQLite file as the pages, so backing up the `forge-bridge-data` volume backs up everything.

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
| `FORGE_BOARD_DB` | none | The projects' SQLite file; without it the project routes answer `projects_unavailable` |
| `FORGE_ADMIN_USERS` | none | Forge admins: Forge HUB user ids, separated by commas |
| `FORGE_PUBLIC_ORIGIN` | none | Forge HUB's public origin, such as `https://forgehub.example.com` (needed with `FORGE_BOARD_DB`) |
| `FORGE_BOARD_WEBHOOK_URL` | none | A channel webhook for card notices (or `FORGE_BOARD_WEBHOOK_URL_FILE`) |
| `FORGE_DISCORD_APPLICATION_ID`, `FORGE_DISCORD_GUILD_ID`, `FORGE_DISCORD_PUBLIC_KEY` | none | Discord's `/card` command: the application, the team server and the application's public key (all three or none) |

A one-off command runs in the same image: `FORGE_DISCORD_BOT_TOKEN=… node main.mjs discord-register` registers the Discord command on the team server (again after an update that changes it).

## Image

`pnpm --filter forge_bridge build` bundles the bridge into `dist/main.mjs`, and `Dockerfile` puts that on Node. The `forgehub images` workflow builds and pushes it, and [`deploy/forgehub`](../deploy/forgehub) runs it next to Forge HUB.

## Tests

```sh
pnpm --filter forge_bridge test
```

The NATS test runs when `FORGE_BRIDGE_TEST_NATS_URL` points at a NATS server, for example `nats-server -p 4333` and `FORGE_BRIDGE_TEST_NATS_URL=nats://127.0.0.1:4333`.

## Fluxer change it relies on

Fluxer extensions only received the user's id. Forge HUB adds an opt-in `user_connections` list to an extension's config: Fluxer then includes the user's verified links to those providers (provider id, account id, account name) with each route call. See `fluxer_api/src/api/extension/ExtensionUserConnections.ts`.
