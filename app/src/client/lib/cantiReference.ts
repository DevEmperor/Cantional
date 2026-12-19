// The Canti quick reference in the editor: what to write and what it does, with an example per line.
// The examples can be inserted at the cursor; "…" marks where the own text goes.

export interface RefItem {
  code: string;
  de: string;
  en: string;
}

export interface RefGroup {
  de: string;
  en: string;
  items: RefItem[];
}

export const CANTI_REFERENCE: RefGroup[] = [
  {
    de: 'Angaben zum Lied',
    en: 'Song details',
    items: [
      { code: '{title: Herr aller Zeit}', de: 'Titel des Liedes', en: 'Title of the song' },
      { code: '{version: Akustisch}', de: 'Name dieser Fassung, etwa für ein anderes Arrangement. Alle Fassungen behalten denselben Titel; eine neue legst du mit „Neue Fassung“ unter „Mehr“ an', en: 'Name of this version, for another arrangement, for example. All versions keep the same title; make a new one with “New version” under “More”' },
      { code: '{artist: …}', de: 'Interpret. Ebenso {composer: …}, {lyricist: …}, {copyright: …}', en: 'Performer. Likewise {composer: …}, {lyricist: …}, {copyright: …}' },
      { code: '{key: C}', de: 'Originaltonart, nötig zum Transponieren. Moll schreibst du als Am', en: 'Original key, needed for transposing. Write minor as Am' },
      { code: '{tempo: 80}', de: 'Tempo in Schlägen pro Minute, für das Metronom', en: 'Tempo in beats per minute, for the metronome' },
      { code: '{time: 3/4}', de: 'Taktart. {time: 7/8:2+2+3} legt auch die Betonung fest', en: 'Time signature. {time: 7/8:2+2+3} also sets the accents' },
      { code: '{ccli: 7191478}', de: 'CCLI-Liednummer', en: 'CCLI song number' },
      { code: '{meta: scripture Ps 96,1-3}', de: 'Bibelstelle. Ebenso {meta: theme …}, {meta: language de}', en: 'Bible reference. Likewise {meta: theme …}, {meta: language de}' },
    ],
  },
  {
    de: 'Akkorde',
    en: 'Chords',
    items: [
      { code: '[C]Wenn die [Am]Welt auch tobt', de: 'Akkord in eckigen Klammern direkt vor der Silbe, über der er steht', en: 'Chord in square brackets right before the syllable it stands above' },
      { code: 'Den [G]Kö - [A] [D]nig', de: 'Silben mit Bindestrich getrennt: Das Wort bleibt zusammen, der Strich steht mittig in der Lücke, ein Akkord zwischen den Silben bekommt seinen eigenen Strich. Bei „Nur Text“ steht das ganze Wort da (König), ohne Strich und ohne die Lücken für Akkorde', en: 'Syllables split with a hyphen: the word stays together, the hyphen stands in the middle of the gap, a chord between the syllables gets a hyphen of its own. With “Lyrics only” the whole word is shown (König), without the hyphen and the room left for chords' },
      { code: 'und [A/E]Preis [E7] und [A]Ruhm', de: 'Ein Akkord ohne eigene Silbe zwischen zwei Wörtern steht mittig in der Lücke', en: 'A chord with no syllable of its own between two words stands in the middle of the gap' },
      { code: '[C:2] [Am:2] [F:4]', de: 'Dauer in Schlägen. Der Akkord ist der erste Schlag, jeder weitere ein Punkt (C •, F • • •), zum Mitzählen. Die Punkte stehen in Gruppen wie die Schläge der Taktart, in 6/8 also Em • •  • • •', en: 'Length in beats. The chord is the first beat, every further one a dot (C •, F • • •), for counting. The dots are grouped like the beats of the time signature, so in 6/8 Em • •  • • •' },
      { code: '[|] [C] [Am] [|] [F] [G] [|]', de: 'Taktstriche in einer Akkordzeile (Intro, Zwischenspiel)', en: 'Bar lines in a chord line (intro, interlude)' },
      { code: '[(G)]', de: 'Optionaler Akkord, in Klammern angezeigt', en: 'Optional chord, shown in brackets' },
      { code: '[*Coda]', de: 'Hinweis in der Akkordzeile, wird nie transponiert', en: 'Note in the chord row, never transposed' },
      { code: '[N.C.] [%]', de: 'Kein Akkord, Wiederholung', en: 'No chord, repeat' },
      { code: '{meta: notation german}', de: 'Das Lied ist in deutscher Schreibweise notiert (H, B, Fis)', en: 'The song is written in German notation (H, B, Fis)' },
    ],
  },
  {
    de: 'Abschnitte',
    en: 'Sections',
    items: [
      { code: '{start_of_verse: Strophe 1}\n…\n{end_of_verse}', de: 'Eine Strophe. Ebenso intro, prechorus, chorus, bridge, interlude, instrumental, outro, tag, vamp', en: 'A verse. Likewise intro, prechorus, chorus, bridge, interlude, instrumental, outro, tag, vamp' },
      { code: '{start_of_chorus}\n…\n{end_of_chorus}', de: 'Der Refrain', en: 'The chorus' },
      { code: '{chorus}', de: 'Den letzten Refrain hier wiederholen', en: 'Repeat the last chorus here' },
      { code: '{start_of_verse id=V2 label="Strophe 2" energy=4}', de: 'Eigene Kennung, Beschriftung und Stärke (1 leise bis 5 volle Band, als Balken hinter dem Namen)', en: 'Own id, label and strength (1 quiet to 5 full band, shown as bars after the name)' },
      { code: '{comment: Leise beginnen}', de: 'Kommentar, im Liedblatt sichtbar', en: 'Comment, shown in the chart' },
      {
        code: '{comment: Jesaja 53,5\nAber er ist um unsrer Missetat willen verwundet\nund um unsrer Sünde willen zerschlagen.}',
        de: 'Ein Kommentar über mehrere Zeilen, etwa ein Bibelvers zum Vorlesen: Er endet mit der „}“ in einer späteren Zeile, vor der nächsten Leerzeile. Die Zeilen erscheinen so, wie du sie umbrichst',
        en: 'A comment over several lines, a Bible verse to read out, for example: it ends with the “}” on a later line, before the next empty line. The lines show as you break them',
      },
      { code: '# nur für mich', de: 'Kommentar nur im Quelltext, nicht im Liedblatt', en: 'Comment in the source only, not in the chart' },
    ],
  },
  {
    de: 'Ablauf',
    en: 'Song order',
    items: [
      { code: '{flow: I V1 C V2 C B C*2}', de: 'Der übliche Ablauf aus den Kennungen der Abschnitte, *2 wiederholt. Die deutschen Kürzel der Ablaufkarte gehen auch: {flow: I S1 R S2 R B R*2}', en: 'The usual order, from the ids of the sections, *2 repeats' },
      { code: '{flow-kurz: V1 C B C}', de: 'Ein benannter anderer Ablauf, wählbar in der Darstellung unter „Ablauf“', en: 'A named alternative order, chosen in Display under “Order”' },
    ],
  },
  {
    de: 'Übersetzungen',
    en: 'Translations',
    items: [
      { code: '{start_of_verse-en id=V1}\n…\n{end_of_verse-en}', de: 'Englische Übersetzung von Strophe V1, wählbar in der Darstellung unter „Sprache“', en: 'English translation of verse V1, chosen in Display under “Language”' },
    ],
  },
  {
    de: 'Für die Band',
    en: 'For the band',
    items: [
      { code: '{cue-drums: nur Becken}', de: 'Hinweis für ein Instrument: drums, bass, guitar, keys, vocals, tech. Ohne Instrument für alle: {cue: …}', en: 'Cue for one instrument: drums, bass, guitar, keys, vocals, tech. For everybody without one: {cue: …}' },
      { code: '{cue-drums+bass: Einstieg}', de: 'Hinweis für mehrere Instrumente, mit + verbunden; jedes davon sieht ihn', en: 'Cue for several instruments, joined with +; each of them sees it' },
      { code: '{voice: Frauen}', de: 'Wer die nächsten Zeilen singt, bis {voice}', en: 'Who sings the next lines, until {voice}' },
      { code: '{dynamics: p nur Klavier}', de: 'Dynamik ab hier: ppp bis fff mit kleinen Balken, dahinter ein Hinweis. Kurz {dyn: …}', en: 'Dynamics from here on: ppp to fff with small bars, then a note. Short {dyn: …}' },
      { code: '{dynamics: mf < ff Band baut auf}', de: 'Lauter werden (< oder cresc.) bis ff, als Gabel wie in Noten. Leiser mit > oder dim.', en: 'Getting louder (< or cresc.) up to ff, drawn as a hairpin. Softer with > or dim.' },
    ],
  },
];

/** Code split into pieces for colouring like the editor: directives, chords, comments, text. */
export function highlight(code: string): Array<{ kind: 'directive' | 'chord' | 'remark' | 'text'; text: string }> {
  if (code.startsWith('#')) return [{ kind: 'remark', text: code }];
  const out: Array<{ kind: 'directive' | 'chord' | 'remark' | 'text'; text: string }> = [];
  const re = /\{[^}]*\}|\[[^\]]*\]/g;
  let last = 0;
  for (const m of code.matchAll(re)) {
    if (m.index > last) out.push({ kind: 'text', text: code.slice(last, m.index) });
    out.push({ kind: m[0][0] === '{' ? 'directive' : 'chord', text: m[0] });
    last = m.index + m[0].length;
  }
  if (last < code.length) out.push({ kind: 'text', text: code.slice(last) });
  return out;
}
