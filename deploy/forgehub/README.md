# Forge HUB on sage-vps

Forge HUB runs on sage-vps next to the panel, at `https://forgehub.rathforge.com`:

- `forgehub`: Fluxer with Forge HUB's changes (`ghcr.io/rathforge/forgehub`), in proxy mode. It serves plain HTTP on `127.0.0.1:27140` for the host's Caddy. Voice uses TCP 7881 and UDP 7882 directly.
- `forge-bridge` (`ghcr.io/rathforge/forge-bridge`) answers the Forge page's API calls. Fluxer's NATS listens only on the container's loopback, so the bridge shares the `forgehub` container's network. Both read one NATS token from `secrets/nats-token`.
- The panel: the bridge asks it what each staff member may do (`GET /api/hub/me`, with the panel's `hub` service token). The panel answers service callers only on the host's loopback, at `127.0.0.1:27100`, and its firewall lets only named users open that port. So the host runs `systemd/forgehub-panel-proxy.socket`:
  - It is a Unix socket mounted into the bridge's container alone, and only user 65532 can connect to it.
  - It forwards to the panel as the `forgehub` user, which forge-platform's `forge-panel-firewall.nft` allows.
- `forgehub.caddy`: the site for the host's Caddy. The Caddyfile from forge-platform already imports `/etc/caddy/sites/*.caddy`.

The panel side is in forge-platform `main` (PR #46): the `hub` service (migration 1015), the route, the firewall user and the Caddy rule. sage-vps needs a panel release built from it before steps 5 and 6.

| File | On sage-vps |
| --- | --- |
| `compose.yaml`, `extensions.json` | `/opt/forgehub/`, as they are |
| `.env.example` | `/opt/forgehub/.env`, with the image version |
| `forgehub.env.example` | `/opt/forgehub/forgehub.env` |
| `forgehub.caddy` | `/etc/caddy/sites/forgehub.caddy` |
| `systemd/forgehub-panel-proxy.{socket,service}` | `/etc/systemd/system/` |
| none | `/opt/forgehub/secrets/nats-token` and `panel-token`, made in steps 4 and 6 |
| none | the system users `forgehub` (the panel proxy) and `forgehub-app` (uid 65532, the containers' user), made in step 5 |

## First install

1. **DNS.** Add an `A` record for `forgehub.rathforge.com` that points at sage-vps, then wait until `dig +short forgehub.rathforge.com` returns its address.
2. **Firewall.** Open TCP 7881 and UDP 7882 to the internet on sage-vps: in the provider's firewall and in the host's own firewall, if it has one. Ports 80 and 443 are already open for Caddy.
3. **Images.** In ForgeHUB on GitHub, go to Actions, open "forgehub images" and run it on `main` or a `forge/*` branch. The forgehub image takes about an hour on its first build, and less once the cache is warm. The "pick the version" job prints the version both images got, such as `2026.1213.43712`. On the first run, GitHub makes both packages private. Make them public under the org's Packages, because the code is open source anyway, or run `docker login ghcr.io` on sage-vps with a read-only token.
4. **Files.** As root on sage-vps:

   ```sh
   install -d -m 0755 /opt/forgehub
   cd /opt/forgehub
   # copy compose.yaml and extensions.json here, plus .env.example as .env and forgehub.env.example as forgehub.env
   install -d -m 0700 -o 65532 -g 65532 secrets
   (umask 077; openssl rand -hex 32 > secrets/nats-token)
   chown 65532:65532 secrets/nats-token && chmod 0400 secrets/nats-token
   ```

   Set `FORGEHUB_VERSION` in `.env` to the version from step 3. Both containers run as user 65532, which is the only user that can read the tokens.
5. **The way to the panel.** As root, with the systemd units copied to `/etc/systemd/system/`:

   ```sh
   useradd --system --no-create-home --shell /usr/sbin/nologin forgehub
   # systemd resolves SocketUser= through the host's users: without a user 65532 the socket fails with
   # "Failed to resolve user 65532". It owns the socket and the secrets; it has no shell and no home.
   groupadd --system --gid 65532 forgehub-app
   useradd --system --uid 65532 --gid 65532 --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin forgehub-app
   systemctl daemon-reload
   systemctl enable --now forgehub-panel-proxy.socket
   ```

   Then install a panel release from forge-platform `main` (it has migration 1015), and reload the panel's firewall. That last step refuses to run until the `forgehub` user exists, which is why the user comes first. With the release folder copied to the host, and the SHA-256 of its `SHA256SUMS` that `npm run release` printed:

   ```sh
   systemctl start forge-panel-backup.service   # a dump from before the migration, the way back
   bash <release>/install/panel/linux/install-linux.sh --release <release> --expected-sums-sha256 <hex> --step release --apply
   forge-panel-ctl use <release id>             # migrates to 1015 and restarts the panel
   bash /opt/forge-panel/current/install/panel/linux/install-linux.sh --step units --apply
   ```
6. **The panel token.**

   ```sh
   forge-panel-cli service-token issue --service hub   # prints the token once
   (umask 077; printf '%s\n' 'fsv_…' > /opt/forgehub/secrets/panel-token)
   chown 65532:65532 /opt/forgehub/secrets/panel-token && chmod 0400 /opt/forgehub/secrets/panel-token
   ```

7. **Start.** Check first that nothing listens on port 27140 (`ss -ltnp | grep 27140` prints nothing). If something does, pick another free port in `compose.yaml` and `forgehub.caddy`.

   ```sh
   docker compose up -d
   docker compose ps   # wait for forgehub to be healthy; forge-bridge starts after it
   docker compose logs forge-bridge   # "forge-bridge listening", with the panel socket
   ```

8. **Caddy.** This restarts Caddy, which drops the panel for about a second.

   ```sh
   install -m 0644 forgehub.caddy /etc/caddy/sites/forgehub.caddy
   FORGE_AGENT_SOURCES=45.141.57.212/32 caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
   # caddy validate runs as root and creates the site's access log owned by root; Caddy runs as caddy and then can't start.
   chown caddy:caddy /var/log/caddy/access-forgehub.log
   systemctl restart caddy
   ```

   The panel's Caddyfile should also 404 `/api/hub` like `/api/bot` and `/api/portal` (the `@service` rule). The panel already refuses remote callers on its own, so this is the second wall. If the live `/etc/caddy/Caddyfile` doesn't have it yet, add it in the same restart, before `caddy validate`. Run `bash /opt/forge-panel/current/install/panel/linux/install-linux.sh --step caddyfile` (no `--apply`) to see how the live file differs from the release's. If the only difference is the Forge HUB rule and other release changes, run it again with `--apply` instead of `systemctl restart caddy`: it backs up the old Caddyfile, restarts Caddy and puts the old file back if Caddy doesn't stay up. If the live file has hand edits the release doesn't have, `--apply` would remove them. In that case, back up the file and add `/api/hub /api/hub/*` to the end of the `@service path` line by hand.

   Caddy then gets the certificate from Let's Encrypt within a minute.
9. **Setup.** Run `docker compose exec forgehub fluxerd setup-token`, open `https://forgehub.rathforge.com` and paste the token. In the wizard:
   - pick usernames for sign-in, because there is no email server, and this can't change later;
   - leave "Who can create an account?" on "Only people you invite": staff join by invite link.
10. **Discord link.** The Forge page finds each person in the panel through their linked Discord account.
    - In the Discord developer portal, make an application (or use the panel's), and add the redirect `https://forgehub.rathforge.com/api/connections/oauth/discord/callback`.
    - In Forge HUB's admin panel, add a connection provider with the id `discord` and the settings in [forge_bridge/README.md](../../forge_bridge/README.md).
    - Then link Discord yourself under User Settings, then Privacy and safety, then Connections. The Forge tab then shows "Forge is ready", with your panel name.

## Projects

The Forge page has projects (`/channels/@forge/p/<project>`): each with its own board, members and roles, as [docs/forge/PROJECTS_DESIGN.md](../../docs/forge/PROJECTS_DESIGN.md) describes. Nobody needs Discord or a panel role for them: people join a project through an invite link a member makes, with the roles it gives. forge-bridge keeps them in `board.sqlite` in the `forge-bridge-data` volume (`FORGE_BOARD_DB` and `FORGE_PUBLIC_ORIGIN` in `compose.yaml`).

- **Forge admins.** Put your Forge HUB user id (User Settings, Advanced, Developer Mode, then right-click yourself, Copy User ID) in `bridge.env` as `FORGE_ADMIN_USERS` (copy `bridge.env.example`, root, mode 0600; several ids are separated by commas), and run `docker compose up -d`. Forge admins create projects, become their first Lead, and can open and repair every project.
- **The first board.** On the first start of this version, the old staff board's cards become the project Chronix (`chronix`), with no members: a Forge admin opens it and invites people.
- **Backups.** Projects aren't in the panel's backups. Copy the file while the bridge runs with `docker compose exec forge-bridge node -e "new (require('node:sqlite').DatabaseSync)('/var/lib/forge-bridge/board.sqlite').exec(\"VACUUM INTO '/var/lib/forge-bridge/board-backup.sqlite'\")"`, then copy `board-backup.sqlite` out of the volume (`docker compose cp forge-bridge:/var/lib/forge-bridge/board-backup.sqlite .`) and off the host.
- **Notices in a channel.** In Forge HUB, make a webhook in a staff channel (the channel's settings, Integrations, Webhooks), put its address in `bridge.env` as `FORGE_BOARD_WEBHOOK_URL`, and run `docker compose up -d`. Every new or moved card, in every project, is then posted there, in Portuguese.
- **Claude or Codex.** Each person makes their own key ("Connect Claude or Codex"), after confirming their password or second factor. The MCP address is `https://forgehub.rathforge.com/api/v1/forge/mcp`, and the key goes in the `X-Forge-Key` header. It works in the projects where the person's roles hold `mcp.use`.
- **Discord /cartao.** In the Discord developer portal, in the panel's or the team's application: put the application id, its public key and the team server's id in `bridge.env` (`FORGE_DISCORD_*`), and run `docker compose up -d`. Then set General Information, Interactions Endpoint URL to `https://forgehub.rathforge.com/api/v1/forge/discord/interactions` (Discord checks it when you save), and register the command with the bot token, which isn't kept: `docker compose exec -e FORGE_DISCORD_BOT_TOKEN forge-bridge node main.mjs discord-register` with the token set in your shell only for that command. The application must be installed on the server with the `applications.commands` scope. People add cards as the Forge HUB user who linked that Discord account, in projects where they hold `cards.create`.

## Upgrade

Run "forgehub images" again, set `FORGEHUB_VERSION` in `.env` to the new version, then run `docker compose pull && docker compose up -d`. When `extensions.json` changes, copy it over too. Fluxer reads it only when it starts, so `up -d` restarts it.

## Notes

- Fluxer backs up daily at 04:00 into the `forgehub-data` volume, under `/var/lib/fluxer/backups`, and keeps 7. Those go if the volume goes, so copy them off the host along with the panel's.
- `FLUXER_EDGE_TRUSTED_PROXIES=private_ranges` trusts `X-Forwarded-For` from Docker's bridge, the only route to port 27140, which is published on loopback only.
- The bridge has no ports of its own. Anything that reaches it comes through Fluxer's API, after Fluxer has checked the session.
- The bridge only reads from the panel, with no step-up. Before any write goes through Forge HUB, it gets its own second-factor check.
- To cut Forge HUB off from the panel, run `forge-panel-cli service-token revoke --service hub`, or `systemctl stop forgehub-panel-proxy.socket`.
