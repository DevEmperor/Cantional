# Changelog

## 0.36.1 – 2026-12-22

- "Add song" in a set names the library of each song in full. A long line of authors squeezed it to a few letters ("Za…"). With "All" it now stands under the title in place of the author, as on phones, and wraps when a song is in several libraries.
- In the song list with "All" the library keeps its room too, and the author's line gives way (tablets).
- For developers: the `addsong.mjs` check measures both with a long author, a version name and two libraries at four widths.

## 0.36.0 – 2026-12-22

- **Add songs from every library to a set.** "Add song" showed only the songs of the team the set belongs to, so in a new team without songs of its own (for Christmas Eve, say) there was nothing to choose. It now shows the songs of all your libraries, each with the name of its library, with the same buttons as the song list to choose one of them. A song the team doesn't have yet comes along with the set, so everyone there can open it; it stays the same song in both, and a notice says so.
- A tick instead of the plus shows which songs are already in the set. On a phone the window covers the notice "Added", so nothing told whether the tap had worked. The green of the tick (and of the cloud beside "In sync") is lighter in the dark theme.
- The list goes on to its last song while you scroll (it ended after 60 songs), and the search finds songs by their initials, like the song list.
- Moving a set to a team that has one of its songs in the trash brings that song back; before, the set pointed to the deleted copy and the others could not open it.
- Described in the guide (Sets, Editing songs) with a new picture, and in the README.
- For developers: a browser check adds songs across libraries with two people (`app/scripts/checks/addsong.mjs`); the song list and this window share their rows (`SongLine.svelte`) and the search (`lib/songs.ts`).

## 0.35.1 – 2026-12-21

- PDF import, found while comparing originals with their results:
  - A SongSelect chord chart whose words are split into syllables ("Al - le - lu - ia", Agnus Dei) was taken for sheet music; it comes in as a song now. Hymn sheet music with its verses stacked under the staves is still left out, and so are notes in a music font.
  - Chord diagrams at the end of a chart (PraiseCharts) no longer end up as rows of dots and chord names in the last section; "Page 2 of 2" beside the authors and "Unauthorized distribution is prohibited" are left out.
  - A bass note alone in the chord row ("Bm9 … /A") becomes the chord before it over that bass (Bm9/A); a lone "x" in a chord row no longer stops it being read as one.
  - The foot of a chart in two columns (Liedgut) is read whole: who made it is left out, "CCLI # … | 2024 …" gives the CCLI number and the copyright.
  - Photos and scans: bar lines read as "I", "l" or "J" count as bar lines, "GSYs" is Gsus, "Capo on the 1st fret" is the capo, a stray sign in a title from the file name is dropped, "Page 4/4" read wrong is left out.
- For developers: unit tests for each of these.

## 0.35.0 – 2026-12-21

- **Import chord charts as PDF.** Drop a chord chart as PDF into the import window (Songs → Import): from SongSelect ("Chords", for subscriptions without the ChordPro download), PraiseCharts, Ultimate Guitar or your own from Word, Pages or LibreOffice. The chords land on the syllables they stand above, also in the middle of a word; title, authors, key, tempo, time signature and capo go into the song's details, headings such as "Verse 1", "Refrain" or "[Chorus]" become sections, charts in two columns are read in the right order. Page numbers, logos and the title repeated on further pages are left out; copyright and CCLI details go into the song's details.
- **Photos and scans of a chord sheet** come in too: a scanned PDF (also as office scanners make them) or a photo of the sheet. Text recognition reads it, straightening a crooked photo first; the song is marked "Read from a picture: please have a look", with how many words were hard to read.
- **Everything is read on your device**, nothing is uploaded. A PDF with text is there in a moment; a picture takes a few seconds per page, and the window shows for each file how far it has come, with "Stop reading". The text recognition (about 9 MB) is loaded the first time a picture is read and kept for use without internet. More files dropped while reading join the list. A browser that cannot run the text recognition (Safari on iPadOS 15) says so at once; PDFs with text still come in there.
- **"Look"** shows any song found as it will look in Cantional, before you import it.
- **Sheet music** (notes on staves, a lead sheet) is not read: it is named with the reason and left out, and so is a file without any text, with tips for a better photo.
- Plain text import also takes a key or time signature beside other details ("Dm | 4/4", "Tonart A · 6/8") and the German SongSelect footer.
- Described in the guide (Importing songs, with three new pictures; FAQ; Getting started) and in the README.
- For developers: `readChart`, `piecesFromPdf`, `piecesFromOcr` and `mendTitle` in `@cantional/canti` turn the text of a page with its places into a song (unit tests with public-domain hymns); the app reads PDFs with pdf.js and pictures with Tesseract (tesseract.js), both loaded only when needed and kept by the service worker; the PDF reader's worker is built with the app and given what Safari 15 lacks (`lib/modern.ts`); the content security policy allows WebAssembly (`'wasm-unsafe-eval'`); a browser check imports a PDF, a scan, a photo and sheet music made from a public-domain hymn (`app/scripts/checks/pdfimport.mjs`, also against a production build).

## 0.34.0 – 2026-12-19

- **Comments over several lines.** A comment may now run over several lines, a Bible verse to read out, for example: write the `}` at the end of the last line instead of the first. In the chart the lines show as you break them. This works with every kind of comment (`comment`, `comment_italic`, `comment_box`, `highlight`, the short names, and for one instrument). Square brackets inside are text, not chords: the editor doesn't colour them as chords, and transposing leaves them alone.
- A comment without its `}` before the next empty line or the next directive gets a hint in the editor, and the song reads as before: nothing after it is swallowed.
- Exported as ChordPro, such a comment becomes one comment per line, as other chord apps know only those.
- Described in the format help (with an example to insert), the guide (The Canti format), the README and the format description (spec/canti.md).
- For developers: `commentEnd` in `@cantional/canti`; unit tests and the editor check cover it.

## 0.33.1 – 2026-12-12

- A note written high over the first line of a section, as high as the section name but over the words, hangs on those words now, not on the name: a section name counts only as far as the name itself reaches, not across its whole row. A note close beside the name still hangs at its end.
- A highlight that wraps no longer colours the space left over at the end of the first line.
- Described in the guide (Notes). For developers: the notes check covers both.

## 0.33.0 – 2026-12-12

- **Handwritten notes stay whole.** Until now every stroke hung on its own nearest word, so a handwritten "softer" could fall apart when the words moved (another key, text size, a phone). Now strokes written one right after the other (within about a second and a half) and close to each other are one note: it hangs as a whole on one word and is selected, moved and deleted as a whole. A pause or another spot begins a new note.
- **You see what a note hangs on.** While drawing, the word of the note you are writing, and of every selected note, is tinted (with the chord above it, which belongs to it), with a dot under it and a dotted line to the note when it stands apart. With "Select", drag the dot onto another word: the note stays where it is and follows that word. A note written over the chords hangs on the word under the chord.
- **Join and split.** While selecting, the bar offers "Join" for several notes and "Split" for one of several strokes (Ctrl+G, Ctrl+Shift+G); on phones in the second row, where the pen's line width stands.
- **Highlights lie on their words.** A highlighter stroke along a line keeps its first and last word: it covers exactly these words, over two lines when the line wraps between them, and on paper these words are marked. A stroke that doesn't run along a line stays a drawn stroke.
- **Notes stay in their column.** When a word moves so far that its note would stand over the next column's text or on the next page, the note is brought back into its own column, just as far as needed; over empty space it stays as drawn.
- **Older notes are taken over once** when a song is first opened for drawing: strokes that touch become one note, highlighter strokes along a line lie on their words, and a notice says so. Devices with an older version still show the new notes, stroke by stroke.
- A loop around notes may begin in the page's margin on the left or at the top. The notes toolbar keeps two rows on phones from 360 px again (with a team, the layer switch had slipped into a third row).
- Described in the guide (Notes, Keyboard) with a new picture, and in the README.
- For developers: annotation items have an optional `group` and, for highlights, `span` (validated by the server); a browser check draws with the mouse (`app/scripts/checks/notes.mjs`).

## 0.32.1 – 2026-12-12

- **"Keep the last column when turning" works on scaled screens too.** In Firefox on a computer set to 125 % (or with the page zoomed), a turn went too far: the column read last was cut off at the left edge, and the page beside it stayed half empty. The browser measures such a screen with fractions (1092.8 px wide), the app counted with the rounded width, and where the columns just fitted the browser set one column less than the app counted with. The app now measures the exact width and tells the browser how many columns to set, so both always agree. On such screens you may now see one column more than before: as many as the style's column width allows, like everywhere else.
- For developers: the pages check also runs in Firefox on a screen scaled to 125 % (`BROWSER=firefox node app/scripts/checks/pages.mjs`, over WebDriver BiDi, `app/scripts/checks/bidi.mjs`) and checks that the browser set as many columns as the app counts with.

## 0.32.0 – 2026-12-11

- **Keep the last column when turning.** A new switch under Display and in Settings (with Pages, off at the start): turning on no longer moves a whole page but only so far that the column read last stays in front, with two columns exactly one. You can turn while you still sing its last lines instead of waiting for the last word. With one column nothing changes. Notes move along with their words.
- **"Band follows me" stays on** until you turn it off in the set or close the app. Editing a song in between, or looking at the set's overview, no longer ends it: the others stay with the last song, and as soon as you are back in the set they follow you again. Leading another set ends it in the first one.
- Described in the guide (Reading songs, Display and styles, Settings, Sets).
- For developers: the pages check turns through every song with the new switch as well (`KEEP=1 node app/scripts/checks/pages.mjs`), and the lead check covers editing, the overview and another set.

## 0.31.2 – 2026-12-10

- In the song editor a selection shows on every line it covers, also on the grey lines that start and end a section (`{start_of_chorus}`, `{end_of_verse}`). They were always selected, copied and deleted with the rest, but their grey background hid the selection, so they looked left out. The grey stays as it was.
- For developers: the editor check covers it (`app/scripts/checks/editor.mjs`).

## 0.31.1 – 2026-12-10

- The lyrics file of a set gives the order of every song as the set plays it, also for a song without a written order that sings its chorus again ("Order: V1 C V2 C"), and only with the parts that have words below it (no intro). Parts come in the order they are first sung, and parts the set's order skips are left out.
- For developers: two browser checks wait until their temporary set or song is deleted on the server before closing (a leftover test set stayed in the development team otherwise).

## 0.31.0 – 2026-12-10

- **A whole set at once, not one song after another.** While playing a set, the print window of a song starts with "Scope": "This song" or "Whole set". With "Whole set" and "Lyrics only" you get the words of all songs as one PDF, in the key and order of the set.
- **Export a whole set.** The set's ⋯ More has "Export", and while playing, the Export window shows the song and, below it, the whole set:
  - "Lyrics (.txt)": just the words of all songs in the order of the set, as plain text for whoever makes the slides. Every part is there once under its name (Verse 1, Chorus), with the song's order ("Order: V1 C V2 C"); syllables split for chords are whole words again, and parts without words such as an intro are left out.
  - "Canti (.zip)" and "ChordPro (.zip)": every song of the set as a file of its own in one ZIP, numbered in the order of the set.
- The song bar falls back to icons as soon as its tools no longer fit, also in a set on an iPad in portrait, where the "Band follows" button had pushed them over the edge.
- Described in the guide (Printing and exporting, Sets, with a picture) and the README.
- For developers: a browser check for printing and exporting a whole set (`app/scripts/checks/setfiles.mjs`).

## 0.30.2 – 2026-12-10

- The "Band follows me" button in the bar is smaller: it says just "Band follows" (screen readers still hear the full name), sits a little tighter, and its highlight is a low pill inside the tap area instead of the full bar height. It still takes a finger as easily as the other buttons.

## 0.30.1 – 2026-12-10

- "Band follows me" moved from ⋯ More to a button of its own in the bar (on a phone just its sign), and the strip under the bar is gone, so the song keeps its room. The button shows the state: highlighted while you lead (tap to stop); on the others' devices "Following Anna", highlighted (tap to stop following), or "Follow" (tap to follow again). While someone leads, the button of other planners shows the following; someone else can lead once the leader has stopped.
- The guide (Sets, "Band follows me") and its picture show the button.

## 0.30.0 – 2026-12-10

- **Band follows me.** Whoever may plan sets (planner, admin, owner) turns it on while playing a set: ⋯ More, "Band follows me". From then on every device that plays the same set changes the song as soon as they do, text pages included, within about a quarter of a second; within a song everyone keeps turning their own pages. A strip under the bar says "The band follows you" with Stop on the leader's device and "You follow Anna" with "Don't follow" / "Follow again" on the others. Whoever is elsewhere in the app, in the editor for example, is not pulled away: a notice says what the leader is playing, with "Join". It ends with Stop, when the leader leaves the set or closes the app (the server also notices a device that vanishes), and when someone else starts leading, they lead from then on. Nothing of it is stored; it needs a connection.
- Described in the guide (Sets, "Band follows me", with a picture) and the README.
- For developers: a browser check with two people at once (`app/scripts/checks/lead.mjs`).

## 0.29.0 – 2026-12-08

- **A new song explains itself.** "New song" opens a small example song instead of an almost empty one: song details, an intro of chords with beats, two verses, a chorus with a word split for a chord, a comment and a cue for the drums, and a song order. Lines starting with `#` explain each part where it stands ("# The chord goes in square brackets right before the syllable it is played on"); they never show in the chart, and the example is free of hints. Delete them once you no longer need them.
- **Enter closes a section**, as an HTML editor closes a tag: pressing Enter at the end of a section start such as `{start_of_chorus: Chorus}` adds an empty line and `{end_of_chorus}` below, with the cursor on the empty line, also when the `}` came by itself with the `{`. Where the section is already closed further down, Enter is an ordinary new line.
- Described in the guide (Editing songs, Songs, the Canti format pages now also mention `#` notes).
- For developers: the editor check also covers Enter and the example song.

## 0.28.1 – 2026-12-08

- The name of a song's version is quieter: in the song list and when planning a set it stands as plain grey text in the line under the title (in the set together with the order and the note), no longer as a framed label beside it. The start page's next service and the set list while playing no longer show it; the printed running order has it in the line under the title. The chart keeps it under the title.
- **Export** is one entry in ⋯ More: it asks whether to save the song as Canti (as stored in Cantional) or as ChordPro (for other apps), each with what it is for.
- **Restore the imported original** moved from ⋯ More into the version history, under the list of versions (also for songs only on this device).
- The guide describes it.

## 0.28.0 – 2026-12-08

- **Versions of a song:** ⋯ More, "New version" (in place of "Duplicate") asks for a name such as "Acoustic" and makes a copy that keeps the title. The name is a line of its own under the title, `{version: Acoustic}`, and appears beside the title everywhere: in the chart (for the band, not with "lyrics only"), in the song list (versions stand together, sorted by name), in sets, in the set list while playing, in the printed running order and in the browser tab. The new version opens in the editor and is independent of the original from then on.
- In a set, an entry can switch between the versions of its song: tap ⌄ and choose under "Version". Songs with the same title in the set's library count as versions of one song.
- Importing: another version of a song (different `{version}`) is no longer taken for a duplicate.
- Canti format: new directive `{version: …}`, written as `{meta: version …}` in plain ChordPro. In the format help, the Canti description, the README and the guide.
- For developers: a browser check for versions (`app/scripts/checks/versions.mjs`).

## 0.27.0 – 2026-12-08

- **Move a song to another library:** ⋯ More, "Move to another library", for example from your personal library into a team. Choose the library and Move: the song is then there and no longer in the previous one. It stays the same song, so sets that use it still find it, and personal notes and capo settings still apply. Libraries that already have the song are marked "already there". Moving a song out of a team says that people who are only in that team no longer see it. Undo in the notice brings it back.
- Sets find a song in another library when its copy in the set's own library was deleted or moved away (they used to say "Song not found").
- The delete window says what really happens: "It disappears for everyone in the team" only in a team, and for a song that is also in other libraries, where it stays. Deleting only ever removes the copy you have open.
- Described in the guide (Editing songs).
- For developers: a browser check for moving songs (`app/scripts/checks/move.mjs`).

## 0.26.1 – 2026-12-07

- The set list while playing (beside the song or over it) no longer has rounded corners, a border all round and an inner margin: it borrowed them by mistake from the app's cards. It now runs straight to the edges of the window, with only the line towards the song, and the line under its title reaches across the whole list.

## 0.26.0 – 2026-12-07

- **The format is now called Canti** (Italian for "songs"), instead of Cantio. New songs begin with `{canti: 1}`, and "Export as Canti" saves `.canti` files. Songs that still begin with `{cantio: 1}` are read as before and get `{canti: 1}` the first time someone who may change them opens them (shared like any other change, so it shows once in the version history). Files exported earlier as `.cantio` can still be imported. The format help, the description (`spec/canti.md`), the README and the guide use the new name; the guide pages are now "Das Canti-Format" and "The Canti format".
- A chord standing on the hyphen between two syllables (`[Em]Is [Bm/F#]- [F#m]ra - [Bm]el`, which is what chords written above the words become when one stands over the hyphen) now joins the syllables too: "Lyrics only" reads "Israel", and with chords the chord stands over a hyphen of its own like one between the syllables, and the word no longer breaks there. The same for chords standing between a syllable and its hyphen.
- For developers: the package is now `@cantional/canti` in `packages/canti`. The editor check (`app/scripts/checks/editor.mjs`) also checks the renaming of old songs, the "Lyrics only" check a chord on the hyphen.

## 0.25.1 – 2026-12-07

- **Lyrics only shows the words as sung.** Syllables written apart with a hyphen for chords are whole words again, without the hyphen: `Den [G]Kö - [A] [D]nig` reads "Den König", `an - [D/F#]be - [G]ten` "anbeten", and `Hal - le - [D]lu - ja` "Halleluja" (the further syllables of a split word belong to it too). The room left in the text for wide chords is gone: one space between words, none at the start of a line. A dash with no chord next to it (`Herr - du`) stays, and so does one before a capital (`[G]Jesus-[A]Christus`). The same on paper when printing lyrics only.
- The song list shows the first line the same way, and the search finds "König" in a song that writes `Kö - [A]nig`. The note window's line choice also reads the words as sung.
- Notes on the chart sit on the same word in "Lyrics only" as with chords, also after a chord standing between two words (they used to slip to the next word there).
- Described in the format help, the Cantio description, the guide and the README.
- For developers: a browser check for "Lyrics only" (`app/scripts/checks/lyrics.mjs`). The rule for split syllables moved from the renderer into the Cantio package (`sungText`, `sungWords`), so the chart, the song list and the search use the same one.

## 0.25.0 – 2026-12-07

- **Cues for several instruments at once:** `{cue-drums+bass: Einstieg}` reads "Drums and Bass Einstieg" (three or more: "Guitar, Keys and Vocals"). Under Display, Instrument cues, each of the named instruments sees it. A cue for `band` is now shown to everybody, also to those who chose their own instrument, and cues for `piano` or `keyboard` to the keys.
- Beat dots look the same everywhere: over a word they now stand as far apart as in a chord line (they used to be squeezed together there), and a chord with dots keeps a beat's room before the next chord.
- The dots are grouped like the beats of the song's time signature. In 6/8 `[Em:6]` is Em • •  • • • (three and three, the chord counting as the first) instead of four and two; in 3/4 the groups are threes, in `7/8:2+2+3` two, two and three, in 4/4 fours as before. A whole bar of 12/8 is shown as dots too.
- Described in the format help, the Cantio description, the guide and the README.
- For developers: a browser check for beat dots and cues (`app/scripts/checks/cues.mjs`). Reading time signatures moved from the metronome into the Cantio package, so the metronome and the chart group the beats the same way.

## 0.24.1 – 2026-12-07

- Syllables written apart with a hyphen (`Den [G]Kö - [A] [D]nig`, `an - [D/F#]be - [G]ten`, `[G]Kö-[A]nig`) are set like in a songbook. The hyphen stands in the middle of the gap to the next syllable, also when the chord above is wider than its syllable (it used to stick to the syllable, with an empty gap behind it). A chord between the syllables stands centred over a hyphen of its own. The syllables stay one word, so a line no longer breaks inside it. Notes on the chart stay at their words.
- A chord standing between two words without a syllable of its own (`Preis [E7] und`) is centred in the gap between them instead of sticking to its left; chords at the start of a line (an intro before the words) keep their place.
- Chords get more room: a chord wider than its syllable keeps a larger distance to the next one, so `F#/Bb Bm E/G#` no longer run together.
- Described in the format help, the Cantio description, the guide and the README.

## 0.24.0 – 2026-12-07

- **Text pages** in sets, for everything said between the songs: a welcome, lead-ins, a reading, a prayer, announcements. "Text page" at the bottom of a set opens a window with the title, the text and a formatting bar (bold, italics, subheading, list, numbered list, quote, stage direction in `((double brackets))`, Ctrl+B and Ctrl+I), a preview in the style of the songs, and who speaks, how long and the music underneath. What is typed is saved by itself; a new page closed without anything in it is left out.
- While playing, a text page is a stop of its own between the songs, turned with a swipe, the arrow keys or a pedal like a song, page by page. The bar has Smaller and Larger for the text (one size for all text pages on the device), Edit for those who plan the set, and full screen. The set's list while playing marks text pages instead of numbering them.
- For the band: Settings, Song display, "Text pages while playing" shows them in full, only as a short card (who speaks, how long, the music underneath) or skips them, on this device.
- Printing a set: the running order lists the text pages with speaker, length and music; "Print text pages" puts their whole text between the songs, in one column. "Song 2 of 5" counts the songs only.
- Two people changing the same set at once now both keep their work: the server merges a set entry by entry, and the text of a text page line by line, instead of the whole list at once (a reorder and a text written meanwhile no longer undo each other). A set may hold 128 kB instead of 64 kB.
- Links in texts only lead to web pages, e-mail addresses or the app itself.
- Song editor: brackets close themselves, as in a code editor. "[" gives "[]" with the cursor between, ready for the chord, also right before a word; "{" gives "{}". The closing bracket typed anyway steps over the one already there, Backspace between an empty pair deletes both, and selected text gets the brackets around it. A section start closed with "}" still adds its end below.

## 0.23.1 – 2026-12-06

- Imprint, privacy policy and terms of use are linked only under Settings, About Cantional (also without an account). The links at the foot of the start page, the sign-in pages and the confirmation page, and the sentence with links when registering, are gone again. The pages themselves stay at the same addresses.

## 0.23.0 – 2026-12-06

- Imprint, privacy policy and terms of use, in German (binding) and English: at `/impressum`, `/datenschutz`, `/nutzungsbedingungen` and `/imprint`, `/privacy`, `/terms`. Links to them are at the foot of the start page, the sign-in pages and the page asking to confirm the e-mail address, and under Settings, About Cantional. They open without an account, before the address is confirmed and offline. The texts are kept in the repository under `legal/`, and the app shows those files.
- Registering names the terms of use and the privacy policy, with links.
- The licence line in the settings names the format description's licence correctly (CC BY 4.0; the libraries are MIT).
- For developers: the browser checks used during development (page layout, song bar, keyboard shortcuts, update notice, legal pages) are now in `app/scripts/checks/`, with a README.

## 0.22.1 – 2026-12-06

- The song's title in the bar is no longer cut off for the tools' names, for example on a tablet held upright or beside the pinned set list. The bar now measures: if the whole title does not fit with the names, the tools show only their icons (with name and key in the tooltip). The tempo by the metronome and the key stay, they are values, not names. Before, the names went away only below fixed widths.

## 0.22.0 – 2026-12-06

- "Lyrics only" really shows only the words: no instrument cues, comments, voices, dynamics or strength bars any more, no line with key and tempo, and parts without words (intro, interlude, tabs) are left out, also on the song map. Notes on such a part move under the title. The same in print.
- Display: under "Other directions" dynamics, strength, voices and comments can each be switched on or off, besides the instrument cues. The choice is for this device.
- The notice about a new version of Cantional comes within seconds after an update on every signed-in device that is online, also on a page that stays open on a stand: the server tells its version when the sync connection is made again after the update. Other pages ask when they come back to the screen or online, and every five minutes. The notice stays until it is closed and no longer comes a second time after the reload (it reacted to the new service worker instead of the version).

## 0.21.0 – 2026-12-05

- Keyboard shortcuts. In a song: F full screen, T key and capo, D display, + and − text size (0 back to 100 %), N drawing notes, M metronome, L the set's song list, E edit, Home and End for the first and last page, Ctrl+P (⌘P) Cantional's print window instead of the browser's. In the editor: Ctrl+S shares the changes at once and keeps the editor open, Ctrl+Enter is Done. In the song list "/" jumps into the search, in a set Ctrl+P prints the set.
- "?" shows all shortcuts anywhere, also under Settings, Help, and in a song's More menu on devices with a mouse or trackpad. The buttons of a song's bar name their key in their tooltip ("Display (D)"). New guide page: Keyboard.
- Single keys do nothing while typing into a field or with a window open, so nothing fires by accident.
- The source line under a song no longer stands alone in a column either (it already never stood alone on a page). In full screen this kept a song in fewer, wider columns instead of an extra column just for the copyright line.

## 0.20.3 – 2026-12-05

- Full screen and wide windows: a song that fits on one page no longer gets an extra, empty column that makes every other column narrower. When columns would stay empty, the song uses fewer, wider ones (at most 1.6 times the style's column width), so full screen has more room instead of less.
- The page count follows a change of text size or style at once (it waited for the next page turn when the number of columns stayed the same).
- A button beside a field is as tall as the field: "Customize" beside the style in the Display window, "Suggest" beside the capo.

## 0.20.2 – 2026-12-04

- Sets on a phone, for everyone who reads a set without planning it: the keys at the right no longer stick to the edge of the list. Their line has as much space on the right as on the left (it was only meant to be narrow beside the details button that planners have there). The same on wide screens.
- The keys in a set's list all have the same width, so they stand as one column ("Gm" was wider than "A").

## 0.20.1 – 2026-12-04

- The source line under a song (authors, copyright, CCLI number) never gets a page to itself any more, on the screen or on paper. Where it would slip onto an extra page, the song is set a little tighter until it fits under the last section: first less space above the line, then less space between the sections and slightly closer lines, and only if that is not enough slightly smaller type. On a tablet this saved a turn to an almost empty page before the next song. A source line that wraps onto two lines is no longer split between two pages either.

## 0.20.0 – 2026-12-04

- New print window: "Print or save as PDF" first opens Cantional's own window with a preview of the pages exactly as they come out on paper, and the number of pages. Every change shows at once. On a phone the preview stays pinned at the top while you scroll through the options, several pages side by side to swipe through.
- Content: chords and lyrics, lyrics only (for the choir) or chords only, independent of what the screen shows.
- Style, text size (60 to 160 %) and columns per page (as in the style, or 1, 2 or 3) for paper. A song that fits on one page is spread evenly over its columns instead of filling the first one.
- "Fit each song on one page": longer songs are made smaller until they fit, down to 70 % so they stay readable from a music stand.
- Margins narrow, normal or wide, and paper A4 or US Letter (the default follows the browser's language).
- Sets: a running order as the first page, with the set's name, date, place and notes, then headings, notes and the songs with their key, changed song order and original key. It can also be printed on its own, or left out.
- Sets: "Print songs one after another" starts a song right after the previous one instead of on a new page, and keeps each title with its first verse.
- Header and footer: page numbers ("Page 2 of 5"), and for sets the set's name and date and "Song 2 of 4" at the top.
- The team's CCLI licence number is printed at the bottom left of every page from a team. It is remembered on the device, so it is also printed without a connection.
- All choices are remembered on the device. "Print notes" moved from the Display window into the print window.
- The paper takes the style's background colour: white with the Print style, dark pages only when a dark style is chosen.

## 0.19.0 – 2026-12-04

- Fixed: in the page layout the last page of a song could be missing, so its last section never showed (the page count said "2 / 2" where three pages were needed). It happened whenever the last section began at the top of a new page or ran over into one, which on tablets was often the case. Tapping the song map jumped one page too early in the same situation.
- Quick presses play their transitions one after the other instead of jumping without one: every press of an arrow key, a pedal, a tap zone or the buttons at the bottom turns, the waiting ones a little faster, so you always see where you land. A held key keeps turning the same way.
- New setting "Reverse trackpad swipes", switched on by default: turns around the direction in which two fingers on the trackpad turn the pages.

## 0.18.0 – 2026-12-04

- Trackpad: a swipe with two fingers to the left or right turns the page, and after the last page the song, like a swipe with a finger. Each swipe turns once, also with the trackpad's coasting, and the browser no longer takes the gesture for "back" or "forward".
- Arrow keys and pedals no longer lose a press: pressed quickly in a row or held down, pages and songs follow at once instead of waiting for the slide to finish. Shift+→ and Shift+← jump straight to the next or previous song of a set, past the remaining pages.
- Style editor: the colour sample in a colour field sits evenly in its box (it took the minimum height of the filter buttons and stuck out at the bottom), and the field has the same outline as the others.

## 0.17.0 – 2026-12-04

A pass over the whole interface, page by page, on phones, tablets and computers.

- Sets: a set is one list with a line per song (grip, number, title, key). Order, note and "Remove from the set" open with the arrow at the right of a song, on a phone the key choice too. Readers see the key as a field in the same place, and the date written out. Print, "Hide for me", duplicate and delete moved from four icons into a "More" menu.
- Songs on a phone: the number of songs stands beside the heading, sorting and trash are in one menu beside the search, so the list starts right under the search. With "All", the library stands under the title instead of squeezing it. The trash has a visible way back and says how long songs stay.
- Start page: for new users one sentence on what Cantional is and the first steps as a plain list. Only one notice shows at a time. On a phone the sync state is an icon beside the greeting (written out while offline), the sets after the next one stand under "After that".
- Dark mode: main buttons and the date tile keep the strong accent colour with white text instead of a pale tint.
- Notices and messages lost their coloured edge; messages show a small sign for their kind. Icons no longer sit on tinted tiles.
- Printing: the paper stays white also with "background graphics" switched on, the built-in Print style is larger (10.5 pt), and "Style for print and PDF" in the settings chooses another style, also one of your own.
- Style editor: on a phone the preview is pinned to the top while the controls scroll. Built-in styles show one button, "Customize my own copy", instead of a list of greyed-out controls. Copy, export, import and delete are in a "More" menu, and a deleted style can be brought back with "Undo".
- Import: the songs found stand at the top of the window and the window scrolls to them, the button reads "Import" until something is ticked, and a song that exists already says so and how to import it anyway.
- Editor: one row of tools that scrolls sideways on a phone, with the switch between text and preview fixed at its left. Text and preview stand side by side from tablet width, also upright.
- Playing a set on a phone: the bar shows "2 / 4" instead of two cut-off names. A long title in the set list takes a second line.
- Phones scroll songs by default instead of turning pages (a long verse left the page before it nearly empty). Stored settings on phones are switched once, "Pages" can be chosen again under Display.
- Version history shows an earlier version as a chart instead of source text, with the buttons at the bottom of the window.
- Deleting a team asks for the team's name and has a red button, removing a member asks first. In every dialog the action is at the bottom right with "Cancel" to its left.
- Settings: two columns without holes on wide screens, the storage box is neutral instead of pink, the download buttons say what they download, "Delete account" stands with the account, and the pedal hint is no longer attached to the wrong switch.
- One word, "notes", for everything written or drawn on a chart (it was "notes" in one place and "annotations" in another). The guide page is now called Notes.
- Texts: dates are written out, chains joined with middle dots, arrows and semicolons are gone, buttons say what they do ("Send link", "Save password").
- Sizes and contrast: larger tap areas for closing a message, the colour dots, the song map and text links; text fields have a visible outline, directive names in the editor and the position numbers are darker; on phones under 360 px the tab bar shows icons only.
- Fixed: a broken confirmation link showed "token length" instead of a sentence; a song or set that no longer exists still showed its tools; a mark from the next page could show at the edge of the current one; the sync state now follows the device going offline at once; the e-mail dialog was titled only "Change".

## 0.16.0 – 2026-12-03

- Editor: typing the `}` of a section start, such as `{start_of_chorus: Chorus}` or `{soc}`, adds the matching end below (`{end_of_chorus}`, `{eoc}`) and puts the cursor on the empty line between, as a code editor closes a tag. Nothing is added when the section is already closed further down.
- Chords over no syllable (`[G:4] [C2:4] For – …`) are spaced like a chord line: chord, every dot and the next chord all the same distance apart.

## 0.15.1 – 2026-12-03

- Beat dots stand apart one by one: in chord lines every dot has the same space as a chord (`| C • • • | F • G • |`), above the lyrics a smaller one; the second bar of a long chord starts with a wider gap.
- The pinned set list remembers whether it was showing: hidden with a tap on the title, it stays hidden after editing a song or opening a set again, and shown, it comes back shown.

## 0.15.0 – 2026-12-03

- Playing a set on a tablet or computer, the list of its songs can be pinned: the pin at the top of the list keeps it open as a column beside the song, which moves over and becomes narrower. It stays open from song to song and is remembered on the device; a tap on the title hides and shows it, the pin unpins it. By default the list still opens over the song.
- Beat dots stand in the middle between two chords in chord lines (`| F • G • |`), with the same space on both sides.
- Dynamics are a little smaller.
- The bar beside the chorus and bridge is straight at both ends (no more curved hooks at the corners).

## 0.14.0 – 2026-12-03

- Sets: drag songs, headings and notes into a new order by the grip at their left edge – with a finger, the Apple Pencil or the mouse, on phones, tablets and computers. The page scrolls along near the edge, the others get the new order once you let go. The arrow buttons are gone; with a keyboard, the grip moves with ↑ and ↓.
- The README pictures are up to date again and are now taken by the same script as the guide's pictures.

## 0.13.0 – 2026-12-03

- New look for the built-in styles: more room between sections, lines and hints, and every kind of hint in its own colour, so it can be told apart at a glance – comments amber, instrument cues blue, who sings teal, dynamics violet. The chorus stands on a light tint with a red bar, the bridge on cool grey, pre-chorus and tag get a bar of their own. Dark and Stage follow the same scheme, Print stays black and grey. Your own styles keep their colours.
- Dynamics as an element of their own: `{dynamics: mf only piano}` (short `{dyn: …}`) shows the marking in italics like in sheet music with small bars that grow with the volume; `{dynamics: p < ff band builds up}` draws a hairpin, `>` or `dim.` a closing one. In the style editor under "Dynamics", in the format help and in the spec.
- Beat dots count the chord as the first beat: `[C:2]` now shows C •, `[G:4]` G •••.
- `energy=1` … `energy=5` at a section start is now visible: five small bars after the section name. Until now it was stored but never shown.
- Phones: the sync state ("In sync", "Offline · 3 changes waiting" …) now shows at the top right of the start page, and pages start with the same margin at the top as at the sides.
- Fixed: translations ignored their own style (italics, font, capitals) and looked like the original lyrics. Capitals, background, italics and condensed fonts set in the style editor now also work for lyrics, details below the title, comments and cues; chords are never put into capitals.

## 0.12.0 – 2026-12-03

- The song map speaks the reader's language: in German S1, R, S2 … (Strophe, Refrain), in English V1, C, V2 …, numbered like the section names in the chart, so a refrain written out four times stays "R" instead of C1–C4. Pointing at a box shows the full name. Parts without lyrics (a cue before the first verse) are no longer shown as "S1".
- Song orders understand the German short names too: `S1 R S2 R B R` in a set's order or in `{flow: …}`.
- Every part of a chart can be styled: new in the style editor are "Who sings" (the `{voice: …}` lines) and the song map, each with font, size, weight, colour, background, italics and capitals.

## 0.11.1 – 2026-12-03

- Fixed: a page left open while a new version came out could show "Could not be loaded. Are you offline?" when opening the editor or the settings. The offline copy of the previous version now stays until the next update, and if a part is still missing, the page reloads itself once (or offers **Reload**).

## 0.11.0 – 2026-12-03

- Chord lengths are visible: `[C:2]` shows two dots after the chord (C ••), four beats as a group of four, so the band can count along; long or uneven lengths such as `[G:16]` show a small number. In chord lines and above the lyrics, on screen and on paper.
- The editor's quick reference is now a window (**Format help**): every kind of line with an example and its meaning, coloured like the editor, in German and English. **+** inserts an example at the cursor.

## 0.10.1 – 2026-11-30

- Songs and sets: the library buttons stay at the same height whichever library is chosen, also on phones (there Import shows only its icon) and in the trash.
- With "All", New song, Import and New set are there as well and put the new songs and sets into your personal library.

## 0.10.0 – 2026-11-30

- While playing a set, a tap on the title opens all songs of the set at the left edge, with their keys, headings and notes; tap one to go there.
- Sets whose date is over move into an archive at the bottom of the list, struck through; it opens with a tap.
- Everyone, also musicians, can hide a set for themselves ("Hide for me" in the set); it then waits in their archive and leaves their start page. Nothing changes for the others.
- "All" next to Personal and the teams shows the songs or sets of every library at once.
- Changes in the editor reach the others when you tap Done (or leave the editor): one change, one notice and one entry in the version history, instead of one per pause in typing. New and duplicated songs appear for the others with Done, already titled.
- Install as an app: Chrome and Edge get an Install button on the start page, iPhone and iPad a short instruction (Share → Add to Home Screen). "Not now" hides it; Settings → Data still offers it.

## 0.9.0 – 2026-11-30

- Own colours everywhere: a colour window of Cantional's own (no more browser colour picker) with a field for saturation and brightness, a hue bar, the colour code and the colours used last.
- Annotations: the rainbow dot after the seven colours picks any colour, also for a selection.
- Settings → Accent colour: any own colour, darkened or lightened just enough to stay readable in light and dark mode.
- Style editor: every colour field opens the same window.

## 0.8.1 – 2026-11-30

- A song order may name parts by their label with a number, as the format always promised: `{flow: Intro Verse 1 Chorus Verse 2 (2x)}` or `Strophe 3`. Before, "Verse 2" was read as verse 1 followed by an unknown "2".
- A text annotation placed beside a section name now hangs at the end of the name, so it no longer runs into "Strophe 1" for team members who read the song in German (or into "Verse 1" the other way round). Annotations made before keep their place.
- Calmer song bar: the Notes button no longer shows a count, and there is no more notice about changed notes, which kept popping up while drawing. Annotations of others still appear in the song right away.

## 0.8.0 – 2026-11-30

- A guide for every function, in English and German, with pictures of every screen: [Cantional guide](https://github.com/DevEmperor/Cantional/wiki) · [Anleitung auf Deutsch](https://github.com/DevEmperor/Cantional/wiki/Anleitung).
- The app links to it: **Settings → Help**, **Help** at the bottom of the sidebar on tablets and computers, the first steps on the start page, and the Cantio reference in the editor (opens the format page in the guide).

## 0.7.0 – 2026-11-30

- One song, many libraries: a song in your personal library and in teams is the same song. A change in one library – yours or a team member's – reaches every other library where you may edit songs, and with it every set. Only **Duplicate** makes a version that stays apart.
- Adding a personal song to a team's set now gives the team the song itself, so everyone in the team can open it. Team sets that still point to a personal song are repaired automatically by whoever added it.
- The editor shows where else the song lives, and says so when you may not change it in one of these libraries.

## 0.6.1 – 2026-11-30

- The browser tab shows where you are ("Songs", "Sets", the set or song name, "Settings" …) instead of keeping the last opened song.

## 0.6.0 – 2026-11-30

- Select several annotations at once: draw a loop around them with the select tool, or Shift+click on a computer. Move, recolour or delete them together; one undo brings everything back. Keyboard: Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z, Ctrl/Cmd+A, Delete, Escape.
- Annotations are printed with the song and with whole sets, anchored to their words on the printed page as well. "Print annotations" under Display turns this off.
- The annotation toolbar no longer jumps when switching tools, fits on phones down to 360 px in two rows and always shows who sees the annotations ("Only for you" or the choice between you and the team).

## 0.5.0 – 2026-11-30

- Annotations instead of pinned notes: tap **Notes** and draw on the chart with the pen (three widths) or the highlighter, write text anywhere, erase, select and move, undo and redo, clear the layer. Seven colours; "black/white" follows the style.
- Every mark is anchored to the nearest word or chord and stored in em, so it stays at that word with any style, size, column layout or screen.
- Personal layer and team layer (for those who may edit songs); two people annotating at the same time keep both their marks.
- Apple Pencil: fingers do not draw once a pencil was used; in scroll mode two fingers scroll while drawing; pages turn with the arrows next to the page number.
- Text notes from 0.3 are still shown and can still be edited.

## 0.4.1 – 2026-11-30

- Tempo values such as `{tempo: 84 BPM}`, `72,5` or `♩ = 120` are understood, so the metronome and the song header use them.
- Importing plain text takes song details from the head of the file: "Tempo: 84", "84 BPM", "Takt: 3/4", "Tonart: G" or "Key - G | Tempo - 64 | Time - 3/4".

## 0.4.0 – 2026-11-30

- Search CCLI SongSelect from the import window: the search opens in a new tab, the window stays open and waits for the downloaded ChordPro file.
- "About Cantional" links to the source code and to this changelog.

## 0.3.0 – 2026-11-30

- Notes: pin a note to a line, a section or the whole song, in four colours, just for you or for the whole team. Tap a note to edit it; "Notes" mode shows where a tap puts a new one. Notes can be hidden under Display and are printed with the song.
- Metronome with tap tempo, time signatures from 2/4 to 12/8 (5/8 and 7/8 with selectable accents such as 2+2+3), count-in, and a silent mode that flashes the beat. Tempo and time signature come from the song and can be changed per person.
- A new set opens with the cursor in its title.
- Row highlights no longer cut through divider lines; the "More" menu highlights the row under the pointer.
- README for musicians and leaders with screenshots and a Cantio cheat sheet; running your own copy is described in docs/self-hosting.md.

## 0.2.0 – 2026-11-30

- Swipe through a set: pages and songs follow the finger and slide in from the side. Tapping no longer hides the bars; tapping the edges to turn pages is optional (Settings).
- Duplicate a song (menu "More") to keep your own version with another title; the copy opens in the editor.
- Move a set to another team ("Belongs to"); songs the team does not have yet are copied along. Can be undone.
- Version number under Settings → About; open pages offer to reload when a new version is live.
- Calmer layout: style editor, date tile, team list, invitation row, storage notice.

## 0.1.0 – 2026-11-30

First public version: Cantio format, import (ChordPro, SongSelect, text with chords), sets with key per set, personal capo and notation, style profiles, teams with roles and invitations, instant sync with change notices, offline use, e-mail confirmation, admin area. Live on cantional.app.
