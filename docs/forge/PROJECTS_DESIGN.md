# Projects in Forge HUB: boards, docs, servers and permissions

Status: draft for review, 14 Dec 2026.

Forge HUB becomes the company's only hub. The Rath Forge Hub website (`rathforge.com/hub`) is retired once its data has
moved here. Everything the website does (projects, boards, nested docs, members, MCP) moves into Forge HUB, and Forge
HUB adds what the website never had: chat servers per project, and permissions set per role and per page.

Decisions taken (14 Dec 2026):

- **Data:** Forge HUB holds projects, cards and pages itself (forge-bridge). The website is copied over once, then
  retired.
- **Permissions:** every project has its own roles, defined by its leads, each a set of fine-grained permissions.
  Pages can be restricted further.
- **Servers:** one company-wide server for everyone, then one server per project or dev group. A project's server
  shows its Board and Docs next to its channels.
- **Cards:** the website's cards and the Forge board's cards are merged, so nothing either side uses is lost.

## Projects

A project is a game or a product: Chronix BR, Chronix ES, Chronix ITA, Chronix USA, Incantum (all Hogwarts Legacy),
Cyberpunk RP, KCD2 RP, and so on. Each has:

- a name, a slug (`chronix-br`) and a card key (`CRXBRA`, so cards read `CRXBRA-12`);
- its game servers (codes like `BR`), which cards can be tagged with;
- its members, each holding one or more of the project's roles;
- a board and a docs tree;
- optionally, a linked Forge HUB server.

**Who can create projects:** Forge admins, a company-level list kept by forge-bridge (seeded with the owner). Forge
admins also see and repair every project, and every change they make is logged like anyone else's.

## Permissions

Each project has roles. A role is a name, a colour and a set of permissions. New projects start with five roles,
which their leads can rename, change or delete:

| Role | Starts with |
| --- | --- |
| Lead | everything |
| Developer | read and edit docs and cards, move and archive cards |
| Designer | as Developer |
| QA | read docs, read cards, create cards and comment, move cards to and from Review |
| Viewer | read only |

The permissions:

| Area | Permission | Lets you |
| --- | --- | --- |
| Project | `project.view` | see the project at all |
| | `project.settings` | rename it, change its key, game servers and linked server |
| | `members.invite` | invite people with roles no higher than your own |
| | `members.manage` | change members' roles, remove members |
| | `roles.manage` | create, change and delete roles |
| Docs | `docs.read` | read pages |
| | `docs.create` | create pages |
| | `docs.edit` | edit any page |
| | `docs.archive` | archive and move pages |
| | `docs.restrict` | restrict a page to chosen roles or people |
| Board | `cards.read` | see the board and cards |
| | `cards.create` | create cards |
| | `cards.edit` | edit any card |
| | `cards.edit_own` | edit cards you created or are assigned |
| | `cards.move` | change a card's stage |
| | `cards.archive` | archive cards |
| | `cards.comment` | comment on cards |
| | `board.configure` | change areas and stages |
| Tools | `mcp.use` | connect Claude or Codex to this project (a key never does more than its owner) |

**Page access.** Like Notion's page sharing: a page can be restricted to some roles or people, for reading or for
editing, and the restriction covers its sub-pages. A restriction can only narrow what the role allows, never widen
it. Leads (`docs.restrict`) always see restricted pages, so nothing is ever lost.

**Checked by the bridge, on every request.** The app hides what you can't do, but the bridge decides. Every write is
logged with who and when, which also gives each page and card its history.

## Servers

- **The company server:** everyone at the company, for announcements, off-topic, cross-project questions.
- **Project and group servers:** one per project or dev group (Chronix BR, Incantum, Cyberpunk RP, KCD2 RP, the HL
  dev team...), with Forge HUB's own server roles and channel permissions for chat, as today.
- **Linking:** a project lead links the project to a server in project settings, as long as they can manage that
  server. The server's sidebar then shows **Board** and **Docs** above its channels, to members who hold
  `project.view`. A server can show more than one project; a project is linked to at most one server.
- **The Forge tab** stays as the place for staff tools (inbox, servers, players) and gains **All projects** and
  **My tasks** (cards assigned to you, across projects).

Chat permissions stay Forge HUB's (server roles and channel overrides). Project permissions are the project's. They are
separate on purpose: being in a server's chat doesn't give access to its docs.

## Cards (merged)

A card has:

- the website's fields: type (feature, task, bug), title, description, priority, assignee, game servers, parent card,
  blocked and why, links to pages, pull requests;
- the Forge board's fields: area, checklist, links, images, due date;
- comments.

**Stages:** a project's stages are its own (`board.configure`). New projects start with Backlog, To do, In progress,
Review, Done and Live.

The board view keeps what the team uses today: columns per stage, area chips, drag and drop, the card peek, and
filters by area, type, assignee and server.

## Docs

The website's docs move over as they are:

- **Structure:** nested pages, page links and backlinks, images, templates, search, and cards linked to pages.
- **Editor:** pages keep the same editor ([BlockNote](https://www.blocknotejs.org/) 0.57), so the website's pages move
  without conversion. Its allow-list check of a page's content (`lib/hub/blocks.ts`) moves into the bridge too.
- **Search:** SQLite full-text search, across the projects you can see.

## Where it runs

- **Bridge:** forge-bridge keeps its SQLite database, which gains projects, roles, members, pages and the merged cards.
  The current board becomes one project's board.
  - **Images:** page and card images go on the bridge's volume, served through the extension with the same
    permission check.
  - **Backups:** the volume is backed up nightly (as the panel's database is).
- **App:** in `fluxer_app/src/features/forge/`:
  - the project switcher and settings (members, roles, permissions);
  - the board and docs views, used both in the Forge tab and in a linked server's sidebar.
- **MCP:** the bridge's MCP server gains the website's tools under the same names (`projects_list`, `docs_*`,
  `cards_*`, `my_tasks`, `search`), so Claude and Codex setups only change their address and key.
- **People:** members are Forge HUB users. The website's members are matched by their Discord id. Anyone who
  hasn't joined Forge HUB yet keeps a pending invitation, claimed when they link that Discord account.

## Phases

1. **Projects and permissions.**
   - Projects, roles, members, invitations and Forge admins in the bridge.
   - The merged card model, and the board made per project.
   - The project switcher and project settings in the app.
   - Today's board becomes a project.
2. **Docs.** The pages tree, the editor, images, links, templates, search and page access.
3. **Servers.**
   - Create the company server and the project servers.
   - Link projects to servers.
   - Board and Docs in a server's sidebar.
4. **Moving off the website.**
   - MCP parity.
   - A dry-run import of the website's projects, pages, cards and members, checked page by page.
   - The real import, after which the website's hub is read only.
   - Once nobody needs it, the website's hub is retired.

Each phase is its own pull request and its own deploy. Nothing on the website changes until phase 4.

## Open questions

- Who are the first Forge admins besides the owner?
- Which dev groups get their own server besides one per project (for example a shared HL dev team server)?
- Do cards ever belong to more than one project (shared tech for all Chronix servers)? The plan assumes no: a shared
  "Chronix core" project holds those.
