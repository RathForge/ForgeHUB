# Forge HUB

Forge HUB is Rath Forge's chat app for its community and staff. It is a fork of [Fluxer](https://github.com/fluxerapp/fluxer), a free and open source chat and VoIP platform. Forge HUB adds a **Forge** area to the server list, where Rath Forge's staff tools (the staff panel and the Rathforge Hub) will live as native tabs.

## Status

Live at https://forgehub.rathforge.com (runbook: [deploy/forgehub](./deploy/forgehub/README.md)). What the Forge area has and what comes next: [FORGE_ROADMAP.md](./FORGE_ROADMAP.md).

- Renamed from Fluxer to Forge HUB in the web app, API defaults and admin panel; its logo, colours and images are set in the admin panel.
- A Forge tab under Explore in the server list (`/channels/@forge`). It asks forge-bridge who the user is and shows the matching screen: link Discord, no staff role, panel not connected, or ready, then the staff tools.
- [forge-bridge](./forge_bridge/README.md), the service behind the Forge tabs: the staff panel's views (inbox, servers, players) as the person's own panel role, and projects with their roles, members and boards.
- Prompts for Fluxer's phone and desktop apps are hidden: Forge HUB is desktop and browser only.
- Not yet: the desktop app's name, icons and update channel.

## How it differs from Fluxer

| Area | Where |
| --- | --- |
| Forge tab | `fluxer_app/src/features/forge/`, wired in `fluxer_app/src/app/Routes.ts`, `fluxer_app/src/app/router/routes/AppRoutes.tsx` and `fluxer_app/src/features/app/components/layout/GuildsLayout.tsx` |
| forge-bridge | `forge_bridge/`, plus `user_connections` for extensions in `fluxer_api/src/api/extension/` |
| Default product name | `fluxer_app/src/features/app/config/ProductConstants.ts`, `fluxer_api/src/api/instance/ProductName.ts`, `fluxer_admin/src/templates/layout.rs` and the few other defaults changed alongside them |

Internal names such as the `fluxer_*` folders, packages and environment variables are kept as they are, so updates from Fluxer can still be merged.

## Building and running

Building, running and self-hosting work as in Fluxer; see [UPSTREAM_README.md](./UPSTREAM_README.md) and Fluxer's docs in `fluxer_docs/`.

## License

Forge HUB is licensed under the GNU Affero General Public License v3.0, the same as Fluxer; see [LICENSE](./LICENSE). Copyright notices from the Fluxer project are kept. If you run a modified Forge HUB for other people, the AGPL requires you to offer them its source code.

Fluxer and the Fluxer logo belong to the Fluxer project. Forge HUB is not affiliated with or endorsed by it.
