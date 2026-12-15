# Credits und Lizenzen

Alle Grafiken der Stadt (Gebäude, Bäume, Boden, Wasser, Bahnhof, Hafenkräne) werden im Programm selbst gezeichnet. Es gibt keine fremden Bilder, Texturen oder 3D-Modelle.

## Verwendete Bibliotheken

Alle sind Open Source und werden beim Bauen in die eine Datei `dist/index.html` eingebettet.

| Paket | Wofür | Lizenz |
|---|---|---|
| [React](https://react.dev) und React DOM | Oberfläche | MIT |
| [Zustand](https://github.com/pmndrs/zustand) | Zustand der Oberfläche | MIT |
| [Lucide](https://lucide.dev) (`lucide-react`) | Linien-Icons | ISC |
| [IBM Plex Sans und IBM Plex Mono](https://github.com/IBM/plex) über `@fontsource` | Schriften | SIL Open Font License 1.1 |
| [three.js](https://threejs.org) | nur die 3D-Testansicht | MIT |

## Werkzeuge (nur zum Entwickeln, nicht in der fertigen Datei)

| Paket | Wofür | Lizenz |
|---|---|---|
| Vite, `@vitejs/plugin-react` | Entwicklungsserver und Build | MIT |
| `vite-plugin-singlefile` | alles in eine HTML-Datei packen | MIT |
| TypeScript | Typprüfung | Apache-2.0 |
| Vitest | automatische Tests | MIT |
| Playwright (optional) | Offline-Test der fertigen Datei | Apache-2.0 |

## Farben

Die Farbskalen der Kartenebenen sind an „cividis“ (für Farbsehschwäche optimiert) und an die Palette von Okabe und Ito angelehnt. Die Diagrammfarben wurden mit einem Prüfskript auf Unterscheidbarkeit bei Rot-Grün-Schwäche getestet.

## Daten und Quellen

Alle Zahlen des Modells, ihre Quellen und die Modellannahmen stehen in [`MODEL.md`](MODEL.md), Abschnitt 15.
