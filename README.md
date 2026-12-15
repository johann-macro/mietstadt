# Mietstadt

Ein interaktiver Wohnungsmarkt-Simulator im Stil eines Stadtbau-Spiels. Er zeigt, wie Mieten in einer fiktiven Modellstadt entstehen und was politische Eingriffe bewirken (Mietpreisbremse, Mietendeckel, Vergesellschaftung, Neubauförderung, Bauland, Wohngeld).

**Lernmodell, keine Prognose.** Alle Regeln, Annahmen und Quellen stehen in [`MODEL.md`](MODEL.md).

## Starten

Voraussetzung: Node.js 20 oder neuer.

```bash
npm install
npm run dev      # Entwicklungsserver
npm test         # Modell- und Stadttests (Vitest)
npm run build    # erzeugt dist/index.html (eine einzige Datei, läuft offline per Doppelklick)
```

## Aufbau

| Ordner | Inhalt |
|---|---|
| `src/city` | Stadtgenerator (per Seed reproduzierbar), Datentypen, Zufallszahlen |
| `src/render` | isometrischer Canvas-2D-Renderer, prozedural gezeichnete Sprites |
| `src/sim` | Simulation (läuft im Web Worker) |
| `src/ui` | React-Oberfläche |
| `tests` | automatische Tests |

Stand und Planung: [`PLAN.md`](PLAN.md).
