# Privacy policy

As of 6 December 2026

*This is a translation for convenience. The [German version](datenschutz.md) is the binding one.*

This policy describes which personal data Cantional processes, what for and for how long. In short: Cantional
stores only what is needed for your account, your songs and keeping devices and teams in step. There are no
ads, no analysis of your behaviour, no analytics tools and no cookies except the one that keeps you signed
in.

## 1. Controller

Jannis Zahn\
Talstraße 84\
35625 Hüttenberg\
Germany\
E-mail: [contact@devemperor.net](mailto:contact@devemperor.net)

No data protection officer has been appointed, as none is required. For any question about your data, write
to the e-mail address above.

## 2. Running on Cloudflare

Cantional runs on Cloudflare, Inc., 101 Townsend St., San Francisco, CA 94107, USA. Cloudflare delivers the
app, runs the server functions, the database and the sending of e-mails, and processes the data on my behalf
(processing under Art. 28 GDPR, based on Cloudflare's data processing addendum).

- **Where data is stored:** accounts and teams (database) and all libraries with songs, sets and notes are
  stored in Cloudflare data centres in the European Union.
- **Delivery:** every request to cantional.app goes through the nearest Cloudflare data centre. When you are
  outside the EU, that can be a data centre outside the EU.
- **Transfers to the USA:** Cloudflare is a US company. Where data reaches the USA, Cloudflare is certified
  under the EU-U.S. Data Privacy Framework (adequacy decision of the European Commission); the European
  Commission's standard contractual clauses apply as well.

## 3. When you open Cantional

With every request, Cloudflare processes technically necessary data: your IP address, date and time, the
address requested, the server's answer, your browser's identifier and the approximate country. This is needed
to deliver the app, find faults and fend off attacks.

- **Logs:** Cloudflare keeps logs of the server functions for at most 7 days, then they are deleted.
- **Protection against abuse:** for sign-in, registration and password resets Cantional counts the attempts
  per IP address or e-mail address for one minute, to slow down password guessing. These counters are not
  stored permanently.
- **New versions:** so that you can be told about a new version of Cantional, the app asks for the current
  version number when it is opened and now and then. Apart from the technical data above, nothing is sent.

The legal basis is my legitimate interest in a secure, working service (Art. 6 (1) (f) GDPR).

## 4. Without an account

You can use Cantional without an account. Your songs, sets and settings then stay on your device only (see
section 8) and are not sent to Cantional.

## 5. Your account

For an account, Cantional stores:

- your **e-mail address** and your **name** as you enter it,
- your **password** only as an irreversible hash (PBKDF2), never in plain text,
- the **language** of the interface, when you registered and whether your e-mail address is confirmed,
- when you change your e-mail address, the new address until you have confirmed it,
- your **sign-ins**: per device a key (only as a hash), start and expiry, and the browser's identifier (up
  to 200 characters), so sign-ins can be told apart in case of problems or abuse. A sign-in lasts 90 days and
  is extended while you use Cantional. Signing out deletes it; changing or resetting your password deletes
  the sign-ins on your other devices; deleting the account deletes all of them.
- links for confirming your e-mail address and resetting your password (only as a hash). They are valid for
  48 hours and one hour respectively and stop working once used.

The legal basis is the performance of the contract of use (Art. 6 (1) (b) GDPR). Without an e-mail address
and password no account can be created; without an account, Cantional keeps working on your device.

## 6. Your content and teams

With an account, Cantional stores your content so that it is the same on all your devices and in your teams:

- **Personal library:** your songs, sets, notes and drawings, your own styles and your settings per song (such
  as key, capo, text size). Only you see them.
- **Team libraries:** all members of a team see its songs, sets and team notes. Every change is stored with
  who made it and when; members see this as a notice ("Anna changed …") and in the version history.
- **Versions:** of every song and set Cantional keeps up to 50 earlier versions with name and time, so changes
  can be followed and undone.
- **Trash:** deleted songs and sets stay in the trash for 30 days and are then deleted for good, together with
  their earlier versions.
- **Teams:** the team's name, members with role and date of joining, invitation links (validity, number of
  uses; the link itself only as a hash) and, if entered, the team's CCLI licence number. Members of a team see
  the other members' names, e-mail addresses and roles, so they know who belongs to the team and how to reach
  each other.

The legal basis is the performance of the contract of use (Art. 6 (1) (b) GDPR).

## 7. E-mails

Cantional only writes to you when needed: to confirm your e-mail address, to reset your password or to confirm
a new e-mail address. There is no newsletter and no advertising. The e-mails are sent through Cloudflare's
e-mail service (see section 2).

## 8. On your device

So that Cantional works without internet, the app stores data in your browser:

- your songs, sets and notes (IndexedDB),
- your device settings, such as display, print options and your team's CCLI licence number for printing
  (local storage),
- the files of the app itself (service worker), so it starts offline.

There is one **cookie**: `cantional_session` keeps you signed in. It is technically necessary and used for
nothing else (§ 25 (2) no. 2 of the German TDDDG); without an account it is not set. Cantional also asks the
browser not to delete the stored songs when space runs low; whether it agrees is up to your browser.

This data stays on your device until you sign out, delete it in Cantional or clear the site data in your
browser.

## 9. Administration

To run the service, help with problems and stop abuse, I as the operator can see and change accounts, teams
and content, for example delete an account or restore a deleted song. I only do so for these reasons. The
legal basis is my legitimate interest in a working and lawful service (Art. 6 (1) (f) GDPR) or your request.

## 10. What there is not

No ads, no analytics or statistics tools, no tracking, no passing on or selling of data, no AI services, no
uploading of audio, PDFs or images. The fonts are served from the app's own server; no fonts are loaded from
Google or others. There are no automated decisions and no profiling.

## 11. Links to other services

Cantional links to other services: the guide and the source code on GitHub (GitHub, Inc., USA) and the song
search at CCLI SongSelect (Christian Copyright Licensing International). Only when you open such a link does
your browser contact the other service; the SongSelect search passes on your search term. Their own privacy
policies apply.

## 12. How long data is kept

- **Account:** until you delete it. Under **Settings**, **Account**, **Delete account** you can delete your
  account yourself at any time. This deletes at once: your account, your sign-ins, your personal library and
  teams of which you are the only member. Teams with other members must first be handed over to someone else.
- **Contributions to teams:** songs, sets and team notes you created or changed in a team belong to the team's
  library and stay there when you leave the team or delete your account, and so does your name in their
  version history.
- **Deleted content:** 30 days in the trash, earlier versions up to 50 per song or set (section 6).
- **Logs:** at most 7 days (section 3).
- **Backups:** Cloudflare keeps technical restore points of the databases for up to 30 days. Deleted data is
  gone from them by then at the latest.

## 13. Your rights

You have the right of access to your data (Art. 15 GDPR), to rectification (Art. 16), to erasure (Art. 17), to
restriction of processing (Art. 18) and to data portability (Art. 20). You can do much of this yourself: you
change your name and e-mail address in **Settings**, download a complete copy of every library there under
**Data**, **Backup copy**, and delete your account under **Account**.

Where processing is based on my legitimate interest, you can object to it on grounds relating to your
particular situation (Art. 21 GDPR).

For anything else, write to [contact@devemperor.net](mailto:contact@devemperor.net).

You can also lodge a complaint with a data protection supervisory authority (Art. 77 GDPR). The authority
responsible for me is:

Der Hessische Beauftragte für Datenschutz und Informationsfreiheit\
Gustav-Stresemann-Ring 1, 65189 Wiesbaden, Germany\
Postfach 31 63, 65021 Wiesbaden, Germany\
[datenschutz.hessen.de](https://datenschutz.hessen.de)

## 14. Changes

If the way Cantional processes data changes, I will update this policy. The current version is in the app and
in the [repository on GitHub](https://github.com/DevEmperor/Cantional/blob/main/legal/privacy.md), where every
earlier version can be read as well.

See also the [imprint](imprint.md) and the [terms of use](terms.md).
