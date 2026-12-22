*English: [Editing songs](Editing-songs)*

Lieder sind in Cantional einfacher Text im [Canti-Format](Das-Canti-Format), einer Erweiterung von
ChordPro. Du schreibst den Text mit den Akkorden in eckigen Klammern, und die Vorschau zeigt schon beim
Tippen das fertige Liedblatt.

Änderungen im Editor gelten für **alle**, die das Lied haben. Was nur für dich ist – Tonart, Capo,
Schriftgröße, Notizen –, stellst du im Lied selbst ein, nicht hier.

## Den Editor öffnen

Öffne ein Lied und tippe in seiner Leiste auf **Bearbeiten**. Den Knopf gibt es nur, wenn du in dieser
Bibliothek Lieder ändern darfst: in deiner persönlichen Bibliothek immer, in einem Team mit der Rolle
Bearbeiter, Planer, Admin oder Besitzer (siehe [Teams und Rollen](Teams-und-Rollen#rollen)).
**Neues Lied** unter [Lieder](Lieder) öffnet den Editor mit einem kleinen Beispiel-Lied: Intro, zwei
Strophen, Refrain und Ablauf, schon richtig geschrieben. Zeilen, die mit `#` beginnen, erklären jeweils den
Teil darunter, zum Beispiel *„# Der Akkord steht in eckigen Klammern direkt vor der Silbe“*. Solche Zeilen
erscheinen nie im Liedblatt; lösch sie, sobald du sie nicht mehr brauchst. Eigene Notizen im Quelltext
kannst du auf dieselbe Weise schreiben.

<p align="center">
  <img src="images/de/editor.webp" width="760" alt="Der Editor am Computer: links der Quelltext von Großer Gott, wir loben dich mit farbigen Anweisungen, rechts das fertige Liedblatt">
</p>

## Schreiben

- Tippe den Liedtext und setze jeden Akkord in eckigen Klammern direkt vor die Silbe, zu der er gehört:
  `[G]Lobe den [D]Herren`. Cantional setzt ihn über diese Silbe.
- Klammern schließen sich selbst, wie in einem Code-Editor: `[` ergibt `[]` mit dem Cursor dazwischen,
  bereit für den Akkord, `{` ergibt `{}`. Tippst du die schließende Klammer trotzdem, springt der Cursor
  nur über die vorhandene. Die Rücktaste zwischen einer leeren Klammer löscht beide, und markierter Text
  bekommt die Klammern drumherum.
- **Abschnitt einfügen** setzt Anfang und Ende eines Abschnitts (Strophe, Refrain, Bridge …) an die
  Stelle des Cursors. Einen Anfang selbst zu tippen geht auch: Sobald du ihn mit `}` schließt oder am
  Ende der Zeile **Enter** drückst, zum Beispiel nach `{start_of_chorus: Refrain}`, erscheint darunter das
  passende `{end_of_chorus}`, und der Cursor wartet in der leeren Zeile dazwischen, wie ein HTML-Editor
  ein Tag schließt. Hat der Abschnitt weiter unten schon sein Ende, macht Enter nur eine neue Zeile.
- Die Knöpfe daneben sind die **Akkorde der Tonart**: Tippe einen an, und er wird an der Cursorstelle
  eingefügt, zum Beispiel `[Em]`.
- **− Transponieren +** verschiebt jeden Akkord im Quelltext des Liedes um einen Halbton und ändert die
  Tonart des Liedes, und zwar für alle. Willst du nur für dich in einer anderen Tonart spielen, nimm
  stattdessen [Tonart und Capo](Tonart-und-Capo).
- **Format-Hilfe** öffnet die Kurzreferenz: jede Art von Zeile mit einem Beispiel und dem, was sie
  bewirkt, eingefärbt wie im Editor. **+** fügt das Beispiel an der Cursorposition ein; an die Stelle von
  … kommt dein eigener Text. *Ausführlich in der Anleitung* öffnet [Das Canti-Format](Das-Canti-Format).

<p align="center">
  <img src="images/de/editor-reference.webp" width="760" alt="Das Fenster „Kurzreferenz Canti-Format“ über dem Editor: Beispiele wie {tempo: 80} oder [C:2] [Am:2] [F:4] mit Erklärung und je einem Plus-Knopf">
</p>

Am Computer und auf Tablets, auch hochkant, stehen Text und Vorschau nebeneinander. Auf dem Handy
wechselst du links in der Werkzeugzeile zwischen **Text** und **Vorschau**. Die übrigen Werkzeuge stehen
dort in einer Zeile daneben, die du seitlich wischst: Abschnitt einfügen, die Akkorde der Tonart,
Transponieren und die Format-Hilfe.

<p align="center">
  <img src="images/de/editor-phone.webp" width="300" alt="Der Editor auf dem Handy: eine Werkzeugzeile mit dem Schalter Text und Vorschau und den Werkzeugen daneben, darunter der Text von Stille Nacht mit seiner englischen Übersetzung">
</p>

## Speichern

Einen Knopf zum Speichern gibt es nicht. Cantional speichert auf deinem Gerät, während du tippst, damit
nichts verloren geht, und die Leiste zeigt **Noch nicht geteilt**. Die anderen bekommen deine Änderung
erst, wenn du auf **Fertig** tippst (oder den Editor mit **‹** verlässt): alles auf einmal, mit einem
einzigen Hinweis wie *„Anna hat geändert: Ablauf“* und einem Eintrag im [Versionsverlauf](#versionen),
statt bei jeder Tipp-Pause. Ein neues Lied oder eine neue Fassung erscheint bei den anderen ebenfalls erst mit
**Fertig**, dann gleich mit seinem Titel. Bist du offline, wartet die Änderung auf dem Gerät und wird
gesendet, sobald du wieder online bist.

Mit der Tastatur geht beides schneller: **Strg+S** (Mac: ⌘S) teilt deine Änderungen sofort und lässt den
Editor offen, **Strg+Enter** ist **Fertig** (siehe [Tastatur](Tastatur)).

Bearbeitet jemand anderes dasselbe Lied zur gleichen Zeit, führt Cantional beide Änderungen Zeile für
Zeile zusammen und meldet *„Gleichzeitige Änderungen wurden zusammengeführt.“* Nur wenn ihr beide genau
dieselbe Zeile geändert habt, kann eine der beiden Änderungen gewinnen; die andere steht trotzdem im
[Versionsverlauf](#versionen).

## Hinweise im Editor

Über dem Text weist Cantional mit der Zeilennummer auf Probleme hin, zum Beispiel
*„Unbekannter Akkord „Hx““*, *„Abschnitt am Dateiende nicht geschlossen“*,
*„Ablauf nennt unbekannten Abschnitt „B2““*, *„Keine Tonart“*. Das Lied funktioniert trotzdem; die
Hinweise helfen dir zu finden, was im Text nicht stimmt.

## Ein Lied, mehrere Bibliotheken

Dasselbe Lied kann in deiner persönlichen Bibliothek und in einem oder mehreren Teams sein. Es bleibt
trotzdem ein einziges Lied: Änderst du es in einer Bibliothek, kommt die Änderung in jeder anderen
Bibliothek an, in der du Lieder bearbeiten darfst, und damit in jedem Set, das es verwendet. Auch die
Änderung eines Teammitglieds kommt in deiner persönlichen Kopie an.

Der Editor sagt dir, wo das Lied sonst noch ist: *„Dieses Lied steht auch in Lobpreisteam. Änderungen
gelten überall. Eine eigene Fassung bekommst du mit „Neue Fassung“ unter „Mehr“.“*

Darfst du in einer dieser Bibliotheken keine Lieder ändern (zum Beispiel als Musiker in einem anderen
Team), behält diese Bibliothek die bisherige Fassung, bis jemand online ist, der dort bearbeiten darf.
Ihre Änderungen kommen trotzdem in deiner Kopie an. Auch das sagt dir der Editor.

So ein gemeinsames Lied entsteht, wenn du ein Lied aus deiner persönlichen Bibliothek oder einem anderen
Team zum Set eines Teams hinzufügst (siehe [Sets planen](Sets-planen#lieder-hinzufügen)): Das Team bekommt
das Lied selbst, damit alle dort es öffnen können.

## In eine andere Bibliothek verschieben

**⋯ Mehr → In andere Bibliothek verschieben** bringt ein Lied zum Beispiel aus deiner persönlichen
Bibliothek in ein Team. Wähle die Bibliothek und tippe auf **Verschieben**: Das Lied liegt dann dort und
nicht mehr in der bisherigen. Es bleibt dasselbe Lied: Sets, die es verwenden, finden es weiter, und deine
persönlichen Notizen und Capo-Einstellungen gelten weiter. Zur Auswahl stehen die Bibliotheken, in denen
du Lieder anlegen darfst; *schon dort* heißt, dass das Lied dort bereits liegt und nur hier entfernt wird.
Verschiebst du ein Lied aus einem Team heraus, sieht es dort niemand mehr, der nicht auch in der neuen
Bibliothek ist, auch nicht in den Sets des Teams. **Rückgängig** in der Meldung danach holt es zurück.

Löschst du ein Lied, das auch in einer anderen Bibliothek liegt, kommt nur die Kopie in den Papierkorb, die
du gerade geöffnet hast; das Fenster zum Löschen sagt dir, wo das Lied bleibt.

## Fassungen

Für einen anderen Gottesdienst ein anderes Arrangement, eine akustische Fassung oder eine für die Jugend:
**⋯ Mehr → Neue Fassung** fragt nach einem Namen (zum Beispiel *Akustisch*) und legt eine Kopie an, die
denselben Titel behält. Der Name steht im Text als eigene Zeile unter dem Titel, `{version: Akustisch}`,
und beim Titel: im Liedkopf, in der Liederliste, in der Planung eines Sets und im gedruckten Ablauf. Die neue
Fassung öffnet sich im Editor; ändere dort, was anders sein soll. Ab dann sind die Fassungen unabhängig
voneinander. Darfst du in der Bibliothek keine Lieder anlegen, landet die neue Fassung in deiner
persönlichen Bibliothek.

Den Namen einer Fassung änderst du im Editor in der Zeile `{version: …}`; das benennt sie nur um. Auch dem
ursprünglichen Lied kannst du so einen Namen geben, etwa `{version: Band}`. Fassungen erkennt Cantional am
gleichen Titel: Sie stehen in der Liederliste untereinander, und in einem Set wählst du bei jedem Eintrag,
welche Fassung gespielt wird (siehe [Sets planen](Sets-planen#lieder-hinzufügen)).

Brauchst du für einen Gottesdienst nur eine andere Tonart, einen anderen Ablauf oder eine Notiz, ist keine
eigene Fassung nötig: Das legst du im Set für diesen Eintrag fest, und das Lied bleibt eines.

## Versionen

**⋯ Mehr → Versionsverlauf** listet jede gespeicherte Fassung des Liedes mit Datum und Namen (dafür
brauchst du eine Internetverbindung). Tippe eine an, um sie anzusehen: Du siehst sie als Liedblatt, so
wie sie gespielt aussah, nicht als Quelltext. **Diese Fassung wiederherstellen** unten im Fenster kehrt
zu ihr zurück, **Zurück** führt wieder zur Liste. Wiederherstellen ist eine Änderung wie jede andere: Alle
bekommen sie, und die aktuelle Fassung bleibt im Verlauf.

Unter der Liste steht bei importierten Liedern **Importierte Originalfassung wiederherstellen**: Das holt
das Lied genau so zurück, wie es importiert wurde (siehe [Lieder importieren](Lieder-importieren)).

Ganz unten im Menü **Mehr** steht, wer das Lied zuletzt geändert hat und wann.

<p align="center">
  <img src="images/de/song-history.webp" width="760" alt="Das Fenster Versionsverlauf über dem Lied Großer Gott, wir loben dich">
</p>

## Zu einem Set hinzufügen

**⋯ Mehr → Zu einem Set hinzufügen** listet die Sets, die du bearbeiten darfst. Tippe eins an, und das
Lied kommt ans Ende. Siehe [Sets planen](Sets-planen).

## Löschen

**⋯ Mehr → Löschen** verschiebt das Lied in den Papierkorb seiner Bibliothek. Es verschwindet für alle im
Team und lässt sich 30 Tage lang unter **Lieder → Papierkorb** wiederherstellen (siehe
[Lieder](Lieder#papierkorb)). Sets, die das Lied verwenden, zeigen an seiner Stelle *„Lied nicht
gefunden“*, bis es wiederhergestellt ist.
