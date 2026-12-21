*English: [Importing songs](Importing-songs)*

Öffne **Lieder**, wähle die Bibliothek, in die die Lieder sollen (zum Beispiel dein Team; bei **Alle**
landen sie in deiner persönlichen Bibliothek), und drück **Importieren** – auf dem Handy der Knopf mit
dem Pfeil nach oben. Das Fenster **Lieder importieren** nimmt Dateien (auch PDF-Akkordblätter und Fotos),
eine Suche in CCLI SongSelect und eingefügten Text an.

<p align="center">
  <img src="images/de/import.webp" width="760" alt="Das Fenster „Lieder importieren“: ein Feld zum Auswählen oder Hineinziehen von Dateien, die Suche in SongSelect und „Text einfügen“">
</p>

## Dateien

Tippe auf **Dateien wählen oder hierher ziehen** oder zieh Dateien von deinem Computer auf das Feld. Du
kannst viele Lieder auf einmal importieren. Cantional versteht:

| Datei | Typische Quelle |
| --- | --- |
| `.cho` `.chordpro` `.chopro` `.crd` `.pro` | ChordPro: CCLI SongSelect, SongbookPro, OnSong, andere Akkord-Apps |
| `.txt` | Text mit den Akkorden in einer eigenen Zeile über dem Liedtext, oder ChordPro als Text gespeichert |
| `.canti` `.cantio` | Aus Cantional exportierte Lieder (`.cantio`: von vor der Umbenennung des Formats) |
| `.onsong` | OnSong-Dateien |
| `.zip` | Ein Archiv mit Dateien der obigen Arten, zum Beispiel ein ganzes Liederbuch |
| `.pdf` | Akkordblätter: SongSelect („Chords“), PraiseCharts, Ultimate Guitar, aus Word, Pages oder LibreOffice (siehe [unten](#pdf-dateien-und-fotos)) |
| `.jpg` `.png` und andere Bilder | Fotos und Scans von Liedblättern |

Die Datei bleibt so, wie sie importiert wurde, beim Lied gespeichert. Geht eine Bearbeitung schief, holt
**Mehr → Versionsverlauf → Importierte Originalfassung wiederherstellen** sie zurück (siehe
[Lieder bearbeiten](Lieder-bearbeiten#versionen)).

## PDF-Dateien und Fotos

Ein Akkordblatt als PDF oder ein Foto davon wird zu einem richtigen Lied: Die Akkorde landen auf der
Silbe, über der sie stehen, Titel, Autoren, Tonart, Tempo und Taktart kommen in die Angaben, Überschriften
wie „Strophe 1“ oder „Chorus“ werden zu Abschnitten. Seitenzahlen, Logos und der wiederholte Titel oben
auf Folgeseiten fallen weg, Copyright und CCLI-Angaben wandern wie bei ChordPro in die Angaben des Liedes.
Alles wird auf deinem Gerät gelesen, nichts wird hochgeladen.

<p align="center">
  <img src="images/de/import-pdf-reading.webp" width="760" alt="Das Importfenster liest vier Dateien: oben „Wird gelesen“ mit dem Scan („Text wird erkannt … 36 %“) und zwei wartenden Dateien, darunter das fertige Lied aus der PDF">
</p>

- **PDF mit Text** (SongSelect, PraiseCharts, ein Textprogramm): kommt genau so an, wie es auf dem Blatt
  steht, meist in einem Augenblick. Auch zweispaltige Blätter werden in der richtigen Reihenfolge gelesen.
- **Scan oder Foto**: Hier liest eine Texterkennung das Bild. Das dauert ein paar Sekunden je Seite. Oben
  im Fenster siehst du für jede Datei, wie weit sie ist, und kannst mit **Lesen abbrechen** aufhören. Beim
  allerersten Bild lädt Cantional die Texterkennung einmal (etwa 9 MB), danach geht es auch ohne Internet.

Lieder aus einem Bild sind mit *„Aus einem Bild gelesen: bitte kurz ansehen“* markiert, dazu steht, wie
viele Wörter schwer zu lesen waren. **Ansehen** zeigt das Lied so, wie es in Cantional aussehen wird.
Zeilen und Akkorde stimmen fast immer, aber ein einzelner Buchstabe oder ein Akkord kann danebenliegen.

<p align="center">
  <img src="images/de/import-pdf.webp" width="760" alt="Gefundene Lieder: Rock of Ages dreimal, als PDF, als PDF-Scan und als Foto (die beiden letzten mit „Aus einem Bild gelesen“), darunter die Notendatei mit dem Hinweis „Notenblatt (Lead Sheet)“">
</p>

<p align="center">
  <img src="images/de/import-pdf-look.webp" width="760" alt="Ein Foto als Lied angesehen: Titel, Autoren, Tonart D, 84 BPM, 4/4 und die Strophe mit den Akkorden über den richtigen Silben">
</p>

So wird ein Foto gut:

- Gerade von oben fotografieren, das ganze Blatt im Bild, gleichmäßiges Licht ohne Schatten.
- Lieber nah genug, dass die Schrift scharf ist, als den halben Tisch mit im Bild.
- Ein leicht schiefes Foto ist kein Problem, es wird vor dem Lesen gerade gerichtet.

Auf sehr alten Geräten (iPads mit iPadOS 15) gehen PDFs mit Text, Fotos und Scans aber nicht: Cantional
sagt das gleich beim Lesen. Nimm dafür ein neueres Gerät, die Lieder sind danach überall da.

Nicht gelesen werden **Notenblätter** (Noten auf Notenlinien, bei SongSelect „Lead Sheet“ oder „Vocal
Sheet“): Cantional nennt sie mit dem Grund und lässt sie aus. Nimm von demselben Lied das Akkordblatt
(„Chords“). Findet Cantional auf einer Seite gar keinen Text, steht dort, was beim Fotografieren hilft.

## CCLI SongSelect

Hat eure Gemeinde eine CCLI-Lizenz, kannst du Lieder direkt aus SongSelect übernehmen:

1. Gib Titel, Autor oder CCLI-Nummer in **Lied in SongSelect suchen** ein und drück **In SongSelect
   suchen**. SongSelect öffnet sich in einem neuen Tab mit deiner Suche.
2. Melde dich dort an, öffne das Lied und lade es als **ChordPro** herunter. Bietet dein SongSelect-Abo
   kein ChordPro an, lade das Akkordblatt (**Chords**) als PDF herunter: Es kommt genauso gut an.
3. Wechsle zurück zu Cantional. Das Importfenster ist noch offen und zeigt jetzt *„Heruntergeladene
   Datei (ChordPro oder PDF) hier ablegen oder auswählen“*. Zieh die Datei hinein oder wähle sie aus.

Den Text, den SongSelect ans Ende der Datei setzt (Copyright, CCLI-Nummer), verschiebt Cantional
automatisch in die Angaben des Liedes. So erscheint er unter dem Titel und auf Ausdrucken statt im
Liedtext.

## Text einfügen

**Text einfügen** öffnet ein Feld für ein Lied, das du von einer Website, aus einer E-Mail oder aus einem
Dokument kopiert hast. Füge den Text ein und drück **Hinzufügen**. Beide Arten von Liedblättern
funktionieren:

- **ChordPro**, mit den Akkorden in eckigen Klammern: `[G]Amazing [C]grace`
- **Akkorde über dem Text**, wie in den meisten Liederbüchern und auf vielen Websites:

```
Doxology
Key - G | Tempo - 80 | Time - 4/4

Verse
G          D      Em       C   D
Praise God, from whom all blessings flow;
```

Die erste Zeile wird zum Titel. Angaben am Anfang wie `Tempo: 84`, `84 BPM`, `Time: 3/4`, `Key: G` (auch
auf Deutsch: `Tonart`, `Takt`) oder eine Zeile wie `Key - G | Tempo - 64 | Time - 3/4` werden zu Tonart,
Tempo und Taktart des Liedes. Überschriften wie „Strophe 1“, „Refrain“, „Kehrvers“, „Bridge“ oder auf
Englisch „Verse 1“ und „Chorus“ werden zu Abschnitten.

## Prüfen und importieren

<img src="images/de/import-paste.webp" width="760" alt="Oben im Importfenster die Liste „Gefundene Lieder“: das Lied Doxology, als Text erkannt und zum Import angehakt, darunter „Weitere hinzufügen“">

Sobald Cantional etwas gelesen hat, steht oben im Fenster die Liste **Gefundene Lieder**, jedes Lied mit
einem Kästchen zum Abhaken. Darunter, bei **Weitere hinzufügen**, kannst du noch mehr Dateien oder Texte
dazunehmen.

- Ein Etikett zeigt, welches Format erkannt wurde, daneben steht der Name der Datei.
- Hinweise nennen mit Zeilennummer, was Cantional raten musste oder nicht lesen konnte, zum Beispiel
  *„Unbekannter Akkord“* oder *„Abschnitt am Dateiende nicht geschlossen“*.
- *Gibt es schon in dieser Bibliothek* kennzeichnet Lieder, die es dort bereits gibt. Sie sind nicht
  angehakt, damit du sie nicht doppelt bekommst. Willst du eines trotzdem importieren, setz den Haken.

Nimm das Häkchen bei allem weg, was du nicht willst, und drück unten **1 Lied importieren** (oder wie
viele eben angehakt sind). Die Lieder stehen sofort in der Bibliothek und sind einen Moment später bei
deinem Team.

> **Tipp:** Schau dir ein importiertes Lied einmal im [Editor](Lieder-bearbeiten) an. Die Vorschau rechts
> zeigt sofort, wenn ein Akkord über dem falschen Wort gelandet ist.

## Urheberrecht

Texte und Akkorde der meisten Lobpreislieder sind urheberrechtlich geschützt. Eure Gemeinde braucht dafür
eine Lizenz, zum Beispiel von CCLI. Cantional behält jedes Lied in deiner persönlichen Bibliothek oder in
deinem Team; für niemanden sonst ist es sichtbar. Trag eure Lizenznummer unter **Team →
Team-Einstellungen → CCLI-Lizenznummer** ein, dann wird sie auf jede Seite gedruckt.
