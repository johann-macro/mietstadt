# Plan: Mietstadt

Stand: Di, 15.12.2026 (aktualisiert am selben Tag nach M7). Abgabe: So, 20.12.2026.
Ziel: **Grundversion steht Do, 17.12. abends**, danach nur Feinschliff.

## Technische Entscheidungen (vorläufig)

| Thema | Entscheidung | Begründung |
|---|---|---|
| Gerüst | Vite + React + TypeScript | wie gewünscht |
| Karte | **PixiJS v8 oder Canvas 2D**, Entscheidung nach Messung in M1 | Testaufbau: 2.500 Gebäude-Sprites + ~4.000 Bodenkacheln, Verschieben/Zoomen, fps messen. Canvas 2D mit vorgerenderten Kachel-Blöcken ist oft genauso schnell und kleiner im Bundle; PixiJS gewinnt, wenn beim Einfärben (Ebenen) viele Sprites pro Frame neu gezeichnet werden. |
| Grafik | **prozedural gezeichnete isometrische Sprites**, einmal vorgerendert und gecacht | keine Lizenzfragen, ein einheitlicher Look, winzig im Single-File-Build; Einfärben für Ebenen wird einfach (Dachfläche/Fassade getrennt tönbar) |
| Simulation | Web Worker, inline gebündelt (`?worker&inline`) | Karte bleibt flüssig |
| Zufall | eigener Seed-PRNG (sfc32), getrennte Ströme je Teilmodell | Determinismus, faire A/B-Vergleiche |
| Store | Zustand | klein |
| Diagramme | eigenes SVG (ggf. `d3-scale` für Achsen) | volle Kontrolle über Optik, offline |
| Schrift | IBM Plex Sans + IBM Plex Mono via `@fontsource`, als Base64 eingebettet | OFL-Lizenz, offline |
| Icons | Lucide (ISC-Lizenz), sparsam | einheitliche Linien-Icons |
| Build | `vite-plugin-singlefile` → eine `dist/index.html` | Test per Playwright über `file://` ohne Netz |
| Tests | Vitest (Richtungstests des Modells), Playwright (Screenshots, Konsolenfehler) | |
| Vercel später | rein statisches `dist/`, keine Server-Features | Deployment ohne Umbau |

## Meilensteine

| # | Inhalt | Ziel |
|---|---|---|
| M1 | Stadtgenerierung per Seed (Gelände mit Höhenstufen, Fluss, Brücken, Küste, Hügel, Ring- und Radialstraßen, Viertel, Bauland-Flächen), isometrisches Rendering, Verschieben/Zoomen, Detailstufen, Hover/Klick-Treffer | Di abends |
| M2 | Simulationskern im Worker nach `MODEL.md`, Vitest-Richtungstests, Zeitsteuerung (Play/Pause, 1×/4×/16×, Zeitleiste mit Schnappschüssen, Neustart) | Mi mittags |
| M3 | Bedienfeld (Markt, Politik), Kartenebenen + Legenden + Filter, Inspektor, Kennzahlenleiste | Mi abends |
| M4 | Diagramme (Angebot/Nachfrage mit Deckel-Lücke, Zeitverläufe, Verteilung, Gewinner/Verlierer), Lena, Szenarien, Kostenzähler | **Do abends = Grundversion** |
| M5 | Tabs Stadt A / Stadt B / Vergleich (zwei Karten synchron, überlagerte Diagramme, Differenztabelle) | Fr |
| M6 | „So funktioniert das Modell“, Einstiegshilfe „So spielst du“ | Fr/Sa |
| M7 | Feinschliff Grafik/Design, Performance, Single-File-Build, Offline-Test, README/CREDITS | Sa |
| — | Puffer | So |

Nach jedem Meilenstein: Tests, Screenshot, Commit, kurze Meldung.

## Wenn es eng wird (Reihenfolge des Weglassens)
1. Optionale Geländeauswahl beim Erstellen (ohnehin Extra)
2. Weitere Personas neben Lena
3. Kosten pro zusätzlicher Wohnung
4. Detailtiefe der Gebäudegrafik (Varianten pro Typ)

Nicht verhandelbar: korrektes Modell, schöne Karte, verständliche Diagramme, Offline-Single-File.

## Stand

| # | Status | Anmerkung |
|---|---|---|
| M1 | fertig | Canvas 2D gewählt; 2,5D ist Standard. Eine 3D-Ansicht (three.js) wurde getestet und bleibt nur als Schalter „3D (Test)“. Später: die 2,5D-Karte zeichnet über WebGL2 (ein Zeichenbefehl für alle Gebäude), Canvas 2D bleibt Rückfallebene ohne Grafikbeschleunigung. |
| M2 | fertig | Simulation im Web Worker, Zurückspulen, Richtungstests |
| M3 | fertig | Bedienfeld, Kartenebenen, Filter, Inspektor |
| — | fertig | Stadtstruktur überarbeitet: Gassen, Höfe, Siedlungsmuster, Kleingärten, Schulen, Hafen, weiche Ufer, Hauptbahnhof |
| M4 | fertig | Diagramme, Kostenzähler, Lena, Ladebildschirm, Szenario-Tests |
| M5 | fertig | Vergleich mit gemeinsamer Kamera, Tabelle A gegen B, überlagerte Verläufe. Im Vergleich immer 2,5D. |
| M6 | fertig | „So funktioniert das Modell“ mit Regeln, Annahmen, Kalibrierung und Quellen; „So spielst du“ beim ersten Öffnen, wegklickbar |
| M7 | fertig | Offline-Test als `npm run test:offline`, README, CREDITS, Anzeige der gültigen Einstellungen bei Szenarien mit Ereignissen, Layout für 1366×768 |
| M8 | fertig | Abschlussrunde: Sensitivitätstest über rund 60 Einstellungen (`tests/sweep`), Investorenentscheidung stetig statt Ja/Nein, Genehmigungsdauer kostet Zinsen und Risiko, Eigentumsbildung abhängig vom Zins, mehr Bauflächen (Höfe, Baulücken), vier Begleitfiguren mit Porträt, helles Design ohne typische Vorlagen-Optik, Zeitleiste unten auf der Karte, alle Abschnitte starten eingeklappt |
