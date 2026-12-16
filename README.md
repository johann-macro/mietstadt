# Mietstadt

Ein interaktiver Wohnungsmarkt-Simulator im Stil eines Stadtbau-Spiels. Er zeigt, wie Mieten in einer fiktiven Modellstadt mit rund 240.000 Einwohnern entstehen und was politische Eingriffe bewirken: Mietpreisbremse, Mietendeckel, Vergesellschaftung, Neubauförderung, Bauland und Wohngeld.

**Online:** https://mietstadt.vercel.app

**Lernmodell, keine Prognose.** Alle Regeln, Annahmen und Quellen stehen in [`MODEL.md`](MODEL.md).

## Benutzen

Die fertige App ist eine einzige Datei: `dist/index.html`. Sie läuft ohne Internet per Doppelklick im Browser (Chrome, Edge, Firefox, Safari).

- **Stadt A und Stadt B:** zwei unabhängige Städte. Links Szenarien, Markt-Regler und politische Instrumente, rechts Kartenebenen und Gebäude-Details, unten Diagramme.
- **Vergleich:** beide Städte nebeneinander mit gemeinsamer Kamera, Tabelle A gegen B und überlagerte Verläufe.
- **Zeit:** Abspielen mit Leertaste, Geschwindigkeit 1×, 4×, 16× (Monate pro Sekunde). Mit der Zeitleiste kann man zurückspulen. Wer danach etwas ändert, rechnet ab diesem Monat neu.
- **Lena begleiten:** eine Auszubildende mit 1.100 € netto sucht ihre erste Wohnung.
- **Maßstab:** 1 Wohnung im Modell steht für 4 echte Wohnungen. Alle angezeigten Zahlen sind hochgerechnet.

## Entwickeln

Voraussetzung: Node.js 20 oder neuer.

```bash
npm install
npm run dev           # Entwicklungsserver
npm test              # Modell-, Stadt- und Szenariotests (Vitest)
npm run build         # erzeugt dist/index.html
npm run test:offline  # baut und prüft die Datei offline über file:// (braucht Playwright mit Chromium)
npm run kalibrierung  # Kalibrierungslauf, Ergebnisse siehe MODEL.md Abschnitt 13a
```

## Veröffentlichen (Vercel)

Die App läuft unter https://mietstadt.vercel.app (Vercel-Projekt `mietstadt`). Hochgeladen wird nur die fertige Datei `dist/index.html`. Es gibt keine Server-Funktionen und keine Umgebungsvariablen.

Neue Version veröffentlichen: `npm run build`, dann `dist/index.html` erneut als Produktions-Deployment hochladen (z. B. mit `npx vercel deploy dist --prod`). Alternativ kann man in Vercel das GitHub-Repository verbinden. Dann reicht Build-Befehl `npm run build` mit Ausgabeordner `dist`, und jeder Push auf `main` wird automatisch veröffentlicht.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `src/city` | Stadtgenerator (per Seed reproduzierbar), Datentypen, Zufallszahlen |
| `src/render` | isometrischer Renderer: WebGL2 (Gebäude als Instanzen aus einem Texturatlas), Canvas 2D mit Bildkacheln als Rückfallebene; selbst gezeichnete Gebäude und Boden. `?fps` in der Adresse zeigt die Bildrate, `?gl=0` erzwingt Canvas 2D |
| `src/render3d` | 3D-Testansicht (three.js), nicht Standard |
| `src/sim` | Simulation: Modell, Engine mit Zeitleiste und Zurückspulen, Web Worker |
| `src/ui` | React-Oberfläche, eigene SVG-Diagramme in `src/ui/charts` |
| `tests` | automatische Tests |
| `scripts` | Kalibrierung, Offline-Test |
| `shots` | Bildschirmfotos aus der Entwicklung |

Stand und Planung: [`PLAN.md`](PLAN.md). Lizenzen der verwendeten Pakete: [`CREDITS.md`](CREDITS.md).
