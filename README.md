# Bibwandler

Literaturverzeichnis einfügen, `.bib`-Datei für Zotero, JabRef oder LaTeX herausbekommen.
**[Direkt im Browser ausprobieren](https://pixel-lazel.github.io/bibwandler/)**

![Links das eingefügte Verzeichnis, rechts die erkannten Angaben mit farbigen Markierungen](screenshot.png)

## Benutzen

Lade `index.html` herunter und öffne sie im Browser. Das funktioniert unter Linux, macOS, Windows und Android, ohne Installation und ohne Internet.

1. Literaturverzeichnis einfügen, zum Beispiel aus Word, LibreOffice oder einem PDF.
2. Rechts prüfen. Die Farben zeigen, was als Autor, Jahr, Titel oder Verlag erkannt wurde. Ein Klick auf eine Markierung öffnet das passende Feld.
3. **.bib speichern** und die Datei importieren, in Zotero über *Datei → Importieren*.

## Datenschutz

Der Text verlässt das Gerät nicht. Es gibt keinen Server, kein Tracking und keine nachgeladenen Schriften oder Bibliotheken. Zusätzlich blockiert eine Content-Security-Policy im Browser Anfragen der Seite an fremde Server. Beim Aufruf der Website sieht GitHub als Anbieter wie üblich deine IP-Adresse, beim Öffnen der heruntergeladenen `index.html` nicht.

## Was erkannt wird

- Zitierweisen: deutsche Geisteswissenschaften, APA, Harvard, Chicago, MLA, IEEE, Vancouver
- Quellenarten: Bücher, Artikel, Beiträge in Sammelbänden, Tagungsbeiträge, Hochschulschriften, Websites
- „Ders.“, „Dies.“ und „———“ als Wiederholung des vorigen Autors
- Zeilenumbrüche und Silbentrennungen aus PDFs

## Grenzen

Literaturangaben sind nicht einheitlich, die Erkennung arbeitet deshalb mit Regeln und rät manchmal falsch. Fehlende Pflichtfelder und nicht zugeordnete Wörter meldet das Programm, vertauschte Felder (etwa Untertitel als Verlag) nicht immer. Schau die Liste vor dem Import durch.

## Entwickeln

Es gibt keine Abhängigkeiten, nur [Node.js](https://nodejs.org) zum Bauen und Testen.

```sh
node build.js       # fügt src/ zu index.html zusammen
node test/test.js   # prüft den Parser
```

| Datei | Inhalt |
| --- | --- |
| `src/parser.js` | Erkennung und BibTeX-Ausgabe |
| `src/app.js`, `src/style.css`, `src/index.html` | Oberfläche |
| `index.html` | fertiges Programm, wird aus `src/` gebaut |
| `sw.js`, `manifest.webmanifest`, `icon*` | nur für die installierbare Version auf einer Website |

Wird eine Angabe falsch erkannt, öffne gern ein Issue mit der genauen Zeile.

## Hinweis zu KI

Der Code wurde mit Hilfe von Claude (Anthropic) geschrieben.

## Lizenz

[MIT](LICENSE)
