*Deutsch: [Lieder importieren](Lieder-importieren)*

Open **Songs**, choose the library the songs should go into (for example your team; with **All** they go
into your personal library) and press **Import** – on a phone the button with the upward arrow. The
window **Import songs** accepts files, a search in CCLI SongSelect and pasted text.

<p align="center">
  <img src="images/en/import.webp" width="760" alt="The window Import songs: an area to choose or drop files, the SongSelect search and Paste text">
</p>

## Files

Tap **Choose files or drop them here**, or drag files from your computer onto the area. You can import
many songs at once. Cantional understands:

| File | Typical source |
| --- | --- |
| `.cho` `.chordpro` `.chopro` `.crd` `.pro` | ChordPro: CCLI SongSelect, SongbookPro, OnSong, other chord apps |
| `.txt` | Text with the chords on their own line above the lyrics, or ChordPro saved as text |
| `.canti` `.cantio` | Songs exported from Cantional (`.cantio`: from before the format was renamed) |
| `.onsong` | OnSong files |
| `.zip` | An archive with any of the above, for example a whole songbook |

The file as it was imported is kept with the song. If an edit goes wrong, **More → Version history → Restore
the imported original** brings it back (see [Editing songs](Editing-songs#versions)).

## CCLI SongSelect

If your church has a CCLI licence, you can take songs straight from SongSelect:

1. Type the title, an author or the CCLI number into **Find a song in SongSelect** and press
   **Search SongSelect**. SongSelect opens in a new tab with your search.
2. Sign in there, open the song and download it as **ChordPro**.
3. Switch back to Cantional. The import window is still open and now says *"Drop the downloaded
   ChordPro file here or choose it"*. Drop the file in or choose it.

The text SongSelect puts at the end of the file (copyright, CCLI number) is moved into the song's
details automatically, so it appears under the title and on printouts instead of in the lyrics.

## Paste text

**Paste text** opens a box for a song copied from a website, an e-mail or a document. Paste the text and
press **Add**. Both kinds of charts work:

- **ChordPro**, with the chords in square brackets: `[G]Amazing [C]grace`
- **Chords above the lyrics**, as in most songbooks and on many websites:

```
Doxology
Key - G | Tempo - 80 | Time - 4/4

Verse
G          D      Em       C   D
Praise God, from whom all blessings flow;
```

The first line becomes the title. Details at the top such as `Tempo: 84`, `84 BPM`, `Time: 3/4`,
`Key: G` (also in German: `Tonart`, `Takt`) or a line like `Key - G | Tempo - 64 | Time - 3/4` become the
song's key, tempo and time signature. Headings like "Verse 1", "Chorus" or "Bridge" become sections, and
so do German ones such as "Strophe 1", "Refrain" or "Kehrvers".

## Check and import

<img src="images/en/import-paste.webp" width="760" alt="At the top of the import window the list Songs found: the song Doxology, recognised as text, ticked for import, and Add more below it">

As soon as Cantional has read something, the list **Songs found** stands at the top of the window, every
song with a tick box. Below it, under **Add more**, you can add further files or texts.

- A label shows which format was recognised, the name of the file stands beside it.
- Notes point out what Cantional had to guess or could not read, with the line number, for example
  *"Unknown chord"* or *"Section not closed at the end of the file"*.
- *Already in this library* marks songs that are there already. They are not ticked, so you don't get
  them twice. Tick one to import it anyway.

Untick what you don't want and press **Import 1 song** at the bottom (or however many are ticked). The
songs are in the library right away and reach your team within a moment.

> **Tip:** Check an imported song once in the [editor](Editing-songs). The preview on the right shows
> straight away if a chord ended up over the wrong word.

## Copyright

Lyrics and chords of most worship songs are protected by copyright. Your church needs a licence for
them, for example from CCLI. Cantional keeps every song inside your personal library or your team; it is
never visible to anyone else. Enter your licence number under **Team → Team settings → CCLI licence
number**, then it is printed on every page.
