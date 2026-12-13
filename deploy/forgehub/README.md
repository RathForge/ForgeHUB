# Forge HUB on sage-vps

Forge HUB runs on sage-vps next to the panel, at `https://forgehub.rathforge.com`:

- `forgehub`: Fluxer with Forge HUB's changes (`ghcr.io/rathforge/forgehub`), in proxy mode. It serves plain HTTP on `127.0.0.1:27140` for the host's Caddy. Voice uses TCP 7881 and UDP 7882 directly.
- `forge-bridge` (`ghcr.io/rathforge/forge-bridge`) answers the Forge page's API calls. Fluxer's NATS listens only on the container's loopback, so the bridge shares the `forgehub` container's network. Both read one NATS token from `secrets/nats-token`.
- The panel: the bridge asks it what each staff member may do (`GET /api/hub/me`, with the panel's `hub` service token). The panel answers service callers only on the host's loopback, at `127.0.0.1:27100`, and its firewall lets only named users open that port. So the host runs `systemd/forgehub-panel-proxy.socket`:
  - It is a Unix socket mounted into the bridge's container alone, and only user 65532 can connect to it.
  - It forwards to the panel as the `forgehub` user, which forge-platform's `forge-panel-firewall.nft` allows.
- `forgehub.caddy`: the site for the host's Caddy. The Caddyfile from forge-platform already imports `/etc/caddy/sites/*.caddy`.

The panel side is in forge-platform: the `hub` service, the route, the firewall user and the Caddy rule are on the branch `feat/forgehub-service`. It needs a panel release before steps 5 and 6.

| File | On sage-vps |
| --- | --- |
| `compose.yaml`, `extensions.json` | `/opt/forgehub/`, as they are |
| `.env.example` | `/opt/forgehub/.env`, with the image version |
| `forgehub.env.example` | `/opt/forgehub/forgehub.env` |
| `forgehub.caddy` | `/etc/caddy/sites/forgehub.caddy` |
| `systemd/forgehub-panel-proxy.{socket,service}` | `/etc/systemd/system/` |
| none | `/opt/forgehub/secrets/nats-token` and `panel-token`, made in steps 4 and 6 |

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
   systemctl daemon-reload
   systemctl enable --now forgehub-panel-proxy.socket
   ```

   Then install the panel release that has `feat/forgehub-service`, which is migration 1015, and reload the panel's firewall with forge-platform's `install-linux.sh --step units --apply`. That step refuses to run until the `forgehub` user exists, which is why the user comes first.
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
   systemctl restart caddy
   ```

   Caddy then gets the certificate from Let's Encrypt within a minute.
9. **Setup.** Run `docker compose exec forgehub fluxerd setup-token`, open `https://forgehub.rathforge.com` and paste the token. In the wizard:
   - pick usernames for sign-in, because there is no email server, and this can't change later;
   - leave "Who can create an account?" on "Only people you invite": staff join by invite link.
10. **Discord link.** The Forge page finds each person in the panel through their linked Discord account.
    - In the Discord developer portal, make an application (or use the panel's), and add the redirect `https://forgehub.rathforge.com/api/connections/oauth/discord/callback`.
    - In Forge HUB's admin panel, add a connection provider with the id `discord` and the settings in [forge_bridge/README.md](../../forge_bridge/README.md).
    - Then link Discord yourself under User Settings, then Privacy and safety, then Connections. The Forge tab then shows "Forge is ready", with your panel name.

## Upgrade

Run "forgehub images" again, set `FORGEHUB_VERSION` in `.env` to the new version, then run `docker compose pull && docker compose up -d`. When `extensions.json` changes, copy it over too. Fluxer reads it only when it starts, so `up -d` restarts it.

## Notes

- Fluxer backs up daily at 04:00 into the `forgehub-data` volume, under `/var/lib/fluxer/backups`, and keeps 7. Those go if the volume goes, so copy them off the host along with the panel's.
- `FLUXER_EDGE_TRUSTED_PROXIES=private_ranges` trusts `X-Forwarded-For` from Docker's bridge, the only route to port 27140, which is published on loopback only.
- The bridge has no ports of its own. Anything that reaches it comes through Fluxer's API, after Fluxer has checked the session.
- The bridge only reads from the panel, with no step-up. Before any write goes through Forge HUB, it gets its own second-factor check.
- To cut Forge HUB off from the panel, run `forge-panel-cli service-token revoke --service hub`, or `systemctl stop forgehub-panel-proxy.socket`.
