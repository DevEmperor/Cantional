*Deutsch: [Lieder bearbeiten](Lieder-bearbeiten)*

Songs in Cantional are plain text in the [Canti format](Canti-format), an extension of ChordPro.
You write the text with the chords in square brackets, and the preview shows the finished chart while
you type.

Changes in the editor apply to **everyone** who has the song. Things that are only for you – key, capo,
text size, notes – are set in the song itself, not here.

## Open the editor

Open a song and tap **Edit** in its bar. The button is only there if you may change songs in that
library: in your personal library always, in a team with the role Editor, Planner, Admin or Owner (see
[Teams](Teams#roles)). **New song** under [Songs](Songs) opens the editor with a small example song: intro, two verses, chorus
and song order, already written correctly. Lines starting with `#` each explain the part below them, for
example *"# The chord goes in square brackets right before the syllable it is played on"*. Such lines
never show in the chart; delete them once you no longer need them. You can write notes of your own in the
source the same way.

<p align="center">
  <img src="images/en/editor.webp" width="760" alt="The editor on a computer: the source text with coloured directives on the left, the finished chart on the right">
</p>

## Writing

- Type lyrics and put each chord in square brackets right before the syllable it belongs to:
  `[G]Amazing [C]grace`. Cantional places it above that syllable.
- Brackets close themselves, as in a code editor: `[` gives `[]` with the cursor between, ready for the
  chord, and `{` gives `{}`. If you type the closing bracket anyway, the cursor just steps over the one
  already there. Backspace between an empty pair deletes both, and selected text gets the brackets around
  it.
- **Insert section** puts the start and end of a section (Verse, Chorus, Bridge …) at the cursor.
  Typing a start yourself works too: as soon as you close it with `}` or press **Enter** at the end of
  the line, for example after `{start_of_chorus: Chorus}`, the matching `{end_of_chorus}` appears below
  and the cursor waits on the empty line between, as an HTML editor closes a tag. If the section already
  has its end further down, Enter just makes a new line.
- The chips next to it are the **Chords of the key**: tap one to insert it at the cursor, for example
  `[Em]`.
- **− Transpose +** moves every chord in the song's source by a semitone and changes the song's key, for
  everyone. To play in another key just for yourself, use [Key and capo](Key-and-capo) instead.
- **Format help** opens the quick reference: every kind of line with an example and what it does, coloured
  like the editor. **+** inserts the example at the cursor; replace the … with your own text. *Full
  description in the guide* opens [The Canti format](Canti-format).

<p align="center">
  <img src="images/en/editor-reference.webp" width="760" alt="The window Canti format quick reference over the editor: examples such as {tempo: 80} or [C:2] [Am:2] [F:4] with their explanation and a plus button each">
</p>

On a computer and on tablets, also held upright, the text and the preview sit side by side. On a phone
you switch between **Text** and **Preview** at the left of the tool row. The other tools stand beside
them in one row that you swipe sideways: insert section, the chords of the key, transpose and the format
help.

<p align="center">
  <img src="images/en/editor-phone.webp" width="300" alt="The editor on a phone: one tool row with the switch Text and Preview and the tools beside it, below it the text of Stille Nacht with its English translation">
</p>

## Saving

There is no save button. Cantional saves on your device while you type, so nothing is lost, and the
bar shows **Not shared yet**. The others get your change only when you tap **Done** (or leave the editor
with **‹**): all of it at once, with one notice such as *"Anna changed: order"* and one entry in the
[version history](#versions), instead of one per pause in typing. A new song or a new version likewise
appears for the others with **Done**, already with its title. If you are offline, the change waits on
the device and is sent as soon as you are online again.

With a keyboard both are quicker: **Ctrl+S** (Mac: ⌘S) shares your changes at once and keeps the editor
open, **Ctrl+Enter** is **Done** (see [Keyboard](Keyboard)).

If someone else edits the same song at the same time, Cantional merges both changes line by line and
says *"Simultaneous changes were merged."* Only when you both changed the very same line can one of the
two changes win; the other one is still in the [version history](#versions).

## Hints in the editor

Above the text, Cantional points out problems with the line number, for example *"Unknown chord “Hx”"*,
*"Section not closed at the end of the file"*, *"Order names unknown section “B2”"*, *"No key"*. The song
still works; the hints help you find what isn't right in the text.

## One song, many libraries

The same song can be in your personal library and in one or more teams. It is still one song: when you
change it in one library, the change reaches every other library where you may edit songs, and with
them every set that uses it. A team member's change also arrives in your personal copy.

The editor tells you where else the song is: *"This song is also in Worship Team. Changes apply
everywhere. For a version of your own, use “New version” under “More”."*

If you may not change songs in one of these libraries (for example as a Musician in another team), that
library keeps the previous version until someone who may edit there is online, and its changes still
arrive in your copy. The editor says so as well.

You get such a shared song when you add a song from your personal library or from another team to a team's
set (see [Sets](Sets#adding-songs)): the team receives the song itself, so everyone there can open it.

## Moving to another library

**⋯ More → Move to another library** takes a song, for example, from your personal library into a team.
Choose the library and tap **Move**: the song is then there and no longer in the previous one. It stays
the same song: sets that use it still find it, and your personal notes and capo settings still apply. You
can choose the libraries where you may add songs; *already there* means the song is in that library
already and is only removed here. When you move a song out of a team, nobody there sees it any more who
is not also in the new library, not even in the team's sets. **Undo** in the notice that follows brings it
back.

When you delete a song that is also in another library, only the copy you have open goes to the trash;
the delete window tells you where the song stays.

## Versions of a song

Another arrangement for another service, an acoustic version or one for the youth service: **⋯ More →
New version** asks for a name (for example *Acoustic*) and makes a copy that keeps the same title. The
name is a line of its own under the title in the text, `{version: Acoustic}`, and appears with the
title: in the chart, in the song list, when planning a set and in the printed running order. The new
version opens in the editor; change there what should be different. From then on the versions are
independent of each other. If you may not create songs in the library, the new version goes into your
personal library.

To rename a version, change its `{version: …}` line in the editor; that only renames it. You can give the
original song a name that way too, such as `{version: Band}`. Cantional recognises versions by their
title: they stand together in the song list, and in a set you choose for each entry which version is
played (see [Sets](Sets#adding-songs)).

If a service only needs another key, another order or a note, you need no version of your own: set that
for the entry in the set, and the song stays one song.

(Not to be confused with the [version history](#versions) below, which lists the saved states of one
song.)

## Versions

**⋯ More → Version history** lists every saved version of the song with date and author (this needs an
internet connection). Tap one to see it: it is shown as a chart, the way it looked when played, not as
source text. **Restore this version** at the bottom of the window goes back to it, **Back** returns to
the list. Restoring is a change like any other: everyone gets it, and the current version stays in the
history.

For imported songs, **Restore the imported original** stands under the list: it goes back to the song
exactly as it was imported (see [Importing songs](Importing-songs)).

The bottom of the **More** menu shows who changed the song last and when.

<p align="center">
  <img src="images/en/song-history.webp" width="760" alt="The version history: three versions with date and name">
</p>

## Add to a set

**⋯ More → Add to a set** lists the sets you may edit. Tap one and the song is added at the end. See
[Sets](Sets).

## Delete

**⋯ More → Delete** moves the song to the trash of its library. It disappears for everyone in the team
and can be restored for 30 days under **Songs → Trash** (see [Songs](Songs#trash)). Sets that use the
song show *"Song not found"* in its place until it is restored.
