# Cantional

Songs, sets and charts for worship teams – free, open source, usable offline.

Live at **[cantional.app](https://cantional.app)**.

- Import ChordPro files (including the CCLI SongSelect export) and text with chords above the lyrics.
- Build sets for services and events; key and song order per set. Move a set to another team at any time.
- Swipe through a set like a stack of cards: pages and songs slide in from the side.
- Duplicate a song to keep your own version for another occasion.
- Every musician reads on their own device: own transposition, capo, notation (letters, German H/B, Nashville, Roman, solfège) and their own look for every element of the chart.
- Changes reach everyone immediately – no "accept or reject".
- Works without a network; changes are sent when the connection is back.
- Runs well on old iPads (iPadOS 15).
- Format: **Cantio**, an open superset of ChordPro. See [spec/cantio.md](spec/cantio.md).

## Repository

```
spec/              Cantio format description and example songs (CC BY 4.0)
packages/
  cantio/          parser, serializer, transposer, importers (MIT)
  render/          HTML rendering and style profiles (MIT)
  sync/            sync protocol, three-way merge, change summaries (MIT)
app/               web app and Cloudflare Worker (AGPL-3.0)
  src/client/      Svelte 5 interface
  src/worker/      API, sign-in, teams, admin area, Durable Object per library
  migrations/      D1 schema
```

## Development

Requirements: Node.js 22 or newer.

```bash
npm install
cp app/.dev.vars.example app/.dev.vars
npm run db:migrate:local -w app
npm run dev
```

The app runs at http://localhost:5180 with the Worker, Durable Objects and D1 simulated locally. Account e-mails (address confirmation, password reset) are printed to the terminal instead of being sent.

```bash
npm test               # format, rendering and merge tests
npm run check          # type checks (app and worker)
npm run build          # production build incl. size budget for old iPads
node app/scripts/screenshots.mjs out / /library /settings   # screenshots at five device sizes
```

Accounts must confirm their e-mail address before their libraries sync; locally the confirmation link is printed to the terminal.

## Deploying to Cloudflare

Cantional uses Workers (static assets + API), Durable Objects with SQLite (one per library), D1 (accounts) and optionally Email Service. Everything except text uploads is free of user-generated cost: no files, no audio, no AI services.

0. **Account:** put your Cloudflare account id into `account_id` in `app/wrangler.jsonc`. With a fixed id Wrangler refuses to work in any other account, even if you are signed in to one. If you use Wrangler for several accounts, give this directory its own sign-in, so that a login for another project never changes it:
   ```bash
   npx wrangler auth create <profile>       # sign in to the account for Cantional
   npx wrangler auth activate <profile> .   # bind it to this directory
   ```
1. **Domain:** register `cantional.app` (Cloudflare Registrar sells `.app`) or add the zone to the account. `.app` requires HTTPS, which Cloudflare provides.
2. **E-mail:** in the dashboard open Email Service → Sending and onboard `cantional.app` as sending domain. Cloudflare adds the SPF/DKIM records itself when the zone is on Cloudflare. The Worker sends from `EMAIL_FROM` (`noreply@cantional.app`) through the `send_email` binding `EMAIL`; nothing is received.
3. **Database** in the EU; put the printed id into `app/wrangler.jsonc` (`database_id`):
   ```bash
   npx wrangler d1 create cantional --jurisdiction=eu
   ```
4. **Schema:**
   ```bash
   npm run db:migrate:remote -w app
   ```
5. **Operator account(s)** for the admin area (comma-separated e-mail addresses):
   ```bash
   npx wrangler secret put ADMIN_EMAILS
   ```
6. **Deploy** (creates the Worker, the Durable Object class and the custom domain route):
   ```bash
   npm run deploy
   ```
7. **Safety net:** set a spending limit for Workers and Durable Objects in the dashboard.

Durable Objects are created in the EU (`DO_JURISDICTION=eu`). Account e-mails are capped at 2,500 per month in code.

## Admin area

Accounts listed in `ADMIN_EMAILS` (with a confirmed address) see **Admin** in the navigation: statistics, users (edit, sign out everywhere, set-password link, delete), teams (members, roles, delete), the contents of every library (view, edit, delete, restore) and read-only SQL on the account database. Password and token hashes are never shown.

## Limits

Hard limits keep the service free: 5,000 songs and 2,000 sets per library, 64 kB per song, 100 members per team, 50 history entries per song, at most 2,500 e-mails per month. See `packages/sync/src/protocol.ts`.

## Versions

Versions follow [semantic versioning](https://semver.org); all packages share one version number. Every change that goes live raises it (patch for fixes, minor for new features) and gets a tag `vX.Y.Z`; see [CHANGELOG.md](CHANGELOG.md). The running version is shown under Settings → About Cantional and returned by `/api/health`.

## Licences

- App (`app/`): GNU AGPL 3.0 – see [LICENSE](LICENSE).
- Libraries (`packages/*`): MIT.
- Format description (`spec/`): CC BY 4.0.
- Icons: [Lucide](https://lucide.dev) (ISC).
- Fonts: Atkinson Hyperlegible Next and Literata (SIL Open Font License), self-hosted.

Song lyrics are protected by copyright. Cantional keeps imported songs private to the team that imported them; churches need their own licence (for example a CCLI Church Copyright Licence).

Contact: contact@devemperor.net
