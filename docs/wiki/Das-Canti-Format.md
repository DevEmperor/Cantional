*English: [The Canti format](Canti-format)*

Jedes Lied in Cantional ist ein kurzer Text in **Canti**, einer offenen Erweiterung von
[ChordPro](https://www.chordpro.org). Jede ChordPro-Datei – auch der Download aus CCLI SongSelect – ist
schon gültiges Canti. Canti ergänzt, was Bands brauchen: Kennungen für Abschnitte, einen Ablauf,
Schläge, Übersetzungen, Dynamik und Hinweise für einzelne Instrumente. Du schreibst es im
[Editor](Lieder-bearbeiten); diese Seite erklärt jeden Teil mit Beispielen.

## Ein vollständiges Lied

```
{title: Großer Gott, wir loben dich}
{meta: author Ignaz Franz}
{key: F}
{tempo: 76}
{time: 4/4}

{flow: I V1 V2 V1}
{flow-kurz: V1 V2}

{start_of_intro}
[F:4] [C:4] [F:4]
{end_of_intro}

{start_of_verse id=V1 label="Strophe 1" energy=2}
{dynamics: p nur Klavier}
[F]Großer Gott, wir [C]loben [F]dich;
{cue-drums: nur Becken}
[F]Herr, wir [Bb]preisen [C]deine [F]Stärke.
{end_of_verse}

{start_of_verse-en id=V1}
[F]Holy God, we [C]praise Thy [F]name;
[F]Lord of [Bb]all, we [C]bow be[F]fore Thee!
{end_of_verse-en}
```

Zeilen in geschweiften Klammern `{…}` sind **Anweisungen**: Sie beschreiben das Lied und werden nicht als
Liedtext gedruckt. Alles andere ist Liedtext mit Akkorden. Eine Zeile, die mit `#` beginnt, ist ein
Kommentar für dich selbst und wird nicht angezeigt.

## Angaben zum Lied

| Du schreibst | Bedeutung |
| --- | --- |
| `{title: Lobe den Herren}` | Titel (Pflicht) |
| `{version: Akustisch}` | Name dieser Fassung, etwa für ein anderes Arrangement. Alle Fassungen eines Liedes behalten denselben Titel; der Name steht neben ihm (siehe [Fassungen](Lieder-bearbeiten#fassungen)) |
| `{subtitle: …}` | Untertitel |
| `{artist: …}` | Interpret |
| `{composer: …}` `{lyricist: …}` `{arranger: …}` | Wer die Musik und den Text geschrieben hat, wer es arrangiert hat |
| `{meta: author …}` | Ein Autor, dessen Rolle nicht bekannt ist (so führt SongSelect die Autoren auf) |
| `{meta: translator …}` | Wer den Text übersetzt hat |
| `{copyright: …}` `{year: 1779}` `{album: …}` | Copyright, Jahr, Album |
| `{key: G}` | Die Originaltonart. Nötig zum Transponieren; Moll-Tonarten als `Em` |
| `{tempo: 84}` | Tempo in Schlägen pro Minute, für das [Metronom](Metronom). `84 BPM` geht auch |
| `{time: 3/4}` | Taktart. `{time: 7/8:3+2+2}` legt auch die Betonung fest |
| `{capo: 2}` `{duration: 4:30}` | Capo des Original-Akkordblatts, Länge |
| `{ccli: 22025}` | CCLI-Liednummer |
| `{meta: language de}` | Sprache des Originaltexts |
| `{meta: scripture Ps 96,1-3}` | Bibelstelle (darf mehrmals vorkommen) |
| `{meta: theme Weihnachten, Lob}` `{meta: tag …}` | Themen und Schlagwörter, durch Kommas getrennt; auch die Suche findet sie |
| `{meta: range D4-E5}` | Tonumfang der Melodie |
| `{meta: link https://…}` | Link zu einer Aufnahme oder einem Notenblatt |

Die Angaben erscheinen unter dem Titel. Titel, Autoren, CCLI-Nummer, Schlagwörter und den Liedtext findet
die [Suche](Lieder#suchen).

## Akkorde

| Du schreibst | Bedeutung |
| --- | --- |
| `[G]Lobe den [D]Herren` | Ein Akkord vor der Silbe, zu der er gehört |
| `Den [G]Kö - [A] [D]nig` `an - [D/F#]be - [G]ten` | Silben, mit Bindestrich getrennt, bleiben ein Wort und brechen nicht um. Ist ein Akkord breiter als seine Silbe, steht der Strich mittig in der Lücke bis zur nächsten Silbe; ein Akkord zwischen den Silben (hier das A) steht über einem eigenen Strich. `Kö-[A]nig` ohne Leerzeichen geht genauso. Bei **Nur Text** steht das ganze Wort da (König, anbeten), auch `Hal - le - [D]lu - ja` wird Halleluja; ein Strich ohne Akkord daneben (`Herr - du`) und einer vor einem großen Buchstaben (`[G]Jesus-[A]Christus`) bleibt stehen |
| `und [A/E]Preis [E7] und [A]Ruhm` | Ein Akkord ohne eigene Silbe zwischen zwei Wörtern steht mittig in der Lücke |
| `[Em7]` `[Gsus4]` `[D/F#]` `[Cmaj7]` | Akkorde mit Zusatz und Basston, wie in ChordPro |
| `[G:4]` | Der Akkord dauert vier Schläge. Der Akkord selbst ist der erste Schlag, jeder weitere ein Punkt dahinter, mit Abstand wie ein eigener Akkord (G • • •; `[G:2]` ist G •), damit die Band mitzählen kann. Die Punkte stehen in Gruppen wie die Schläge der [Taktart](#angaben-zum-lied), mit dem Akkord als erstem Schlag: in 4/4 beginnt nach vier Schlägen eine neue Gruppe (`[G:8]` ist G • • •  • • • •), in 6/8 nach je drei (`[Em:6]` ist Em • •  • • •), in `7/8:2+2+3` nach zwei, zwei und drei. Gezählt wird in der Einheit der Taktart, in 6/8 also in Achteln. Lange oder krumme Längen wie `[G:16]` oder `[G:1.5]` erscheinen als kleine Zahl |
| `[(G)]` | Optionaler Akkord, in Klammern angezeigt |
| `[*Coda]` | Eine Notiz in der Akkordzeile; wird nie transponiert |
| `[N.C.]` `[%]` `[\|]` `[x]` | Zeichen für „kein Akkord“, Wiederholung, Taktstrich und Ähnliches; werden nie transponiert |
| `{meta: notation german}` | Das Lied ist in deutscher Schreibweise notiert (`H`, `B`, `Fis`, `Es`) |

Eine Zeile nur aus Akkorden, zum Beispiel `[|] [F:4] [|] [C:2] [Am:2] [|]`, ist eine Akkordzeile für Intros
und Zwischenspiele; im Liedblatt steht dann `| F • • • | C • Am • |`. Willst du die Klammern als Zeichen schreiben, setz einen Backslash davor: `\[`.

## Abschnitte

Jeder Teil des Liedes ist ein Abschnitt zwischen einem Anfang und einem Ende:

```
{start_of_verse}
…
{end_of_verse}
```

Die Arten, in Klammern ihr Name im Liedblatt: `intro` (Intro), `verse` (Strophe), `prechorus`
(Pre-Chorus), `chorus` (Refrain), `bridge` (Bridge), `interlude` (Zwischenspiel), `instrumental`
(Instrumental), `outro` (Schluss), `tag` (Tag), `vamp` (Vamp). Im Liedblatt steht der Name (Strophe 1,
Refrain …) jeweils in der Sprache, in der man Cantional gerade nutzt. Jede Art kann in deinem
[Stil](Darstellung-und-Stile#eigener-stil) ihr eigenes Aussehen haben.

| Du schreibst | Bedeutung |
| --- | --- |
| `{start_of_verse: Strophe 3}` | Ein Abschnitt mit der Beschriftung „Strophe 3“ (wie in ChordPro) |
| `{start_of_verse id=V1 label="Strophe 1"}` | Ein Abschnitt mit eigener Kennung und Beschriftung |
| `energy=1` … `energy=5` | Wie kräftig der Abschnitt gespielt wird, zum Beispiel `energy=2` leise, `energy=5` volle Band; erscheint als fünf kleine Balken hinter dem Abschnittsnamen |
| `{chorus}` | Hier den letzten Refrain wiederholen |
| `{comment: Leise}` | Ein Kommentar, der im Liedblatt erscheint |
| `{comment: Jesaja 53,5` … `}` | Ein Kommentar über mehrere Zeilen, siehe unten |
| `# nur für mich` | Eine Notiz nur im Quelltext: Zeilen, die mit `#` beginnen, erscheinen nie im Liedblatt. Ein neues Lied erklärt sich so selbst |

**Kommentare über mehrere Zeilen.** Ein Bibelvers zum Vorlesen oder eine längere Ansage passt selten in
eine Zeile. Schreib die `}` dann einfach ans Ende der letzten Zeile:

```
{comment: Jesaja 53,5
Aber er ist um unsrer Missetat willen verwundet
und um unsrer Sünde willen zerschlagen.}
```

Im Liedblatt stehen die Zeilen so, wie du sie umbrichst. Das geht mit jedem Kommentar, auch mit
`{comment_italic: …}`, `{comment_box: …}` und für ein Instrument (`{comment-drums: …}`). Eckige Klammern
darin sind Text, keine Akkorde. Der Kommentar muss vor der nächsten Leerzeile enden; fehlt die `}`, weist
der Editor darauf hin, und die erste Zeile steht wie bisher als Liedzeile da. Andere Akkord-Apps bekommen
beim ChordPro-Export einen Kommentar je Zeile. Für längere gesprochene Teile zwischen den Liedern gibt es
eigene [Textseiten](Sets-planen) im Set.

**Kennungen.** Jeder Abschnitt hat eine kurze Kennung, die die Ablaufkarte und der Ablauf verwenden.
Lässt du sie weg, vergibt Cantional sie selbst: Strophen `V1`, `V2` …, der Refrain `C`, der Pre-Chorus
`PC`, die Bridge `B`, das Intro `I`, der Schluss `O`, Zwischenspiele `IL`, Instrumentalteile `INS`, Tags
`T`, Vamps `VA`. Hat ein Lied zwei Refrains, heißen sie `C1` und `C2`. Eine Zahl in der Beschriftung wird
übernommen: Aus „Strophe 3“ wird `V3`. In der Ablaufkarte zeigt Cantional auf Deutsch dafür die Kürzel
`S3`, `R`, `Z` …, ohne dass sich an den Kennungen etwas ändert.

## Ablauf

```
{flow: I V1 C V2 C B*2 C}
{flow-kurz: V1 C B C}
```

- `{flow: …}` ist der übliche Ablauf, in dem das Lied gespielt wird. Die Teile stehen dann in dieser
  Reihenfolge ausgeschrieben da, sodass niemand zurückspringen muss.
- `*2` wiederholt einen Teil. `×2`, `(2x)` und `x2` gehen auch.
- `{flow-kurz: …}` ist eine benannte Alternative („kurz“). Nach dem Bindestrich geht jeder Name, zum
  Beispiel `{flow-abendmahl: …}`. Musiker wählen sie unter **Darstellung → Ablauf**.
- Teile lassen sich auch mit ihrer Beschriftung nennen: `{flow: Intro Strophe 1 Refrain Strophe 2 Refrain}`.
- Die deutschen Kürzel der Ablaufkarte gehen ebenfalls: `{flow: I S1 R S2 R B R*2}` – S für Strophe,
  R für Refrain, Z für Zwischenspiel.
- Ein [Set](Sets-planen#ablauf) kann für einen Gottesdienst einen eigenen Ablauf festlegen, ohne das Lied
  zu ändern.

## Übersetzungen

Ein Abschnitt mit einer Sprache nach dem Bindestrich ist die Übersetzung des Abschnitts mit derselben
Kennung:

```
{start_of_verse id=V1}
[C]Stille Nacht, heilige Nacht!
{end_of_verse}

{start_of_verse-en id=V1}
[C]Silent night, holy night!
{end_of_verse-en}
```

Unter **Darstellung → Sprache** wählt jeder Musiker das Original, die Übersetzung oder beides (siehe
[Darstellung und Stile](Darstellung-und-Stile#sprache)). Andere ChordPro-Programme lassen die
Übersetzungen einfach weg.

## Für die Band

| Du schreibst | Bedeutung |
| --- | --- |
| `{cue-drums: nur Hi-Hat}` | Ein Hinweis für ein Instrument: `drums` (Schlagzeug), `bass` (Bass), `guitar` (Gitarre), `keys` (Keys), `vocals` (Gesang), `tech` (Technik) |
| `{cue-drums+bass: Einstieg}` | Ein Hinweis für mehrere Instrumente, mit `+` verbunden. Er erscheint als „Schlagzeug und Bass Einstieg“ und jedes davon sieht ihn |
| `{cue: alle aus}` | Ein Hinweis für alle |
| `{voice: Frauen}` … `{voice}` | Wer die folgenden Zeilen singt, bis `{voice}` |
| `{dynamics: mf < ff Band baut auf}` | Wie laut ab hier gespielt wird, lauter oder leiser werden, mit Hinweis; siehe [Dynamik](#dynamik) |

Unter **Darstellung → Hinweise für Instrumente** wählt jeder Musiker, wessen Hinweise er sieht; Hinweise
mit `band` (`{cue-band: …}`) sieht jeder, und `piano` und `keyboard` gehören zu den Keys. Wie kräftig
ein ganzer Abschnitt gespielt wird, legt `energy=` an seinem Anfang fest (siehe [Abschnitte](#abschnitte)).

### Dynamik

`{dynamics: …}` beginnt mit einer Angabe von `ppp` (sehr leise) über `p`, `mp`, `mf`, `f` bis `fff`
(sehr laut). Das Liedblatt zeigt sie kursiv wie in Noten, mit kleinen Balken, die mit der Lautstärke
wachsen. Danach kann ein Lauter- oder Leiserwerden folgen: `<` (oder `cresc.`) und `>` (oder `dim.`,
`decresc.`), wahlweise mit Ziel, zum Beispiel `p < f`. Das wird als Gabel gezeichnet. Alles dahinter
ist ein Hinweis in Worten: `{dynamics: f > p nur Gesang und Klavier}`. Die Angabe darf auch fehlen:
`{dynamics: cresc. bis zum Refrain}`.

![Hinweise in einem Lied: Dynamik mit Balken und Gabel, ein Kommentar, wer singt, und ein Hinweis fürs Schlagzeug](images/de/song-hints.webp)

## Aus anderen Programmen

- **ChordPro**-Dateien funktionieren, wie sie sind; `{c: …}`, `{soc}`/`{eoc}` und die anderen Kurzformen
  werden verstanden.
- **SongSelect:** Abschnittsnamen, die als Kommentare geschrieben sind (`{comment: Verse 1}`), werden zu
  Abschnitten, und der Fußtext mit CCLI-Nummer, Autoren und Copyright wird zu den Angaben des Liedes.
- **Akkorde über dem Text:** Eine Zeile, die nur aus Akkorden besteht, wird spaltengenau in die Textzeile
  darunter eingefügt. Siehe [Lieder importieren](Lieder-importieren#text-einfügen).

Exportierst du ein Lied **als ChordPro** (siehe [Drucken und exportieren](Drucken-und-exportieren)),
schreibt Cantional reines ChordPro, das andere Programme lesen können.

Die vollständige technische Beschreibung steht in
[spec/canti.md](https://github.com/DevEmperor/Cantional/blob/main/spec/canti.md) (CC BY 4.0). Bis
Cantional 0.25 hieß das Format Cantio; ältere Lieder mit `{cantio: 1}` in der ersten Zeile bekommen beim
ersten Öffnen von selbst `{canti: 1}`.
