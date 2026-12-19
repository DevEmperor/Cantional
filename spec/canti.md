# Canti – a chart format for worship teams

Version 0.1 (draft) · Licence: CC BY 4.0

Canti is a plain-text format for songs with chords. It is a **superset of ChordPro 6**: every valid ChordPro file is a valid Canti file, including the ChordPro export of CCLI SongSelect. Canti adds what bands need on stage and in planning: a song order (flow) separate from the sections, stable section ids, beats, translations, instrument cues and a fixed metadata vocabulary.

Up to Cantional 0.25 the format was called Cantio. The reference implementation is [`packages/canti`](../packages/canti) (TypeScript, MIT). Examples are in [`examples/`](examples).

## 1. Principles

1. **Superset.** Everything ChordPro 6 defines keeps its meaning.
2. **Way back.** A Canti file can always be written as plain ChordPro; extensions become `x_` directives or comments.
3. **Hand-writable.** The text is the source of truth. Programs work on a parsed tree derived from it.
4. **Stable anchors.** Sections have ids, so annotations, reading positions and change notices survive edits.
5. **Content, not looks.** A song says what an element is. How it looks is decided by the reader's style profile.

## 2. File

- UTF-8, any line ending. Extension `.canti`; `.cho`/`.chordpro` are read as well, and so is `.cantio` from before the rename.
- `{canti: 1}` marks a Canti file and its version. It is optional; files without it are read the same way. The earlier `{cantio: 1}` means the same; readers that may change a song should write it as `{canti: 1}`.
- Lines starting with `#` are source comments and are not shown.

## 3. Directives

A directive is a line `{name}` or `{name: value}`. ChordPro also allows `{name value}`.

**Selectors.** A directive may end in `-selector`: `{comment-guitar: …}`. A selector of two or three lowercase letters (optionally with a region, `pt-br`) that is not an instrument name is a **language**; anything else is an instrument or user, as in ChordPro. Several instruments are joined with `+` (Canti): `{cue-drums+bass: …}` applies to each of them.

**Comments over several lines (Canti).** A comment (`comment`, `comment_italic`, `comment_box`, `highlight` and their short names, also with a selector) whose line does not end in `}` goes on in the next lines, up to the line that ends in `}`. Its text keeps these line breaks; each line is trimmed. An empty line or a line that starts with `{` before the `}` ends the search: the first line is then read as if the comment went on nowhere (as in ChordPro), and readers should warn. Lines inside the comment are its text, never lyrics or chords. Written as one `{comment: …}` per line in plain ChordPro.

```
{comment: Jesaja 53,5
Aber er ist um unsrer Missetat willen verwundet
und um unsrer Sünde willen zerschlagen.}
```

**Attributes.** Section starts may carry `key="value"` attributes: `{start_of_verse id=V1 label="Strophe 1" energy=2}`. Values without spaces need no quotes. `{start_of_verse: Label}` (ChordPro) is the same as `label="Label"`.

## 4. Metadata

| Directive | Meaning |
|---|---|
| `title`, `subtitle`, `sorttitle` | as ChordPro |
| `version` | Canti: the name of this version of the song (`{version: Acoustic}`), for another arrangement or occasion. Versions of a song keep the same title; readers show the name beside it and may treat songs with the same title as versions of one song. Written as `{meta: version …}` in plain ChordPro |
| `artist` | performer |
| `composer`, `lyricist`, `arranger` | as ChordPro |
| `copyright`, `album`, `year` | as ChordPro |
| `key`, `time`, `tempo`, `duration`, `capo` | as ChordPro |
| `ccli` | CCLI song number |
| `ccli_license` | CCLI licence number shown on the source file |

Further fields use the ChordPro form `{meta: name value}`:

| Name | Meaning |
|---|---|
| `author` | writer whose role is unknown (SongSelect lists writers this way) |
| `translator` | translator of the lyrics |
| `language` | language of the original lyrics (BCP 47, e.g. `de`) |
| `notation` | `german` when chord roots are written H (= B) and B (= B♭) |
| `scripture` | Bible reference, e.g. `Ps 96,1-3` (repeatable) |
| `theme`, `tag` | comma-separated themes and tags |
| `range` | melody range, e.g. `D4-E5` |
| `link` | URL of a recording or sheet source (repeatable) |

## 5. Sections

### 5.1 Types

Sections are written as environments `{start_of_X}` … `{end_of_X}`. Known types:

`intro`, `verse`, `prechorus`, `chorus`, `bridge`, `interlude`, `instrumental`, `outro`, `tag`, `vamp` and the ChordPro verbatim types `tab`, `grid`, `abc`, `ly`, `svg`, `textblock`. Other names are allowed and are treated as generic sections.

ChordPro's `{chorus}` repeats the last chorus.

### 5.2 Ids

Every section has an id. It is either given (`id=V1`) or derived:

| Type | Prefix | Numbered |
|---|---|---|
| verse | `V` | always (`V1`, `V2`) |
| chorus | `C` | only if there are several |
| prechorus | `PC` | only if there are several |
| bridge | `B` | only if there are several |
| intro / outro | `I` / `O` | only if there are several |
| interlude / instrumental | `IL` / `INS` | only if there are several |
| tag / vamp | `T` / `VA` | only if there are several |
| other, unlabelled paragraph | `S` | always |

A number in the label is used for the id (`Verse 3` → `V3`); otherwise sections are counted by type.

### 5.3 Labels

A label is shown as written. A label that only names type and number (`Verse 2`, `Strophe 2`, `Chorus`) may be shown in the reader's language.

### 5.4 Reading other dialects

- **SongSelect:** sections are written as `{comment: Verse 1}` followed by lines. A comment whose whole text is a section name starts a section; the section ends at the next blank line. The footer (`CCLI Song # …`, writers, `©`, terms, `CCLI License # …`) becomes `ccli`, `author`, `copyright` and `ccli_license`.
- **Plain label lines:** a line such as `Verse 1`, `Chorus:` or `[Bridge]` at the start of a paragraph is a section label.
- **Chords over lyrics:** a line that consists only of chords is merged into the lyric line below by column. A converter is part of the reference implementation.

## 6. Lyrics and chords

- `[G]` puts a chord before the following text. `[G:4]` adds the number of beats (Canti); the chord counts as the first beat, so readers may show `[G:4]` as G followed by three dots. Beats are counted in the unit of `{time}` (eighths in 6/8). Readers should group the dots like the beats of the time signature, starting with the chord: `[Em:6]` in 6/8 as Em • •  • • •, `[C:7]` in `7/8:2+2+3` as C •  • •  • • •, `[G:8]` in 4/4 as G • • •  • • • •.
- A hyphen between syllables, written ` - ` (or `-` right after a syllable that carries a chord), splits a word to place chords on its syllables: `Den [G]Kö - [A] [D]nig`. Readers should keep the syllables together as one word, set the hyphen in the middle of the gap to the next syllable when a chord is wider than its syllable, and give each chord standing between the syllables (`[A]` above) a hyphen of its own. A dash with no chord around it (`Herr - du`) is ordinary text. A chord with no syllable of its own between two words (`Preis [E7] und`) is best centred in the gap between them.
- Readers showing the words alone (for singers, for projecting) should show them as sung: syllables split with a hyphen joined into one word without it (`Den [G]Kö - [A] [D]nig` → Den König), also the further syllables of such a word split with a plain hyphen (`Hal - le - [D]lu - ja` → Halleluja), and one space between words, however much room the chords had. A hyphen before a capital (`[G]Jesus-[A]Christus`, `Herr - [G]Jesus`) begins a word of its own and stays, unless the whole word is in capitals.
- `[*Coda]` is an annotation: shown in the chord row, never transposed.
- `[N.C.]`, `[x]`, `[|]`, `[%]` are markers and are not transposed.
- Chord names follow ChordPro: root (`C`–`B` with `#`/`b`), quality (`m7`, `sus4`, `maj7`, `6/9` …), optional bass (`/F#`). Parentheses mark an optional chord: `[(G)]`.
- With `{meta: notation german}` roots are read in German notation (`H`, `B`, `Fis`, `Es`).
- `\[`, `\]`, `\{`, `\}` and `\\` write the characters literally.

## 7. Song order (flow)

```
{flow: I V1 C V2 C B*2 C}
{flow-short: V1 C B C}
```

- `{flow}` is the default order; `{flow-NAME}` defines a named alternative (the selector is the name).
- Items are section ids, separated by spaces or commas. `*2`, `×2`, `(2x)` or a following `x2` repeat an item.
- An item may also name a section by label (`Chorus`, `Verse 2`) or by an unambiguous prefix.
- A set (see 10) may define its own order for one occasion.

## 8. Translations

A section with a language selector is a translation of the section with the same id:

```
{start_of_verse id=V1}
Großer Gott, wir loben dich
{end_of_verse}

{start_of_verse-en id=V1}
Holy God, we praise Thy name
{end_of_verse-en}
```

ChordPro readers ignore sections whose selector does not apply, so translations do not disturb them.

## 9. Stage information

| Directive | Meaning |
|---|---|
| `{cue-drums: only hi-hat}` | cue for one instrument (`drums`, `bass`, `guitar`, `keys`, `vocals`, `tech` …); without selector for everybody |
| `{cue-drums+bass: come in}` | cue for several instruments; shown to each of them. `band` means everybody; `keyboard` and `piano` belong to `keys` |
| `{voice: women}` | who sings the following lines; `{voice}` ends it |
| `{dynamics: mf only piano}` | dynamics from here on (short `{dyn: …}`), see below |
| `{slide_break}` | slide change for projection |
| `energy=1…5` (section attribute) | how strongly a section is played, 1 (quiet) to 5 (full band); readers may show it as a level next to the label |
| `at=0:14` (section attribute) | position in a reference recording |

**Dynamics.** The value of `{dynamics: …}` is read from the left: an optional marking `ppp`, `pp`, `p`,
`mp`, `mf`, `f`, `ff`, `fff`; optionally a change – `<`, `cresc.` or `crescendo` for louder, `>`,
`decresc.`, `dim.` or `diminuendo` for softer – followed by an optional target marking; everything after
that is a note in words. Examples: `{dynamics: p}`, `{dynamics: mf only piano and voice}`,
`{dynamics: p < ff band builds up}`, `{dynamics: f > p}`, `{dynamics: cresc. towards the chorus}`.
Readers show markings in the usual italic style and may draw a change as a hairpin. ChordPro readers get
the value as an italic comment.

## 10. Related files

Canti keeps the song the same for everybody. Everything else lives beside it as JSON:

| File | Content |
|---|---|
| Set | title, date, items (song id, key, flow, notes), headings and notes |
| Personal layer | per song and person: capo, transposition, notation, simplified chords, text size, metronome tempo and time signature |
| Annotation layer | per song and library (personal or team): pen and highlighter strokes and text, each anchored to a word or chord (`section~occurrence~line~word`) with offsets in em, so they follow the text through any layout |
| Style profile | how each element looks: fonts, sizes, colours, backgrounds, columns |

Their schemas are defined by `packages/sync/src/protocol.ts` and `packages/render/src/profile.ts`.

## 11. Writing plain ChordPro

| Canti | ChordPro |
|---|---|
| `{canti: 1}` | dropped |
| `[G:4]` | `[G]` |
| section attributes | dropped, label kept |
| non-ChordPro section types | `{start_of_verse: Label}` |
| `{flow…}` | `{x_flow…}` |
| `{cue-X: …}` | `{comment_italic-X: …}` |
| `{voice: …}`, `{slide_break}` | `{x_voice: …}`, `{x_slide_break}` |
| `{dynamics: …}` | `{comment_italic: …}` |
| translations | kept (selectors are ChordPro) |

## 12. Conformance levels

- **A – Read:** ChordPro 6 and the SongSelect dialect.
- **B – Structure:** section ids, flows, metadata vocabulary, translations, voices, cues, dynamics.
- **C – Time:** beats, rhythm marks, timestamps.
- **D – Stage:** slide breaks, energy, MIDI (not yet specified).

The reference implementation covers A and B and parses the syntax of C and D.
