# Running your own Cantional

Most teams simply use **[cantional.app](https://cantional.app)**. This page is for people who want to run their own copy, work on the code or administer an installation.

- [Development](#development)
- [Deploying to Cloudflare](#deploying-to-cloudflare)
- [Admin area](#admin-area)
- [Limits](#limits)
- [Versions and releases](#versions-and-releases)
- [Repository layout](#repository-layout)

## Development

Requirements: Node.js 22 or newer.

```bash
npm install
cp app/.dev.vars.example app/.dev.vars
npm run db:migrate:local -w app
npm run dev
```

The app runs at http://localhost:5180 with the Worker, Durable Objects and D1 simulated locally. Account e-mails (address confirmation, password reset) are printed to the terminal instead of being sent, including the confirmation link. Test accounts for the local server are listed in `app/scripts/dev-accounts.example.json`.

```bash
npm test               # format, rendering, merge and metronome tests
npm run check          # type checks (app and worker)
npm run build          # production build incl. checks for old iPads
node app/scripts/screenshots.mjs out / /library /settings   # screenshots at five device sizes
app/scripts/build-icons.sh                                   # PNG icons and favicon.ico from the SVG
node app/scripts/checks/legal.mjs                            # browser checks, see app/scripts/checks/README.md
```

## Deploying to Cloudflare

Cantional uses Workers (static assets + API), Durable Objects with SQLite (one per library), D1 (accounts) and Email Service. Nothing users do causes costs beyond text: no file uploads, no audio, no AI services.

0. **Account:** put your Cloudflare account id into `account_id` in `app/wrangler.jsonc`. With a fixed id Wrangler refuses to work in any other account, even if you are signed in to one. If you use Wrangler for several accounts, give this directory its own sign-in, so that a login for another project never changes it:
   ```bash
   npx wrangler auth create <profile>       # sign in to the account for Cantional
   npx wrangler auth activate <profile> .   # bind it to this directory
   ```
1. **Domain:** add your domain to the account (Cloudflare Registrar sells `.app`) and set it in `routes` and `APP_URL` in `app/wrangler.jsonc`.
2. **E-mail:** in the dashboard open Email Service → Sending and onboard the domain as sending domain. Cloudflare adds the SPF/DKIM records itself when the zone is on Cloudflare. The Worker sends from `EMAIL_FROM` through the `send_email` binding `EMAIL`; nothing is received. `SUPPORT_EMAIL` is mentioned in the mails as the address for questions.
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
6. **Legal texts:** `legal/` holds the imprint, privacy policy and terms of use of cantional.app, in German (binding) and English. They name its operator and describe its setup. Replace them with your own before others use your copy. The app shows them at `/impressum`, `/datenschutz`, `/nutzungsbedingungen` and `/imprint`, `/privacy`, `/terms`, and links them under Settings, About Cantional.
7. **Deploy** (creates the Worker, the Durable Object class and the custom domain route):
   ```bash
   npm run deploy
   ```
8. **Safety net:** set a spending limit for Workers and Durable Objects in the dashboard.

Durable Objects are created in the EU (`DO_JURISDICTION=eu`). Account e-mails are capped at 2,500 per month in code. `/api/health` returns the running version.

## Admin area

Accounts listed in `ADMIN_EMAILS` (with a confirmed address) see **Admin** in the navigation:

- **Overview:** users, confirmed addresses, teams, active sign-ins, e-mails this month.
- **Users:** edit name and address, confirm an address by hand, sign out everywhere, create a set-password link, delete an account.
- **Teams:** members and roles, licence number, delete a team.
- **Contents of every library:** songs, sets, notes, personal settings and style profiles – view, edit, delete and restore.
- **Database:** read-only SQL on the account database. Password and token hashes are never shown.

## Limits

Hard limits keep the service free: 5,000 songs, 2,000 sets and 20,000 annotation layers per library, 64 kB per song, 128 kB per set (text pages included), 128 kB and 3,000 marks per annotation layer, 100 members per team, 50 history entries per song, at most 2,500 e-mails per month. See `packages/sync/src/protocol.ts`.

## Versions and releases

Versions follow [semantic versioning](https://semver.org); all packages share one version number. Every change that goes live raises it (patch for fixes, minor for new features), gets an entry in [CHANGELOG.md](../CHANGELOG.md) and a tag `vX.Y.Z`.

## The user guide

The guide is the repository's [GitHub wiki](https://github.com/DevEmperor/Cantional/wiki), one page per topic in English and German. The app links to it (Settings → Help, the sidebar, the start page for new users, the editor's Cantio reference; page names in `app/src/client/lib/help.ts`).

- The pages are written in `docs/wiki/` (English: `Home.md`, `Songs.md` …; German: `Anleitung.md`, `Lieder.md` …; both in `_Sidebar.md`). Every change that users can see updates the matching pages in both languages in the same commit.
- The pictures in `docs/wiki/images/<locale>/` are taken by `node app/scripts/wiki-shots.mjs [name …]` against the local development server, signed in as the first test account. It adds the public-domain songs from `app/scripts/wiki-seed.json` to the test team first. Retake every picture a change shows up on, in both languages.
- `app/scripts/publish-wiki.sh` copies `docs/wiki/` into the wiki's own repository and pushes it. Never edit the wiki on GitHub directly.

## Repository layout

```
spec/              Cantio format description and example songs (CC BY 4.0)
packages/
  cantio/          parser, serializer, transposer, importers (MIT)
  render/          HTML rendering, notes and style profiles (MIT)
  sync/            sync protocol, three-way merge, change summaries (MIT)
app/               web app and Cloudflare Worker (AGPL-3.0)
  src/client/      Svelte 5 interface
  src/worker/      API, sign-in, teams, admin area, Durable Object per library
  migrations/      D1 schema
  test/            app tests
  scripts/         icons, screenshots, wiki pictures; checks/: browser checks
docs/              this page and the screenshots of the README
  wiki/            the user guide (published to the GitHub wiki)
legal/             imprint, privacy policy and terms of use of cantional.app (shown in the app)
```
