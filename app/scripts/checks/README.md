# Browser checks

Scripts that drive a headless Chromium (one also a Firefox) through the app like a user and check what a unit test cannot:
layout on real screen sizes, real key presses, the service worker, the update notice. Each prints one line
per check (`OK` or `FAIL`) or a table, and exits with 1 when something failed. They are development tools;
nothing here runs in the app.

Most need the local development server (`npm run dev`, http://localhost:5180) with the test accounts from
`../dev-accounts.example.json` and the demo team (the wiki pictures use the same data, see
`../wiki-shots.mjs`).

| Script | Checks | Against |
| --- | --- | --- |
| `legal.mjs` | Imprint, privacy policy and terms of use in both languages at 320, 390 and 1280 px; the links to them, only under Settings, About Cantional (also without an account) and nowhere else; open to accounts that have not confirmed their address; offline with a production build | development server, a production build (`BASE=http://localhost:5181`) or the live app |
| `pages.mjs` | "Pages" mode: every line of every song visible on some page, no empty last page, the source line never alone, the browser sets as many columns as the app counts with, at 9 screen sizes and 5 text sizes (about half an hour); `MODE=lyrics` for "lyrics only", `KEEP=1` with "keep the last column when turning" (then also: the line read last before a turn is still on screen after it), `BROWSER=firefox` in Firefox on a screen scaled to 125 %, `DEBUG=…` for one case with a picture | development server |
| `bar.mjs` | The song bar: title cut or not, tools with names or as icons, at 8 widths in German and English, with and without the set list | development server |
| `keys.mjs` | Every keyboard shortcut, pressed as a real key, with what it should have done | development server |
| `editor.mjs` | The song editor's typing helps: brackets that close themselves, stepping over, Backspace on an empty pair, brackets around a selection, the section end added below; Enter at the end of a section start adds its end (not when it is closed already); a comment typed over two lines is one comment with its line break in the chart, its second line is not coloured as a chord line and transposing leaves it alone, one without its `}` gets a hint; an old song's `{cantio: 1}` renamed to `{canti: 1}` when the song or the editor is opened; "New song" gives the explained example song without hints, its remarks never in the chart (in temporary songs, deleted again) | development server |
| `cues.mjs` | Beat dots measured in the chart: as far apart over a word as in a chord line, a beat's room before the next chord, grouped in threes in 6/8; cues for several instruments (`{cue-drums+bass: …}`) named in full and shown to each of them under Display; on a phone nothing runs over (in temporary songs, deleted again) | development server |
| `lyrics.mjs` | "Lyrics only" as sung: syllables split for chords are whole words (also with a chord on the hyphen), the room left for chords is gone, a dash as punctuation stays; the library's first line and search read the words the same way; with chords the hyphens stay (in a temporary song, deleted again) | development server |
| `notes.mjs` | Handwritten notes and highlights drawn with the mouse on a temporary song: strokes written in one go are one note on one word (over the chords: the word under them; close beside a section name: its end; as high as the name but over the words: a word) and keep their shape with another text size, key and a phone; a later stroke elsewhere is a note of its own; the word a note hangs on is shown, its dot moves the note to another word; selecting, joining, splitting and undo as a whole (a loop may begin in the margin); a highlighter stroke lies on its words, over two lines when the line wraps and on paper; notes from before 0.33 taken over once, with a notice; a note carried onto the next column's text moved back, one over empty room not (song and notes deleted again) | development server |
| `lead.mjs` | "Band folgt mir" with two people at once (Anna leads, Ben follows): the button in the bar (not in ⋯ Mehr, no strip, fits on a phone), only planners have it while nobody leads, Ben changes songs with Anna, his button stops and resumes following, the notice with "Mitgehen" elsewhere, leading that goes on while Anna edits a song or looks at the set's overview, the end by the button, by leading another set, leaving the page and a vanished device. Confirms Ben for the run if his test account is unconfirmed and puts him back (temporary set, deleted again) | development server |
| `move.mjs` | Moving a song to another library through ⋯ More: the team has it, the personal library no longer, a set that uses it still finds it, Undo brings it back; the delete window's wording in the personal library and in a team; the window on a phone (in a temporary song and set, deleted again) | development server |
| `addsong.mjs` | Adding songs to a set of a new team without songs of its own: the window shows every library's songs with the same buttons as the song list, search by initials, a tick at songs in the set; a song from another team or the personal library is then in the set's team too (the same song), so a musician who is only there can play it; not twice, back from the trash, also when moving a set; a personal set only points to the team's song; a list of 160 songs goes on to its end; the libraries named in full beside a long author and a version's name, in the window at 1280, 820, 390 and 320 px and in the song list at 1280 and 820 px (in a temporary team with Anna and Ben, deleted again; not at the same time as other checks, which might pick that team) | development server |
| `versions.mjs` | Versions of a song: "New version" keeps the title and writes `{version: …}` under it, the name beside the title in the chart and the song list, switching an entry's version in the set editor, the chosen one while playing (in a temporary song and set, deleted again) | development server |
| `setfiles.mjs` | A whole set at once while playing it: the print window switches between "Dieses Lied" and "Ganzes Set" (more pages), the export window has both parts, the lyrics text file is read back (songs numbered, part names, words as sung without chords, the order in the app's short names, intros without words left out), the ChordPro ZIP has every song numbered; "Exportieren" in the set overview (demo set, downloads in a temporary folder) | development server |
| `textpages.mjs` | Text pages of a set: the set's list, playing a long page page by page and on to the next song, text size, short card and skipping, the list while playing, printing, writing a page (saved by itself) in a temporary set that is deleted again | development server |
| `pdfimport.mjs` | Importing PDF files and pictures, with files it makes from a public-domain hymn (`../sample-charts.mjs`): a PDF with text comes in exactly (every line and chord, author, key, tempo, time), a scan and a crooked photo through text recognition nearly so (how close is printed), sheet music is left out with its reason; progress per file, "Ansehen", stopping (nothing comes back afterwards), files added while reading, photos with the same name, a browser without WebAssembly (photos named at once, PDFs still read), a phone (imported songs deleted again) | development server, or a production build (`BASE=http://localhost:5181`: without what was imported) |
| `update.mjs` | The update notice when a new version goes live: how fast it appears on open pages (with and without a sync connection), and that it does not come back after "Reload" | a production build swapped for a newer one, or the live app around a deploy |

```bash
node app/scripts/checks/legal.mjs
BASE=http://localhost:5181 node app/scripts/checks/legal.mjs
```

Environment (see `cdp.mjs`, which the scripts share):

- `BASE`: the app to check, default `http://localhost:5180`. The test accounts are only used on a local
  address; against the live app the scripts look at it as a visitor without an account.
- `CHECK_OUT`: where results, pictures and the browser profiles go, default `<tmp>/cantional-checks`.
- `CHROMIUM`: the browser to start, default `chromium`.
- `BROWSER=firefox`: a headless Firefox instead, driven over WebDriver BiDi (`bidi.mjs`), on a screen
  scaled to 125 % (`SCALE` for another factor), so page widths have fractions as on many desktops. For
  checks that only use the shared helpers (`pages.mjs`); the others send DevTools commands of their own.
  `FIREFOX` sets the browser to start, default `firefox`.

`legal.mjs` briefly marks the test account Clara as unconfirmed (through the admin area, as Anna) and puts
her back afterwards; this only happens on the local server.
