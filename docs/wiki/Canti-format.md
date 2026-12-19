*Deutsch: [Das Canti-Format](Das-Canti-Format)*

Every song in Cantional is a short text in **Canti**, an open extension of
[ChordPro](https://www.chordpro.org). Every ChordPro file – including the download from CCLI SongSelect –
is already valid Canti. Canti adds what bands need: section ids, a song order, beats, translations,
dynamics and cues for single instruments. You write it in the [editor](Editing-songs); this page explains every
part with examples.

## A complete song

```
{title: Großer Gott, wir loben dich}
{meta: author Ignaz Franz}
{key: F}
{tempo: 76}
{time: 4/4}

{flow: I V1 V2 V1}
{flow-short: V1 V2}

{start_of_intro}
[F:4] [C:4] [F:4]
{end_of_intro}

{start_of_verse id=V1 label="Strophe 1" energy=2}
{dynamics: p only piano}
[F]Großer Gott, wir [C]loben [F]dich;
{cue-drums: cymbals only}
[F]Herr, wir [Bb]preisen [C]deine [F]Stärke.
{end_of_verse}

{start_of_verse-en id=V1}
[F]Holy God, we [C]praise Thy [F]name;
[F]Lord of [Bb]all, we [C]bow be[F]fore Thee!
{end_of_verse-en}
```

Lines in curly brackets `{…}` are **directives**: they describe the song and are not printed as lyrics.
Everything else is lyrics with chords. A line starting with `#` is a comment for yourself and is not
shown.

## Song details

| You write | It means |
| --- | --- |
| `{title: Amazing Grace}` | Title (needed) |
| `{version: Acoustic}` | Name of this version, for another arrangement, for example. All versions of a song keep the same title; the name stands beside it (see [Versions of a song](Editing-songs#versions-of-a-song)) |
| `{subtitle: …}` | Subtitle |
| `{artist: …}` | Performer |
| `{composer: …}` `{lyricist: …}` `{arranger: …}` | Who wrote the music and the words, who arranged it |
| `{meta: author …}` | A writer whose role is unknown (SongSelect lists writers this way) |
| `{meta: translator …}` | Who translated the lyrics |
| `{copyright: …}` `{year: 1779}` `{album: …}` | Copyright, year, album |
| `{key: G}` | The original key. Needed for transposing; minor keys as `Em` |
| `{tempo: 84}` | Tempo in beats per minute, used by the [metronome](Metronome). `84 BPM` works too |
| `{time: 3/4}` | Time signature. `{time: 7/8:3+2+2}` also sets the accents |
| `{capo: 2}` `{duration: 4:30}` | Capo of the original chart, length |
| `{ccli: 22025}` | CCLI song number |
| `{meta: language de}` | Language of the original lyrics |
| `{meta: scripture Ps 96,1-3}` | Bible reference (may appear several times) |
| `{meta: theme Christmas, Praise}` `{meta: tag …}` | Themes and tags, separated by commas; also found by the search |
| `{meta: range D4-E5}` | Range of the melody |
| `{meta: link https://…}` | Link to a recording or a sheet |

The details appear under the title. Title, writers, CCLI number, tags and the lyrics are found by the
[search](Songs#search).

## Chords

| You write | It means |
| --- | --- |
| `[G]Amazing [C]grace` | A chord before the syllable it belongs to |
| `A - [D]men` `Glo - [A] [D]ri - [G]a` | Syllables split with a hyphen stay one word and don't break across lines. When a chord is wider than its syllable, the hyphen stands in the middle of the gap to the next syllable; a chord between the syllables (the A here) stands over a hyphen of its own. `Glo-[G]ry` without spaces works the same. With **Lyrics only** the whole word is shown (Amen, Gloria), and `Hal - le - [D]lu - jah` becomes Hallelujah; a dash with no chord next to it (`Lord - you`) and one before a capital (`[G]Jesus-[A]Christ`) stay |
| `and [A/E]praise [E7] and [A]glory` | A chord with no syllable of its own between two words stands in the middle of the gap |
| `[Em7]` `[Gsus4]` `[D/F#]` `[Cmaj7]` | Chords with quality and bass note, as in ChordPro |
| `[G:4]` | The chord lasts four beats. The chord itself is the first beat and every further beat is a dot after it, spaced like a chord of its own (G • • •; `[G:2]` is G •), so the band can count along. The dots are grouped like the beats of the [time signature](#song-details), the chord being the first beat: in 4/4 a new group starts after four beats (`[G:8]` is G • • •  • • • •), in 6/8 after every three (`[Em:6]` is Em • •  • • •), in `7/8:2+2+3` after two, two and three. Beats are counted in the unit of the time signature, in 6/8 in eighths. Long or uneven lengths such as `[G:16]` or `[G:1.5]` appear as a small number |
| `[(G)]` | Optional chord, shown in brackets |
| `[*Coda]` | A note in the chord row; never transposed |
| `[N.C.]` `[%]` `[\|]` `[x]` | Markers for no chord, repeat, bar line and the like; never transposed |
| `{meta: notation german}` | The song is written in German notation (`H`, `B`, `Fis`, `Es`) |

A line with only chords, for example `[|] [F:4] [|] [C:2] [Am:2] [|]`, is a chord line for intros and
interludes; in the chart it reads `| F • • • | C • Am • |`.
To write the brackets as characters, put a backslash before them: `\[`.

## Sections

Every part of the song is a section between a start and an end:

```
{start_of_verse}
…
{end_of_verse}
```

The kinds: `intro`, `verse`, `prechorus`, `chorus`, `bridge`, `interlude`, `instrumental`, `outro`,
`tag`, `vamp`. Each has its own name in the chart (Verse 1, Chorus …, translated into the reader's
language) and can have its own look in your [style](Display-and-styles#your-own-style).

| You write | It means |
| --- | --- |
| `{start_of_verse: Verse 3}` | A section with the label "Verse 3" (as in ChordPro) |
| `{start_of_verse id=V1 label="Strophe 1"}` | A section with its own id and label |
| `energy=1` … `energy=5` | How strong the section is played, for example `energy=2` quiet, `energy=5` full band; shown as five small bars after the section name |
| `{chorus}` | Repeat the last chorus here |
| `{comment: Quiet}` | A comment shown in the chart |
| `{comment: Isaiah 53:5` … `}` | A comment over several lines, see below |
| `# just for me` | A note in the source only: lines starting with `#` never show in the chart. A new song explains itself this way |

**Comments over several lines.** A Bible verse to read out or a longer announcement rarely fits on one
line. Then just put the `}` at the end of the last line:

```
{comment: Isaiah 53:5
But he was wounded for our transgressions,
he was bruised for our iniquities.}
```

In the chart the lines show as you break them. This works with every comment, also `{comment_italic: …}`,
`{comment_box: …}` and for one instrument (`{comment-drums: …}`). Square brackets inside are text, not
chords. The comment has to end before the next empty line; without its `}` the editor points it out,
and the first line stays a line of the song as before. Other chord apps get one comment per line in the
ChordPro export. For longer spoken parts between the songs, sets have their own
[text pages](Sets).

**Ids.** Every section has a short id, which the song map and the song order use. When you leave it out,
Cantional assigns it: verses `V1`, `V2` …, the chorus `C`, the pre-chorus `PC`, the bridge `B`, the intro
`I`, the outro `O`, interludes `IL`, instrumentals `INS`, tags `T`, vamps `VA`. When a song has two
choruses, they become `C1` and `C2`. A number in the label is used: "Verse 3" becomes `V3`.

## Song order

```
{flow: I V1 C V2 C B*2 C}
{flow-short: V1 C B C}
```

- `{flow: …}` is the usual order in which the song is played. The parts are written out in that order,
  so nobody has to jump back.
- `*2` repeats a part. `×2`, `(2x)` and `x2` work too.
- `{flow-short: …}` is a named alternative ("short"). Any name works after the dash, for example
  `{flow-communion: …}`. Musicians choose it under **Display → Order**.
- Parts can also be named by their label: `{flow: Intro Verse 1 Chorus Verse 2 Chorus}`.
- A [set](Sets#order) can set its own order for one service without changing the song.

## Translations

A section with a language after the dash is the translation of the section with the same id:

```
{start_of_verse id=V1}
[C]Stille Nacht, heilige Nacht!
{end_of_verse}

{start_of_verse-en id=V1}
[C]Silent night, holy night!
{end_of_verse-en}
```

Under **Display → Language** each musician chooses the original, the translation, or both (see
[Display and styles](Display-and-styles#language)). Other ChordPro programs simply ignore the
translations.

## For the band

| You write | It means |
| --- | --- |
| `{cue-drums: only hi-hat}` | A cue for one instrument: `drums`, `bass`, `guitar`, `keys`, `vocals`, `tech` |
| `{cue-drums+bass: come in}` | A cue for several instruments, joined with `+`. It reads "Drums and Bass come in", and each of them sees it |
| `{cue: everyone out}` | A cue for everybody |
| `{voice: women}` … `{voice}` | Who sings the following lines, until `{voice}` |
| `{dynamics: mf < ff band builds up}` | How loud to play from here on, getting louder or softer, with a note; see [Dynamics](#dynamics) |

Musicians choose under **Display → Instrument cues** whose cues they see; cues for `band`
(`{cue-band: …}`) are for everybody, and `piano` and `keyboard` belong to the keys. How strong a whole section is
played is set with `energy=` at its start (see [Sections](#sections)).

### Dynamics

`{dynamics: …}` starts with a marking from `ppp` (very soft) through `p`, `mp`, `mf`, `f` to `fff` (very
loud). The chart shows it in italics like in sheet music, with small bars that grow with the volume.
Getting louder or softer comes next: `<` (or `cresc.`) and `>` (or `dim.`, `decresc.`), optionally
followed by the target, for example `p < f`. That is drawn as a hairpin. Everything after it is a note
in words: `{dynamics: f > p only voice and piano}`. You may also leave out the marking:
`{dynamics: cresc. towards the chorus}`.

![Hints in a song: dynamics with bars and a hairpin, a comment, who sings and a cue for the drums](images/en/song-hints.webp)

## Coming from other apps

- **ChordPro** files work as they are; `{c: …}`, `{soc}`/`{eoc}` and the other short forms are
  understood.
- **SongSelect:** section names written as comments (`{comment: Verse 1}`) become sections, and the
  footer with CCLI number, writers and copyright becomes the song's details.
- **Chords above the lyrics:** a line that consists only of chords is placed into the lyric line below
  it, by column. See [Importing songs](Importing-songs#paste-text).

When you export a song **as ChordPro** (see [Printing and exporting](Printing-and-exporting)), Cantional
writes plain ChordPro that other programs read.

The complete technical description is in
[spec/canti.md](https://github.com/DevEmperor/Cantional/blob/main/spec/canti.md) (CC BY 4.0). Up to
Cantional 0.25 the format was called Cantio; older songs with `{cantio: 1}` in their first line get
`{canti: 1}` by themselves the first time they are opened.
