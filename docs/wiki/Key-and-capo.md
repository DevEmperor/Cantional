*Deutsch: [Tonart und Capo](Tonart-und-Capo)*

Tap **Key** in the bar of a song. The window **Key and capo** sets how the chords appear for you.
Everything here is personal: it changes nothing for the others and follows you to all your devices.

<img src="images/en/song-key.webp" width="300" align="right" alt="The window Key and capo: key with minus and plus, capo with Suggest, chord notation, simplified chords">

## Key

The first line shows the original key of the song. Choose another key from the list, or move it a
semitone at a time with **−** and **+**. All chords follow at once. If you transpose with **−**/**+**,
Cantional shows how far you are from the original, for example *"+2 semitones from the original"*.
**Original** brings the song back.

**In a set the set decides the key.** When the worship leader has set a *key for everyone* in the set,
the song opens in that key for the whole band, and the key can't be changed here. The window then says
*"The set uses the key G. You can still choose capo and notation."* See [Sets](Sets#key-for-everyone).

## Capo

Choose the fret of your capo. The chords then show the shapes you play while the band still hears the
song in its key, and the window says *"You play C shapes."*. The button in the bar shows the capo below
the key, for example *Capo 2*.

**Suggest** finds a capo position with easy open shapes for the current key.

<br clear="right">

## Chord notation

How chords are written, for this song only. The default is what you set under
**Settings → Music → Chord notation** (see [Settings](Settings-and-account)).

| Notation | Example in D major |
| --- | --- |
| Letters (C D E … B) | D G A Bm |
| German (H and B) | D G A Hm; the note B♭ is written B |
| Nashville numbers | 1 4 5 6m |
| Roman numerals (I IV V) | I IV V vi |
| Solfège (Do Re Mi) | Re Sol La Sim |

<table>
  <tr>
    <td align="center" width="50%"><img src="images/en/song-nashville.webp" width="300" alt="A song in Nashville numbers: 1, 4, 5, 57"><br><sub>Nashville numbers</sub></td>
    <td align="center" width="50%"><img src="images/en/song-german.webp" width="300" alt="A song in German notation with Hm instead of Bm"><br><sub>German notation (Hm instead of Bm)</sub></td>
  </tr>
</table>

Numbers and Roman numerals always count from the key the song is played in, so they stay the same when
the key changes. Under **Settings → Music → Show accidentals as ♯ and ♭** you choose between F♯ and F#.

## Simplified chords

**Simplified chords** shows only the basic chords, without extensions and bass notes: `Gsus4` becomes
`G`, `Cmaj7` becomes `C`, `D/F#` becomes `D`. Useful for beginners, for singers who play a little guitar
or for a quick sight-read.

## Where the key comes from

The original key is the `{key: …}` line of the song (see [The Cantio format](Cantio-format)). A song
without a key can't be transposed; the list then says *"No key given"*. Anyone who may edit the song can
add the key in the editor.
