# Cantional

Songs, sets and charts for worship teams – free, open source, usable offline.

- Import ChordPro files (including the CCLI SongSelect export) and text with chords above the lyrics.
- Build sets for services and events; key and song order per set.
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
```

## Deploying to Cloudflare

Cantional uses Workers (static assets + API), Durable Objects with SQLite (one per library), D1 (accounts) and optionally Email Service. Everything except text uploads is free of user-generated cost: no files, no audio, no AI services.

1. Create the account database in the EU and put its id into `app/wrangler.jsonc`:
   ```bash
   npx wrangler d1 create cantional --jurisdiction=eu
   ```
2. Apply the schema:
   ```bash
   npm run db:migrate:remote -w app
   ```
3. Set the operator account(s) for the admin area:
   ```bash
   npx wrangler secret put ADMIN_EMAILS
   ```
4. Optional – account e-mails: onboard a sending domain in Email Service, add a `send_email` binding named `EMAIL` and set `EMAIL_FROM` in `wrangler.jsonc`. Without it, links are only logged.
5. Deploy:
   ```bash
   npm run deploy
   ```

Durable Objects are created in the EU (`DO_JURISDICTION=eu`). Set a spending limit in the Cloudflare dashboard as an extra safety net.

## Admin area

Accounts listed in `ADMIN_EMAILS` (with a confirmed address) see **Admin** in the navigation: statistics, users (edit, sign out everywhere, set-password link, delete), teams (members, roles, delete), the contents of every library (view, edit, delete, restore) and read-only SQL on the account database. Password and token hashes are never shown.

## Limits

Hard limits keep the service free: 5,000 songs and 2,000 sets per library, 64 kB per song, 100 members per team, 50 history entries per song, at most 2,500 e-mails per month. See `packages/sync/src/protocol.ts`.

## Licences

- App (`app/`): GNU AGPL 3.0 – see [LICENSE](LICENSE).
- Libraries (`packages/*`): MIT.
- Format description (`spec/`): CC BY 4.0.
- Icons: [Lucide](https://lucide.dev) (ISC).

Song lyrics are protected by copyright. Cantional keeps imported songs private to the team that imported them; churches need their own licence (for example a CCLI Church Copyright Licence).

Contact: contact@devemperor.net
