# Forge HUB on sage-vps

Forge HUB runs on sage-vps next to the panel, at `https://forgehub.rathforge.com`:

- `forgehub`: Fluxer with Forge HUB's changes (`ghcr.io/rathforge/forgehub`), in proxy mode. It serves plain HTTP on `127.0.0.1:27130` for the host's Caddy. Voice uses TCP 7881 and UDP 7882 directly.
- `forge-bridge` (`ghcr.io/rathforge/forge-bridge`) answers the Forge page's API calls. Fluxer's NATS listens only on the container's loopback, so the bridge shares the `forgehub` container's network. Both read one NATS token from `secrets/nats-token`.
- `forgehub.caddy`: the site for the host's Caddy. The Caddyfile from forge-platform already imports `/etc/caddy/sites/*.caddy`, so forge-platform needs no change.

| File | On sage-vps |
| --- | --- |
| `compose.yaml`, `extensions.json` | `/opt/forgehub/`, as they are |
| `.env.example` | `/opt/forgehub/.env`, with the image version |
| `forgehub.env.example` | `/opt/forgehub/forgehub.env` |
| `forgehub.caddy` | `/etc/caddy/sites/forgehub.caddy` |
| none | `/opt/forgehub/secrets/nats-token`, made in step 4 |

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

   Set `FORGEHUB_VERSION` in `.env` to the version from step 3. Both containers run as user 65532, which is the only user that can read the token.
5. **Start.**

   ```sh
   docker compose up -d
   docker compose ps   # wait for forgehub to be healthy; forge-bridge starts after it
   docker compose logs forge-bridge   # "forge-bridge listening"
   ```

6. **Caddy.** This restarts Caddy, which drops the panel for about a second.

   ```sh
   install -m 0644 forgehub.caddy /etc/caddy/sites/forgehub.caddy
   FORGE_AGENT_SOURCES=45.141.57.212/32 caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
   systemctl restart caddy
   ```

   Caddy then gets the certificate from Let's Encrypt within a minute.
7. **Setup.** Run `docker compose exec forgehub fluxerd setup-token`, open `https://forgehub.rathforge.com` and paste the token. In the wizard:
   - pick usernames for sign-in, because there is no email server, and this can't change later;
   - leave "Who can create an account?" on "Only people you invite": staff join by invite link.
8. **Discord link.** The Forge page uses each person's linked Discord account.
   - In the Discord developer portal, make an application (or use the panel's), and add the redirect `https://forgehub.rathforge.com/api/connections/oauth/discord/callback`.
   - In Forge HUB's admin panel, add a connection provider with the id `discord` and the settings in [forge_bridge/README.md](../../forge_bridge/README.md).
   - Then link Discord yourself under User Settings, then Privacy and safety, then Connections. The Forge tab should then show "Forge isn’t connected to the staff panel yet" until the bridge's panel client is done.

## Upgrade

Run "forgehub images" again, set `FORGEHUB_VERSION` in `.env` to the new version, then run `docker compose pull && docker compose up -d`. When `extensions.json` changes, copy it over too. Fluxer reads it only when it starts, so `up -d` restarts it.

## Notes

- Fluxer backs up daily at 04:00 into the `forgehub-data` volume, under `/var/lib/fluxer/backups`, and keeps 7. Those go if the volume goes, so copy them off the host along with the panel's.
- `FLUXER_EDGE_TRUSTED_PROXIES=private_ranges` trusts `X-Forwarded-For` from Docker's bridge, the only route to port 27130, which is published on loopback only.
- The bridge has no ports of its own. Anything that reaches it comes through Fluxer's API, after Fluxer has checked the session.
