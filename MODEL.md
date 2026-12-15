# Das Modell hinter Mietstadt (v0.2, nach Kalibrierung in M2; Größen aktualisiert in M6)

> **Lernmodell, keine Prognose.** Mietstadt ist eine fiktive Stadt. Die Zahlen zeigen Zusammenhänge und Richtungen, keine Vorhersagen für echte Städte.

Kennzeichnung der Werte:
- **[Q]** stammt aus einer Quelle (Liste am Ende).
- **[A]** ist eine **Modellannahme**: geschätzt, damit die Stadt plausibel startet. Alle [A]-Werte sind Parameter und lassen sich ändern.

---

## 1. Grundidee

Das Modell rechnet „von unten“: Es gibt echte Wohnungen und echte Haushalte. Jeden Monat entscheidet jeder Haushalt, ob er umziehen will und kann, jeder Vermieter, welche Miete er verlangt und wen er nimmt, und jeder Investor, ob sich ein Neubau lohnt. Mietniveau, Lock-in, Wohnungsmangel und „wer sucht, zahlt drauf“ werden **nicht vorgegeben**, sondern entstehen aus diesen Einzelentscheidungen.

Ablauf pro Monat:
1. Bevölkerung (Zuzug, Wegzug, Lebensereignisse)
2. Umzugswünsche
3. Mietmarkt (Inserate, Bewerbungen, Auswahl)
4. Bestandsmieten (Erhöhung Richtung Vergleichsmiete)
5. Neubau (Investoren, Baustellen, Fertigstellungen)
6. Sozialbindungen laufen aus
7. Politik-Kosten und Statistik

Deterministisch: gleicher Seed + gleiche Einstellungen = gleiches Ergebnis. Jeder Teilschritt hat einen eigenen Zufallsstrom, damit eine Änderung an einer Stelle nicht zufällig alles andere durcheinanderwürfelt.

## 2. Größe und Skalierung

| Größe | Wert |
|---|---|
| Karte | 64 × 64 Kacheln [A] |
| Gebäude | ca. 1.500 bestehende, dazu rund 230 mögliche Neubauten auf Bauland [A] |
| Simulierte Wohnungen | ca. 30.000 [A] |
| Skalierung | 1 simulierte Wohnung/Haushalt = **4** echte [A] |
| Angezeigte Stadt | ca. 120.000 Wohnungen, ca. 240.000 Einwohner (Großstadt) |

Alle Anzeigen rechnen auf echte Größen hoch. Die App weist sichtbar darauf hin: **1 dargestellte Wohnung = 4 echte Wohnungen.** Schwellen (z. B. „Konzerne über 3.000 Wohnungen“) gelten für die hochgerechneten Zahlen.

## 3. Objekte

### 3.1 Lagequalität (0 bis 1, je Kachel)
`Lage = 0,40·Zentrumsnähe + 0,20·Wasser-/Parknähe + 0,25·Anbindung − 0,15·Störung` [A], danach auf 0–1 normiert.
- Zentrumsnähe: fällt mit der Entfernung zur Altstadt.
- Wasser/Park: Nähe zu Fluss, Küste, Park.
- Anbindung: Nähe zu Bahnhof und Hauptstraßen.
- Störung: Nähe zu Gewerbe und Hafen.

### 3.2 Gebäude
Typ, Baujahr, Zustand (0–1), Lage, Eigentümer, Wohnungen.

| Typ | Wohnungen (simuliert) | Typische Größe | Baujahre [A] |
|---|---|---|---|
| Einfamilienhaus | 1 | 110–140 m² | 1950–2015 |
| Gründerzeit-Altbau | 6–12 | 60–110 m² | 1870–1914 |
| Nachkriegs-MFH | 6–18 | 45–75 m² | 1950–1969 |
| Großwohnsiedlung | 40–120 | 45–80 m² | 1965–1985 |
| Neubau-MFH | 10–40 | 50–95 m² | ab 1995 |
| Hochhaus (Zentrum) | 40–100 | 40–90 m² | 1970–2020 |
| Sozialwohnungsbau | 12–40 | 45–85 m² | 1960–2020 |

**Eigentümer** [A]: Kleinvermieter, großer Wohnungskonzern (zwei Konzerne über, einer unter der 3.000er-Schwelle), städtische Gesellschaft, Genossenschaft, Selbstnutzer. Die Verteilung hängt vom Viertel ab (Großsiedlung eher Konzern/städtisch, Altbau eher Kleinvermieter, Einfamilienhaus eher Selbstnutzer).

### 3.3 Wohnung
Größe (m²), Vertragsmiete (€/m² nettokalt), Vertragsbeginn, Vormiete, Sozialbindung bis (Jahr oder keine), Status (bewohnt / inseriert / leer / Baustelle), außerdem eine **Schattenmiete** (siehe 7).

### 3.4 Haushalt
| Typ | Personen | Monatl. Haushaltsnetto, Median | Wunschgröße [A] |
|---|---|---|---|
| Student/Azubi | 1 | 1.100 € [A] | 30 m² |
| Alleinlebend, berufstätig | 1 | 1.958 € [Q: Destatis, Alleinlebende] | 50 m² |
| Paar ohne Kind | 2 | 4.000 € [Q: Destatis] | 70 m² |
| Alleinerziehend | 2–3 | 2.872 € [Q: Destatis] | 75 m² |
| Paar mit Kind(ern) | 3–5 | 5.502 € [Q: Destatis] | 90–110 m² |
| Rentner | 1–2 | 2.000 € [A] | 60 m² |

Quelle der [Q]-Werte: Statistisches Bundesamt, EU-SILC 2025, Tabelle „Einkommen nach Einkommensarten und Haushaltstyp“ (Median des monatlichen Haushaltsnettoeinkommens). Hinweis: Bei Destatis umfasst „Alleinlebende“ alle Einpersonenhaushalte, also auch Studierende und Rentner. Das Modell nutzt den Wert für berufstätige Alleinlebende und führt Studierende/Azubis und Rentner als eigene Typen mit Modellannahmen.

- Einkommen: **lognormal** um den Median (Streuung σ = 0,45 [A]), also rechtsschief: viele mittlere, wenige hohe Einkommen.
- **Maximale Mietbelastung**: individuell 25–45 % des Nettoeinkommens [A] (Mittel 33 %). Mehr zahlt der Haushalt nicht.
- **Einkommenssicherheit** (für die Vermieterauswahl): hoch bei Berufstätigen und Rentnern, niedriger bei Studierenden/Azubis [A].

## 4. Bevölkerung

- **Zuzug** (Regler): neue Haushalte pro Jahr, Standard 2,5 % des Bestands [A]. Zuziehende sind auf Wohnungssuche und wohnen solange provisorisch (WG, Untermiete, Pendeln). Sie zählen als **Suchende**.
- **Wegzug**: Grundrate 1,8 % pro Jahr [A], dazu wer 12 Monate lang erfolglos sucht [A] (**Abwanderung wegen Wohnungsmangel**, eigene Kennzahl).
- **Lebensereignisse** pro Jahr [A]: Paar ohne Kind bekommt Kind → Paar mit Kind (4 %), Trennung (2 %; bei Paaren mit Kind entsteht ein Haushalt Alleinerziehend und einer Alleinlebend), Jobwechsel mit Umzugsgrund (4 %), Auszug Erwachsener aus Familie → neuer Single-Haushalt (3 %), Rentner verkleinern sich (Wunsch, 3 %).
- **Einkommensentwicklung** (Regler): Einkommen wachsen jährlich um X %, Standard 2,5 % [A].

## 5. Umzugsentscheidung (hier entsteht Lock-in)

Ein Haushalt **will** umziehen, wenn ein Lebensereignis eintritt, die Wohnung deutlich zu klein/zu groß ist oder die Miete über seiner Belastungsgrenze liegt.

Er **zieht** aber nur um, wenn er eine Wohnung findet, die ihn insgesamt besserstellt:

`Nutzen = Passung der Größe + Lagewert − λ · Mietbelastung` (λ [A])

Ein Haushalt mit altem, günstigem Vertrag vergleicht seine niedrige Bestandsmiete mit heutigen Angebotsmieten. Ist der Abstand groß, findet er oft nichts, das besser ist, und bleibt in einer eigentlich unpassenden Wohnung. **Lock-in ist also nicht eingebaut, er folgt aus dem Mietabstand.** Messgröße: Umzugsquote und „Umzugswunsch, aber geblieben“.

Wer **muss** (Zuzug, Trennung, Kündigung, Miete nicht mehr tragbar), bewirbt sich auch auf Wohnungen, die ihn nicht besserstellen, solange die Belastungsgrenze hält.

## 6. Mietmarkt

### 6.1 Angebotsmiete
Eine frei werdende Wohnung wird inseriert mit

`Angebotsmiete = Basis · Lagefaktor · Zustandsfaktor · Größenfaktor · Neubaufaktor · Marktniveau`

- Lage-, Zustands-, Größen-, Neubaufaktor: feste Zu-/Abschläge [A] (z. B. Neubau +15 %, kleine Wohnungen pro m² teurer).
- **Marktniveau** gibt es getrennt für **6 Teilmärkte** (3 Lageklassen × Bestand/Neubau). Es passt sich monatlich an die Knappheit im Teilmarkt an: Kommen auf ein Inserat mehr Bewerber als üblich, verlangen Vermieter beim nächsten Inserat etwas mehr, bei wenigen Bewerbern weniger:
  `Marktniveau_neu = Marktniveau · (1 + 0,25 % · ln(Bewerber je Inserat / 6))` [A], Bewerberzahl geglättet, Änderung höchstens 0,6 % pro Monat [A].
  (Entwurf v0.1 hatte ein einziges Marktniveau für die ganze Stadt. Das schwang zwischen Boom und Absturz hin und her; getrennte, gedämpfte Teilmärkte laufen stabil.)
- Ein Inserat ohne passenden Bewerber wird pro Monat um 3 % billiger [A].

### 6.2 Bewerbung und Auswahl
- Jeder Suchende bewirbt sich pro Monat auf bis zu 8 Inserate [A], die er sich leisten kann, mit dem höchsten Nutzen. Vom Nutzen wird `0,12 · ln(1 + Bewerber im Vormonat)` [A] abgezogen: Bei überlaufenen Wohnungen rechnet man sich wenig Chancen aus.
- Neu Zugezogene haben in der Stadt noch kein Netzwerk. Wohnungen, die **unter der Hand** weitergegeben werden (nur unter dem Deckel, siehe 9.2), sehen sie nicht.
- Der Vermieter wählt aus den Bewerbern: `Punkte = Einkommensabstand (Miete/Einkommen) + Einkommenssicherheit + Zufall`. Städtische Gesellschaft und Genossenschaft wählen unter allen, die sich die Wohnung leisten können, eher nach Bedarf/Los [A].
- Ist der Preis frei, gibt es meist wenige Bewerber und fast jeder Zahlungsfähige kommt zum Zug. Ist der Preis **gedeckelt**, bewerben sich viele, und es gewinnt eher, wer viel und sicher verdient. **„Bewerber pro Wohnung“** wird gemessen und auf der Karte gezeigt.

### 6.3 Vergleichsmiete (vereinfachter Mietspiegel)
Durchschnitt der Vertragsmieten, die in den **letzten 6 Jahren** neu vereinbart oder geändert wurden, getrennt nach Lageklasse (3), Baualtersklasse (4) und Größenklasse (3).

## 7. Bestandsmieten

- Vermieter dürfen frühestens 15 Monate nach der letzten Erhöhung erhöhen, höchstens bis zur Vergleichsmiete und höchstens **15 % in 3 Jahren** (Kappungsgrenze in angespannten Märkten, vereinfacht).
- Verhalten [A]: Konzern erhöht, sobald erlaubt. Kleinvermieter erhöht nur mit 40 % Wahrscheinlichkeit, wenn erlaubt. Städtische Gesellschaft höchstens 2 % pro Jahr. Genossenschaft orientiert sich an Kosten (1 % pro Jahr).
- **Schattenmiete:** Für jede Wohnung wird zusätzlich mitgerechnet, welche Miete ohne die aktiven Eingriffe (Bremse, Deckel, Vergesellschaftung) gelten würde, beim gleichen Marktgeschehen. Daraus ergibt sich die **Ersparnis der Bestandsmieter** (Gewinner-Seite). Der saubere Vergleich mit allen Rückwirkungen ist Stadt A gegen Stadt B.

## 8. Neubau

Investoren prüfen jedes ausgewiesene Bauland jedes Quartal:

`Anfangsrendite = Jahresnettomiete · (1 − 20 % Bewirtschaftung) / (Baukosten + Bodenkosten + 10 % Nebenkosten)` [A für 20 % und 10 %]

Gebaut wird, wenn
`Anfangsrendite ≥ Bauzins + Risikoaufschlag (1,0 Pp. [A]) − erwartetes Mietwachstum (Trend der letzten 3 Jahre, höchstens 2 % [A])`.

- Die erwartete Miete ist die Neubau-Angebotsmiete an diesem Ort (Neubau ist von Bremse und Deckel ausgenommen).
- **Genehmigungsdauer** (Regler, Standard 12 Monate [A]) + **Bauzeit** 24 Monate [A]. Baustellen mit Kran sind auf der Karte sichtbar.
- **Baukapazität:** höchstens 2 Projekte pro Quartal mit je bis zu 2 Baufeldern [A], damit nicht alles auf einmal entsteht.
- Ohne ausgewiesenes Bauland wird nicht gebaut. **Politik kann Bauen ermöglichen, aber nicht befehlen.**

Regler-Standards [A, sofern nicht anders angegeben]: Bauzins 3,0 % [Q: IW 2022, „rund 3 %“], Baukosten 4.000 €/m² Wohnfläche, Bodenpreis 800 €/m² Wohnfläche in mittlerer Lage (skaliert mit Lage).

## 9. Politische Instrumente

### 9.1 Mietpreisbremse
- Neue Verträge höchstens **10 % über Vergleichsmiete** [Q: Bundesregierung 2025], Ausnahme: Vormiete war schon höher (darf gehalten werden).
- **Neubau ausgenommen** (Erstvermietung nach 1.10.2014 [Q]).
- **Einhaltungsquote** (Regler, Standard 70 % [A]): Der Rest der Vermieter verlangt trotzdem Marktmiete.

### 9.2 Mietendeckel (Berliner Art)
- Feste Obergrenze in €/m² für Wohnungen mit Baujahr vor 2014 (Regler; Standard = aktuelle Ø Bestandsmiete beim Einschalten [A]).
- Standard-Obergrenze 9,50 €/m² [A]. Bestandsmieten eingefroren. Optional **Absenkung**: Mieten über 120 % der Obergrenze werden auf 120 % gesenkt (angelehnt an die Berliner Regel).
- Vermieterreaktionen, vorsichtige Standards [A]:
  - **Verkauf an Selbstnutzer:** 10 % der frei werdenden regulierten Wohnungen werden nicht mehr vermietet.
  - **Weniger Instandhaltung:** Zustand verfällt doppelt so schnell.
  - **Vergabe unter der Hand:** 30 % der frei werdenden gedeckelten Wohnungen werden nicht öffentlich inseriert, sondern an Bekannte weitergegeben (Regler) [A]. Neu Zugezogene haben darauf keinen Zugriff.
  - **Weniger Inserate** entstehen zusätzlich von selbst: Wer günstig wohnt, zieht seltener aus.

### 9.3 Vergesellschaftung
- Alle Wohnungen von Eigentümern mit mehr als **3.000 Wohnungen** (Regler) gehen an die städtische Gesellschaft.
- **Entschädigung** = X % des Verkehrswerts (Regler, Standard 40 % [A]). Verkehrswert = Jahresmiete × 22 [A]. Plausibilitätsprüfung: Die Initiative in Berlin schätzt 8–18 Mrd. € für ca. 220.000 Wohnungen, also ca. 36.000–82.000 € je Wohnung [Q: Haufe 2026].
- Finanzierung per Kredit zum Bauzins; Zinsen laufen in den Kostenzähler.
- Danach gelten die Regeln der städtischen Gesellschaft (≤ 2 % pro Jahr, Auswahl nach Bedarf/Los). **Die Zahl der Wohnungen ändert sich dadurch nicht**, das zeigt die App ausdrücklich.

### 9.4 Neubauförderung
- **Zuschuss je Sozialwohnung** (Regler, Standard 120.000 € [A]) und **Bindungsdauer** 15–40 Jahre (Standard 25 [A]).
- Sozialmiete im geförderten Neubau 8,50 €/m², in alten Bindungen 6,50 €/m² [A], nur für Haushalte unter einer Einkommensgrenze (WBS, [A]).
- Der Investor vergleicht „frei finanziert“ und „gefördert“ und wählt die bessere Variante, wenn sie die Mindestrendite erreicht. Längere Bindung macht die Förderung für Investoren unattraktiver. Für die geförderte Variante gilt kein Risikoaufschlag, weil die Vermietung sicher ist [A]. (Mit 80.000 € und 6,50 €/m² rechnete sich Förderung im Modell nie; deshalb die geänderten Standards.)

### 9.5 Bauland ausweisen
Per Klick auf freie Flächen. Option **„Genehmigungen beschleunigen“**: Genehmigungsdauer halbiert.

### 9.6 Wohngeld
- Haushalte unter einer Einkommensgrenze [A], deren Mietbelastung über **30 %** liegt (Regler), bekommen 50 % [A] der Differenz erstattet.
- Wohngeld erhöht die Zahlungsbereitschaft. Ob es bei knappem Angebot über höhere Mieten teilweise bei Vermietern landet, **ergibt sich aus dem Modell**.
- Wohngeld zahlen Bund und Länder. Es erscheint deshalb im Kostenzähler in der eigenen Zeile „Bund und Land“, nicht bei der Stadt.

### 9.7 Sozialbindungen im Bestand
Beim Start laufen Bindungen gestaffelt über die nächsten 15 Jahre aus [A]. Danach wird die Wohnung normal vermietet und die Miete steigt schrittweise Richtung Vergleichsmiete. Hintergrund: Bundesweit fallen jährlich rund 55.000 Wohnungen aus der Bindung, 2025 wurden 27.283 neu gefördert [Q: Bundestag 2026].

## 10. Kostenzähler
Zwei Zeilen, jeweils **pro Jahr und kumuliert**:

| Zeile | Enthält |
|---|---|
| **Stadt** | Neubauförderung (bei Baubeginn), Entschädigung bei Vergesellschaftung, Zinsen auf deren Kredit |
| **Bund und Land** | Wohngeld (monatlich) |

Dazu „Förderkosten je geförderter Wohnung“.

## 11. Kennzahlen
Ø Angebotsmiete, Ø Bestandsmiete, Abstand in %, erfolglos Suchende, Abwanderung wegen Wohnungsmangel, Bewerber je Inserat, Inserate, Fertigstellungen/Genehmigungen pro Jahr, Leerstand, Umzugsquote, Mietbelastung nach Einkommensfünftel und Haushaltstyp, Ersparnis der Bestandsmieter, Kosten der Politik.

## 12. Startzustand
Damit die Stadt nicht „frisch“ startet, wird eine **Vorgeschichte** von 20 Jahren grob nachgebildet: Vertragsbeginne sind über die Vergangenheit verteilt, die Miete bei Vertragsbeginn folgt einem früheren Marktanstieg von 4,5 % pro Jahr [A], seitdem gab es Erhöhungen nach den Regeln aus Abschnitt 7. Der Abstand zwischen Angebots- und Bestandsmiete **ergibt sich daraus** und wird mit dem bundesweiten Wert von rund 36 % nur verglichen, nicht darauf eingestellt. Danach laufen 24 Monate „Einschwingen“ mit Standardeinstellungen, bevor die Uhr bei Januar 2027 startet.

## 13. Plausibilitätsprüfung (Richtungstests, keine Zielwerte)
| Befund | Test |
|---|---|
| Angebot kurzfristig unelastisch | mehr Zuzug → zuerst höhere Angebotsmiete, Fertigstellungen erst nach ≥ 3 Jahren |
| Angebots- > Bestandsmiete (bundesweit ~36 % [Q]) | Abstand > 0 im Ausgangsszenario |
| Mietpreisbremse wirkt mäßig (DIW 2018 [Q]) | Angebotsmiete im regulierten Bestand sinkt, Neubau nicht weniger |
| Mietendeckel (DIW 2021 [Q]) | Bestandsmiete ↓, Inserate ↓, erfolglos Suchende ↑ |
| Lock-in (IW 2026 [Q]) | höherer Mietabstand → niedrigere Umzugsquote |
| Vergesellschaftung | Zahl der Wohnungen unverändert, Kosten > 0 |
| Bauland + Förderung | nach Verzögerung mehr Fertigstellungen |
| Determinismus | gleicher Seed + Einstellungen → identische Ergebnisse |

## 13a. Kalibrierung: Ergebnisse und ehrliche Abweichungen
Läufe über 60 Monate, Seed 1 (`npm run kalibrierung`). Verglichen wird mit Quellen, **eingestellt wird nicht auf sie**.

| Lauf | Modell | Quelle | Bewertung |
|---|---|---|---|
| Abstand Angebots- zu Bestandsmiete, ohne Eingriffe | 23 % | ~36 % bundesweit [Q: Haus & Grund 2026] | Richtung stimmt, Abstand kleiner |
| Abstand, Ausgangslage (mit Bremse) | 16 % | – | Bremse verkleinert den Abstand |
| Mietendeckel: neue Inserate | −34 % | etwa halbiert [Q: DIW 2021] | Richtung stimmt, Effekt schwächer |
| Mietendeckel: Angebotsmiete | −21 % | −7 bis −11 % [Q: DIW 2021] | Effekt **stärker** als gemessen, weil im Modell fast der ganze Bestand gedeckelt ist |
| Vergesellschaftung: Entschädigung je Wohnung | ~78.000 € | 36.000–82.000 € [Q: Haufe 2026] | im Rahmen |

## 14. Bewusste Vereinfachungen
Kein Eigentumsmarkt (außer Verkauf an Selbstnutzer), keine Nebenkosten (nur Nettokaltmiete), keine Indexmieten, kein Umland/Pendeln als Ausweg (Abwanderung ist der einzige Ausweg), keine Modernisierungsumlage, Mietspiegel stark vereinfacht, nur 6 Teilmärkte (räumlich sonst nur über Lagefaktoren). Selbstnutzer-Wohnungen (EFH) werden nicht als Haushalte simuliert, sie zählen nur zum Bestand.

## 15. Quellen
- Statistisches Bundesamt (Destatis): EU-SILC 2025, Tabelle „Einkommen nach Einkommensarten und Haushaltstyp“. Median des monatlichen Haushaltsnettoeinkommens: Alleinlebende 1.958 €, Paare ohne Kind 4.000 €, Alleinerziehende 2.872 €, Paare mit Kind(ern) 5.502 €. https://www.destatis.de/DE/Themen/Gesellschaft-Umwelt/Einkommen-Konsum-Lebensbedingungen/Lebensbedingungen-Armutsgefaehrdung/Tabellen/einkommen-einkommensarten-typ-2.html
- Statistisches Bundesamt (2026): 206.600 Fertigstellungen 2025, niedrigster Wert seit 2012.
- Grimm/zu Eicken, Haus & Grund (2026): Angebotsmieten ca. 36 % über Bestandsmieten; Mietbelastung Alleinlebender 27,6 % bei Neuanmietung, 20,3 % im Bestand.
- DIW Berlin (2018): Mietpreisbremse wirkt nur bei vorherigem Anstieg ≥ 3,9 %/Jahr, einmalig ca. −3 %, kein Hinweis auf weniger Neubau.
- Hahn/Kholodilin/Waltl, DIW Wochenbericht 8/2021: Mietendeckel, regulierte Angebotsmieten 7–11 % niedriger, Inserate etwa halbiert.
- Sagner/Voigtländer, IW (2026): Lock-in; Mietinserate seit 2022 bundesweit ca. 12 % niedriger, Hamburg 57 %.
- Institut der deutschen Wirtschaft (2022): Bauzinsen 2022 auf rund 3 % verdreifacht.
- Deutscher Bundestag (2026): 27.283 neu geförderte Sozialwohnungen 2025, jährlich ca. 55.000 aus der Bindung (Schätzung).
- Bundesregierung (2025): Mietpreisbremse bis Ende 2029, 10 % über Vergleichsmiete, Ausnahme Erstvermietung nach 1.10.2014.
- Haufe (2026): Berliner Vergesellschaftungs-Rahmengesetz; Entschädigung 8–18 Mrd. € für ca. 220.000 Wohnungen (Schätzung der Initiative).
- Steiner, FU Berlin (2023); Baumgartinger/Jäger (2026): Wiener Gemeindebau, niedrigere Wohnkostenbelastung, aber vor allem höhere Einkommen profitieren.
