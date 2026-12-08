*English: [Importing songs](Importing-songs)*

Öffne **Lieder**, wähle die Bibliothek, in die die Lieder sollen (zum Beispiel dein Team; bei **Alle**
landen sie in deiner persönlichen Bibliothek), und drück **Importieren** – auf dem Handy der Knopf mit
dem Pfeil nach oben. Das Fenster **Lieder importieren** nimmt Dateien, eine Suche in CCLI SongSelect und
eingefügten Text an.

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

Die Datei bleibt so, wie sie importiert wurde, beim Lied gespeichert. Geht eine Bearbeitung schief, holt
**Mehr → Versionsverlauf → Importierte Originalfassung wiederherstellen** sie zurück (siehe
[Lieder bearbeiten](Lieder-bearbeiten#versionen)).

## CCLI SongSelect

Hat eure Gemeinde eine CCLI-Lizenz, kannst du Lieder direkt aus SongSelect übernehmen:

1. Gib Titel, Autor oder CCLI-Nummer in **Lied in SongSelect suchen** ein und drück **In SongSelect
   suchen**. SongSelect öffnet sich in einem neuen Tab mit deiner Suche.
2. Melde dich dort an, öffne das Lied und lade es als **ChordPro** herunter.
3. Wechsle zurück zu Cantional. Das Importfenster ist noch offen und zeigt jetzt *„Heruntergeladene
   ChordPro-Datei hier ablegen oder auswählen“*. Zieh die Datei hinein oder wähle sie aus.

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
