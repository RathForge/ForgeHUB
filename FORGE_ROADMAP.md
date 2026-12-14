# Forge roadmap

What Forge HUB's **Forge** area has, and what comes next. Forge's ready screen promises "the inbox, players, servers,
board and docs"; this is the order they arrive in. Each tool reads the staff panel (forge-platform) as the signed-in
person's linked Discord account, so it shows exactly what their panel role shows.

## Done

| Tool | What it does | Where |
| --- | --- | --- |
| Forge tab | Link Discord, check the panel role, the Overview screen | `fluxer_app/src/features/forge/`, `forge_bridge/` |
| Board | The Chronix team board: areas, five stages, cards with checklist, links and images; channel notices, an MCP server for Claude and Codex, Discord `/cartao` | `forge_bridge/src/board/`, `fluxer_app/src/features/forge/board/` (PR #2) |
| Branding | Logo, wordmark, sign-in background, app icon, symbol and favicon uploaded in the admin panel | Instance Config, 14 Dec 2026 |

## In review

| Tool | What it does | Needs |
| --- | --- | --- |
| Inbox | The panel's ticket queue with its filters, and each ticket's thread, read only (no appeals, files by name) | `tickets.read` |
| Servers | Each game server: online, status, agent version | `server.view` |
| Players | Search one server or all; an account's characters, bans and warnings, without personal data | `players.view` |

Panel: `/api/hub/tickets|servers|players` (forge-platform `feat/hub-reads`). Bridge: `/forge/inbox|servers|players`.
App: the Inbox, Servers and Players sections. They go live together: the panel release first, then Forge HUB.

## Next

1. **Docs.** The staff guides (forge-platform `apps/staff-docs`, one site per server) are already served behind the
   panel's Discord sign-in. First step: a Docs section that links to the guide of each of the person's servers. Later,
   if wanted, the pages themselves inside Forge.
2. **Answering tickets from Forge.** Reply, internal note, claim, close. The panel already lets staff do
   `tickets.manage` and `reports.manage` from Discord without a step-up (`DISCORD_ACTIONS`), so Forge HUB can follow
   the same rule: a write route per action on `/api/hub/`, with the reason the panel asks for, audited as Forge HUB.
   Files and appeals stay on the panel.
3. **New-ticket notices.** A message in a Forge HUB staff channel when a ticket arrives or is answered, from the
   panel's bot event stream, as the Discord bot gets them.
4. **Server actions.** Start, stop and restart need a step-up on live servers. They wait until Forge HUB can pass a
   fresh second factor to the panel, which needs a design of its own.
5. **Desktop app.** Forge HUB's own name, icons and update channel for the desktop build.

## Set up by hand

- Board notices: a webhook in a staff channel, as `FORGE_BOARD_WEBHOOK_URL` in `bridge.env`.
- Discord `/cartao`: the application id, public key and server id in `bridge.env`, the Interactions Endpoint URL in
  Discord's portal, then `discord-register` with the bot token.
- An MCP key for Claude or Codex: from the board's "Connect Claude or Codex" dialog.
