# Das Modell hinter Mietstadt (v0.3: stetige Investorenentscheidung, Eigentumsbildung, mehr Bauflächen, Begleitfiguren)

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
| Gebäude | ca. 1.480 bestehende, dazu 368 mögliche Neubauten (rund 11.400 simulierte Wohnungen) auf 12 Flächen, in Höfen und in Baulücken [A] |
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
- **Wegzug**: Grundrate 1,4 % pro Jahr [A], dazu wer 12 Monate lang erfolglos sucht [A] (**Abwanderung wegen Wohnungsmangel**, eigene Kennzahl).
- **Lebensereignisse** pro Jahr [A]: Paar ohne Kind bekommt Kind → Paar mit Kind (4 %), Trennung (2 %; bei Paaren mit Kind entsteht ein Haushalt Alleinerziehend und einer Alleinlebend), Jobwechsel mit Umzugsgrund (4 %), Auszug Erwachsener aus Familie → neuer Single-Haushalt (3 %), Rentner verkleinern sich (Wunsch, 3 %).
- **Einkommensentwicklung** (Regler): Einkommen wachsen jährlich um X %, Standard 2,5 % [A].
- **Eigentumsbildung** [A]: Gut verdienende Mieterhaushalte (Paare und Alleinlebende mit mindestens 125 % des mittleren Einkommens, nicht in Sozialwohnungen) kaufen Eigentum und verlassen den Mietmarkt: bei 3 % Bauzins 1,2 % von ihnen pro Jahr, je Prozentpunkt Zins weniger etwa 40 % mehr, je Prozentpunkt mehr etwa 30 % weniger (`Rate = 1,2 % · e^(−0,35 · (Zins − 3))`). So wirkt der Zins auch auf die Nachfrage: Nach der Zinswende 2022 blieben viele Haushalte Mieter. Kennzahl: „Eigentum gekauft“.
- **Schlechter Zustand**: Liegt der Zustand eines Hauses unter 45 %, will pro Monat 1,5 % der Haushalte dort weg [A] (wirkt beim Mietendeckel mit weniger Instandhaltung).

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
- **Kennzahl Ø Angebotsmiete:** Durchschnitt der **neu** inserierten Wohnungen (nicht der lange liegenden Ladenhüter), gleitend über 6 Monate und gewichtet mit der Zahl der Inserate. Neubau zählt mit. Ein fertiger Neubau geht über 4 Monate verteilt in die Vermietung [A], wie bei einer echten Erstvermietung.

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

**Wo gebaut werden kann.** 12 benannte Flächen (Brachen, Felder, Kaserne, Parkplatz, Hafen, Kleingärten), 2 Gruppen von Hinterhöfen für **Nachverdichtung** und 18 verstreute **Baulücken** [A]. Flächen und Höfe muss die Stadt erst als Bauland ausweisen. Baulücken sind schon Bauland; dort wird gebaut, sobald es sich rechnet.

**Wie Investoren entscheiden.** Jedes Quartal prüfen Investoren jedes bebaubare Grundstück (auf großen Flächen Projekte aus 3 Baufeldern, in Höfen aus 2, Baulücken einzeln; je Fläche höchstens 2 Projekte pro Quartal):

`Kosten je m² = (Baukosten + Boden) · 1,10 + Boden · Zins · Genehmigungsdauer + Baukosten · Zins · Bauzeit / 2`

Boden kostet in mittlerer Lage den Reglerwert, je nach Lage 50 % bis 150 % davon [A]. Die Zinsen während Genehmigung und Bau sind **Finanzierungskosten**: Eine lange Genehmigung verteuert das Projekt.

`Rendite = Jahresmiete · (1 − 20 % Bewirtschaftung) / Kosten je m²`

`Renditelücke m = Rendite − (Bauzins + Risikoaufschlag − erwartetes Mietwachstum)`

- Risikoaufschlag [A]: 0,7 Pp. Grundwert, + 0,3 Pp. je Jahr Genehmigungsdauer (Unsicherheit, Planungsrisiko), + 0,4 Pp. solange ein Mietendeckel gilt, + 0,25 Pp. wenn vergesellschaftet wurde (Investitionsklima).
- Erwartetes Mietwachstum: Trend der Neubau-Marktmiete der letzten 3 Jahre im Teilmarkt, 0 bis 2 % pro Jahr [A].
- Statt eines harten Ja/Nein startet ein Projekt mit einer Wahrscheinlichkeit, die stetig mit der Renditelücke steigt: `p = 60 % / (1 + e^(−m / 0,4 %))` [A]. Bei m = 0 also 30 %, bei klar positiver Lücke bis 60 %, bei klar negativer fast 0. **Darum hat jeder Regler eine Wirkung**, auch wenn er die Rendite nur ein wenig verschiebt.
- **Kapazität**: höchstens 5 Projektstarts pro Quartal, die rentabelsten zuerst [A] (Bauwirtschaft und Bauamt).
- **Genehmigungsdauer** (Regler, Standard 12 Monate [A]) + **Bauzeit** 24 Monate [A]. Baustellen mit Kran sind auf der Karte sichtbar.
- Bauherren frei finanzierter Häuser sind Kleinvermieter oder ein Konzern, geförderte Häuser gehen an die städtische Gesellschaft oder eine Genossenschaft [A].
- **Politik kann Bauen ermöglichen, aber nicht befehlen.**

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
- Der Investor vergleicht „frei finanziert“ und „gefördert“ und nimmt die Variante mit der größeren Renditelücke. Gefördert: Der Zuschuss senkt die Kosten (umgerechnet auf 70 m² je Wohnung [A]), dafür gilt während der Bindung die Sozialmiete; betrachtet werden 40 Jahre, danach Marktmiete [A]. Längere Bindung macht die Förderung also stetig unattraktiver. Für die geförderte Variante gilt der halbe Risikoaufschlag, weil die Vermietung sicher ist [A].
- Die Förderung wird bei Baubeginn gezahlt und erscheint im Kostenzähler der Stadt.

### 9.5 Bauland ausweisen
Per Liste oder per Klick auf der Karte: freie Flächen und Höfe (Nachverdichtung). Baulücken sind immer bebaubar. Option **„Genehmigungen beschleunigen“**: Genehmigungsdauer halbiert (senkt Zinskosten und Risikoaufschlag).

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
| Mietpreisbremse wirkt mäßig (DIW 2018 [Q]) | Angebotsmiete sinkt, Neubau höchstens leicht weniger |
| Mietendeckel (DIW 2021 [Q]) | Bestandsmiete ↓, Inserate ↓, erfolglos Suchende ↑ |
| Lock-in (IW 2026 [Q]) | höherer Mietabstand → niedrigere Umzugsquote |
| Vergesellschaftung | Zahl der Wohnungen unverändert, Kosten > 0 |
| Bauland + Förderung | nach Verzögerung mehr Fertigstellungen; ohne Bauland nur Baulücken |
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

## 13b. Sensitivitätstest: Wirkt jeder Regler?
Rund 60 Läufe über 10 Jahre (Seed 20261220, `tests/sweep`), jeweils **ein** Regler verändert, alles andere wie in der Ausgangslage. Gezeigt: Ø Angebotsmiete der letzten 2 Jahre (€/m²), fertige Wohnungen in 10 Jahren, Ø erfolglos Suchende. Kleine Abweichungen von einer glatten Reihe kommen vom Zufall bei den Projektstarts.

| Regler | Werte | Angebotsmiete | Fertig | Erfolglos |
|---|---|---|---|---|
| Ausgangslage | – | 12,06 | 5.604 | 5.916 |
| Zuzug % | 0 / 1 / 4 / 6 | 9,01 / 10,02 / 12,26 / 14,11 | 4.312 / 4.036 / 9.572 / 13.148 | 1.811 / 2.928 / 9.140 / 12.419 |
| Bauzins % | 0,5 / 1,5 / 5 / 7 | 10,81 / 10,85 / 13,35 / 13,11 | 16.096 / 16.096 / 796 / 0 | 4.346 / 4.863 / 7.722 / 7.880 |
| Baukosten €/m² | 2.500 / 3.200 / 5.000 / 6.000 | 11,52 / 11,02 / 12,72 / 12,75 | 16.096 / 13.988 / 1.920 / 1.324 | 6.135 / 5.425 / 6.770 / 6.959 |
| Bodenpreis €/m² | 200 / 400 / 1.500 / 2.500 | 11,37 / 11,62 / 12,75 / 12,75 | 9.548 / 8.356 / 2.840 / 1.720 | 5.624 / 5.705 / 6.734 / 6.897 |
| Genehmigung Monate | 3 / 6 / 24 / 36 | 11,71 / 11,87 / 12,46 / 12,48 | 6.844 / 6.324 / 4.460 / 3.688 | 5.603 / 5.729 / 6.473 / 6.701 |
| Mietpreisbremse | aus / 0 % / 30 % / Einhaltung 100 % | 12,26 / 11,98 / 12,33 / 10,60 | 7.092 / 5.208 / 6.720 / 5.276 | 5.930 / 5.824 / 5.965 / 5.971 |
| Mietendeckel €/m² | 7 / 9,5 / 12 | 7,43 / 9,24 / 10,29 | 3.760 / 4.312 / 4.312 | 7.395 / 7.041 / 7.154 |
| Förderung je Wohnung | aus / 60.000 / 120.000 / 300.000 € | 12,39 / 12,23 / 12,06 / 11,35 | 2.944 / 3.688 / 5.604 / 16.096 | 6.441 / 6.211 / 5.916 / 6.155 |
| Bindungsdauer Jahre | 15 / 25 / 40 | 12,28 / 12,06 / 12,21 | 6.496 / 5.604 / 4.312 | 6.305 / 5.916 / 6.223 |
| Bauland | keins (nur Baulücken) / + Höfe / alles | 12,80 / 11,54 / 11,15 | 1.620 / 8.128 / 13.524 | 7.014 / 5.520 / 5.026 |
| Wohngeld | aus / ab 20 % Belastung | 11,93 / 12,38 | 5.232 / 5.976 | 5.871 / 6.109 |

Weitere Befunde: Höhere Einkommen senken die Mietbelastung des ärmsten Fünftels deutlich (30 % bei 0 % Wachstum, 21 % bei 6 %) und das Wohngeld. Beim Deckel steigen mit mehr „Verkauf an Selbstnutzer“ die entzogenen Wohnungen (3.500 → 9.700), mit mehr „Vergabe unter der Hand“ sinken die öffentlichen Inserate. Bei der Vergesellschaftung ändert die Entschädigung nur die Kosten (0,8 bis 5,1 Mrd. €), nicht die Zahl der Wohnungen; eine höhere Schwelle erfasst weniger Eigentümer und kostet weniger. Mehr Wohngeld lässt die Angebotsmieten leicht steigen: Ein Teil landet bei den Vermietern.

## 13c. Begleitfiguren
Vier ausgedachte Haushalte laufen als echte Haushalte im Modell mit; sie folgen denselben Regeln wie alle anderen (Suche, Bewerbung, Auswahl, Mieterhöhungen, Wohngeld). Ausgenommen sind nur Lebensereignisse, Eigentumskauf und Abwanderung, damit die Geschichte lesbar bleibt. Nach einer bestimmten Zahl erfolgloser Monate geben sie die Suche auf.

| Figur | Lage beim Start | Einkommen netto | höchstens für Kaltmiete |
|---|---|---|---|
| Lena Hoffmann, 19, Azubi | wohnt bei den Eltern, sucht ein kleines Apartment | 1.100 € (Vorgabe), bleibt gleich | 40 % [A] |
| Familie Yılmaz (Busfahrer, Pflegekraft, 2 Kinder) | zu viert in 50–60 m² Nachkriegsbau, sucht größer | 4.200 € [A] | 35 % [A] |
| Sandra Wójcik, 34, Erzieherin, alleinerziehend | wohnt übergangsweise bei ihrer Mutter, sucht 2–3 Zimmer | 2.100 € [A] | 35 % [A] |
| Renate Krause, 72, Rentnerin | seit 1989 im Altbau eines Konzerns, 85–105 m² | 1.450 € [A] | 40 % [A] |

Wer schon wohnt, übernimmt beim Start eine passende bestehende Wohnung samt Vertrag. Die Figuren sind nicht repräsentativ, sie veranschaulichen nur.

## 14. Bewusste Vereinfachungen
Kein eigener Eigentumsmarkt (nur Eigentumsbildung als Abgang aus dem Mietmarkt und Verkauf an Selbstnutzer), keine Nebenkosten (nur Nettokaltmiete), keine Indexmieten, kein Umland/Pendeln als Ausweg (Abwanderung ist der einzige Ausweg), keine Modernisierungsumlage, Mietspiegel stark vereinfacht, nur 6 Teilmärkte (räumlich sonst nur über Lagefaktoren). Selbstnutzer-Wohnungen (EFH) werden nicht als Haushalte simuliert, sie zählen nur zum Bestand.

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
