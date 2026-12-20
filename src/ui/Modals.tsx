// Dialoge: „So spielst du“ (Einstiegshilfe) und „So funktioniert das Modell“ (Regeln, Annahmen, Quellen).
import { X } from 'lucide-react';
import { ReactNode, useEffect, useRef } from 'react';
import { HT_NAMES, MEDIAN } from '../sim/model';
import { DEFAULTS, K } from '../sim/params';
import { fmt0, fmt1 } from './format';
import { sharedCity, useStore } from './store';

function Modal({ title, wide, onClose, children, foot }: { title: string; wide?: boolean; onClose: () => void; children: ReactNode; foot?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const kd = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', kd, true);
    return () => { window.removeEventListener('keydown', kd, true); prev?.focus?.(); };
  }, [onClose]);
  return (
    <div className="modal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={wide ? 'modal wide' : 'modal'} role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" aria-label="Schließen" title="Schließen (Esc)" onClick={onClose}><X size={16} /></button>
        </div>
        <div className="modal-body">{children}</div>
        {foot && <div className="modal-foot">{foot}</div>}
      </div>
    </div>
  );
}

const Q = () => <span className="tag" title="aus einer Quelle (siehe unten)">Q</span>;
const A = () => <span className="tag" title="Modellannahme: geschätzt, kein gemessener Wert">A</span>;

// ---------- So spielst du ----------
export function HelpModal() {
  const show = useStore((s) => s.showHelp);
  if (!show) return null;
  const close = () => { localStorage.setItem('mietstadt-hilfe', 'gesehen'); useStore.getState().set({ showHelp: false }); };
  return (
    <Modal title="So spielst du" onClose={close} foot={<button className="btn primary" onClick={close}>Los geht’s</button>}>
      <p>Mietstadt ist eine erfundene Großstadt mit rund 240.000 Einwohnern. Du bist die Stadtregierung und entscheidest über die Wohnungspolitik. Haushalte suchen Wohnungen, Vermieter setzen Mieten fest, Investoren rechnen, ob sich Bauen lohnt. Was dabei herauskommt, ist nicht vorgegeben, sondern ergibt sich aus diesen Entscheidungen.</p>
      <ol className="steps">
        <li><b>Zeit laufen lassen.</b> Unten auf der Karte <span className="kbd">▶</span> klicken oder die <span className="kbd">Leertaste</span> drücken. Eine Simulation läuft 15 Jahre (2027 bis 2041). 1×, 4× und 16× heißt: so viele Monate pro Sekunde.</li>
        <li><b>Eingreifen.</b> Links findest du Szenarien, Markt-Regler und politische Instrumente (zum Aufklappen). Änderungen gelten ab dem nächsten Monat. Freie Flächen und Höfe weist du unter „Bauland“ aus, per Liste oder per Klick auf die Karte.</li>
        <li><b>Hinschauen.</b> Rechts wählst du Kartenebenen, etwa Miete oder Bewerber pro Wohnung. Ein Klick auf ein Gebäude zeigt, wer dort wohnt und welche Regeln gelten. Unten stehen die Diagramme.</li>
        <li><b>Zurückspulen.</b> Mit der Zeitleiste unten auf der Karte springst du zurück. Änderst du dann etwas, rechnet die Stadt ab diesem Monat neu.</li>
        <li><b>Vergleichen.</b> Stadt A und Stadt B sind dieselbe Stadt. Stell sie unterschiedlich ein und schau im Reiter „Vergleich“, was der Unterschied bewirkt.</li>
        <li><b>Personen begleiten.</b> Rechts oben: vier Haushalte in sehr unterschiedlicher Lage, von Lena (Auszubildende, 1.100 € netto, sucht ihre erste Wohnung) bis Renate (72, wohnt seit 1989 in derselben Altbauwohnung). Du siehst, wie es ihnen mit deiner Politik ergeht.</li>
      </ol>
      <p className="muted">Karte bewegen: ziehen, Pfeiltasten/WASD oder auf dem Trackpad mit zwei Fingern wischen. Zoomen: Mausrad oder auf dem Trackpad zwei Finger auseinanderziehen. Die Fragezeichen neben den Reglern erklären, was sie tun. „A“ heißt Modellannahme.</p>
      <p className="muted">Mietstadt ist ein Lernmodell, keine Prognose. Wie es rechnet, steht oben unter „So funktioniert das Modell“.</p>
    </Modal>
  );
}

// ---------- So funktioniert das Modell ----------
export function ModelModal() {
  const show = useStore((s) => s.showModel);
  if (!show) return null;
  const close = () => useStore.getState().set({ showModel: false });
  const nB = sharedCity.buildings.filter((b) => !b.planned).length;
  const nU = sharedCity.buildings.reduce((a, b) => a + (b.planned ? 0 : b.units), 0);
  const src: Record<number, boolean> = { 1: true, 2: true, 3: true, 4: true };
  const wish = ['30 m²', '50 m²', '70 m²', '75 m²', '90–110 m²', '60 m²'];
  return (
    <Modal title="So funktioniert das Modell" wide onClose={close}>
      <p className="lead"><b>Lernmodell, keine Prognose.</b> Mietstadt ist erfunden. Die Ergebnisse zeigen Zusammenhänge und Richtungen, keine Vorhersagen für echte Städte. Werte mit <Q /> stammen aus einer Quelle, Werte mit <A /> sind Modellannahmen: geschätzt, damit die Stadt plausibel startet.</p>

      <h3>Die Idee: rechnen von unten</h3>
      <p>Es gibt keine Formel für „die Miete“. Das Modell simuliert einzelne Wohnungen und Haushalte. Jeden Monat entscheidet jeder Haushalt, ob er umziehen will und kann. Jeder Vermieter entscheidet, welche Miete er verlangt und wen er nimmt. Jeder Investor prüft, ob sich ein Neubau lohnt. Mietniveau, Wohnungsmangel und „wer umzieht, zahlt drauf“ entstehen aus diesen Einzelentscheidungen.</p>
      <p>Gleiche Einstellungen ergeben immer dasselbe Ergebnis. Deshalb lassen sich Stadt A und Stadt B fair vergleichen: Unterschiede kommen nur von den Einstellungen.</p>

      <h3>Größe und Maßstab</h3>
      <p>Die Karte hat {sharedCity.n} × {sharedCity.n} Felder und {fmt0(nB)} Gebäude mit {fmt0(nU)} simulierten Wohnungen. <b>1 Wohnung im Modell steht für {K.SCALE} echte Wohnungen</b> <A />. Alle Zahlen in der App sind auf echte Größen hochgerechnet, also rund {fmt0(Math.round((nU * K.SCALE) / 1000) * 1000)} Wohnungen. Die Uhr startet im Januar {K.START_YEAR}. Davor läuft eine Vorgeschichte, damit alte und neue Verträge unterschiedlich teuer sind.</p>

      <h3>Wer wohnt in Mietstadt?</h3>
      <table>
        <thead><tr><th>Haushaltstyp</th><th>Median Nettoeinkommen / Monat</th><th>Wunschgröße <A /></th></tr></thead>
        <tbody>
          {HT_NAMES.map((n, i) => <tr key={n}><td>{n}</td><td>{fmt0(MEDIAN[i])} € {src[i] ? <Q /> : <A />}</td><td>{wish[i]}</td></tr>)}
        </tbody>
      </table>
      <p>Einkommen streuen um den Median: viele mittlere, wenige hohe. Jeder Haushalt zahlt höchstens 25 bis 45 % seines Einkommens Kaltmiete <A />. Neue Haushalte ziehen zu ({fmt1(DEFAULTS.zuzug)} % pro Jahr, Regler), andere ziehen weg, bekommen Kinder oder trennen sich <A />. Wer ohne eigene Wohnung zwölf Monate erfolglos sucht, verlässt die Stadt: das ist die „Abwanderung wegen Wohnungsmangel“.</p>

      <h3>Wie entsteht die Miete?</h3>
      <ul>
        <li><b>Angebotsmiete:</b> Wird eine Wohnung frei, verlangt der Vermieter einen Preis nach Lage, Zustand, Größe und dem aktuellen Marktniveau.</li>
        <li><b>Marktniveau:</b> Bewerben sich auf ein Inserat mehr Leute als üblich (6) <A />, verlangen Vermieter beim nächsten Mal etwas mehr, sonst weniger. Das gibt es getrennt für sechs Teilmärkte (drei Lagen, Bestand und Neubau).</li>
        <li><b>Bewerbung:</b> Suchende bewerben sich auf bis zu 8 Wohnungen pro Monat, die sie bezahlen können und die zu ihnen passen <A />.</li>
        <li><b>Auswahl:</b> Private Vermieter nehmen eher, wer viel und sicher verdient. Städtische Gesellschaft und Genossenschaft wählen eher nach Bedarf oder Los <A />. Ist der Preis gedeckelt, bewerben sich viele, und Gutverdienende setzen sich häufiger durch.</li>
        <li><b>Bestandsmieten:</b> Laufende Mieten dürfen höchstens bis zur Vergleichsmiete steigen und höchstens 15 % in drei Jahren (Kappungsgrenze, vereinfacht). Die Vergleichsmiete ist ein vereinfachter Mietspiegel aus den Verträgen der letzten sechs Jahre.</li>
      </ul>

      <h3>Warum ziehen Leute nicht um?</h3>
      <p>Wer seit Jahren in einer günstigen Wohnung lebt, vergleicht seine alte Miete mit den heutigen Angebotsmieten. Ist der Abstand groß, findet er nichts, das sich lohnt, und bleibt, auch wenn die Wohnung zu groß oder zu klein ist. Dieser „Lock-in“ ist nicht eingebaut. Er folgt aus dem Abstand zwischen alten und neuen Mieten.</p>

      <h3>Wann wird gebaut?</h3>
      <p>Investoren prüfen jedes Quartal das ausgewiesene Bauland. Sie bauen, wenn die Mieteinnahmen nach Kosten mindestens so viel bringen wie der Bauzins plus ein Risikoaufschlag, abzüglich des erwarteten Mietanstiegs <A />. Danach dauert es Genehmigung ({DEFAULTS.genehmigung} Monate, Regler) plus {K.BUILD_MONTHS} Monate Bauzeit <A />. Ohne Bauland wird nicht gebaut: Die Politik kann Bauen ermöglichen, aber nicht befehlen. Neubau ist von Mietpreisbremse und Mietendeckel ausgenommen.</p>

      <h3>Die Instrumente</h3>
      <ul>
        <li><b>Mietpreisbremse:</b> Neue Verträge höchstens 10 % über der Vergleichsmiete <Q />, Neubau ausgenommen <Q />. Nur ein Teil der Vermieter hält sich daran (Regler, Standard 70 %) <A />.</li>
        <li><b>Mietendeckel:</b> Feste Obergrenze für Wohnungen vor 2014, Bestandsmieten eingefroren, wahlweise Absenkung über 120 % der Grenze (nach Berliner Vorbild). Vermieter reagieren: Sie verkaufen an Selbstnutzer, sparen an der Instandhaltung und geben Wohnungen unter der Hand weiter <A />.</li>
        <li><b>Vergesellschaftung:</b> Eigentümer mit mehr als 3.000 Wohnungen werden gegen Entschädigung enteignet, die Wohnungen gehen an die städtische Gesellschaft. Die Zahl der Wohnungen ändert sich dadurch nicht.</li>
        <li><b>Neubauförderung:</b> Zuschuss je Sozialwohnung (Standard {fmt0(DEFAULTS.foerderung.zuschuss)} €) gegen eine Mietbindung (Standard {DEFAULTS.foerderung.bindung} Jahre) <A />. Der Investor wählt, ob gefördert oder frei finanziert mehr bringt.</li>
        <li><b>Bauland und schnellere Genehmigungen:</b> per Klick auf freie Flächen; „beschleunigen“ halbiert die Genehmigungsdauer.</li>
        <li><b>Wohngeld:</b> Haushalte mit niedrigem Einkommen bekommen einen Teil der Miete erstattet, wenn sie mehr als 30 % ihres Einkommens zahlen (Regler) <A />. Wohngeld zahlen Bund und Land, deshalb steht es im Kostenzähler in einer eigenen Zeile.</li>
      </ul>

      <h3>Was zählt der Kostenzähler?</h3>
      <p><b>Stadt:</b> Neubauförderung (bei Baubeginn), Entschädigung bei Vergesellschaftung und Zinsen auf den Kredit dafür. <b>Bund und Land:</b> Wohngeld. Beide Zeilen zeigen die letzten 12 Monate und die Summe seit Start, in echten Euro.</p>

      <h3>Wie gut passt das Modell?</h3>
      <p>Das Modell wurde nicht auf Zielwerte eingestellt, sondern nur mit Quellen verglichen. Die Richtung stimmt überall, die Stärke nicht immer:</p>
      <table>
        <thead><tr><th>Größe</th><th>Modell</th><th>Quelle</th></tr></thead>
        <tbody>
          <tr><td>Angebotsmiete über Bestandsmiete, ohne Eingriffe</td><td>23 %</td><td>rund 36 % bundesweit (Haus & Grund 2026)</td></tr>
          <tr><td>Mietendeckel: neue Inserate</td><td>−34 %</td><td>etwa halbiert (DIW 2021)</td></tr>
          <tr><td>Mietendeckel: Angebotsmiete</td><td>−21 %</td><td>−7 bis −11 % (DIW 2021). Im Modell stärker, weil fast der ganze Bestand gedeckelt ist.</td></tr>
          <tr><td>Entschädigung je Wohnung bei Vergesellschaftung</td><td>rund 78.000 €</td><td>36.000–82.000 € (Haufe 2026)</td></tr>
        </tbody>
      </table>

      <h3>Was das Modell bewusst weglässt</h3>
      <p>Kaufmarkt (außer Verkauf an Selbstnutzer), Nebenkosten (alle Mieten sind nettokalt), Indexmieten, Modernisierungsumlage, Umland und Pendeln (Wegzug ist der einzige Ausweg). Der Mietspiegel ist stark vereinfacht. Selbst genutzte Einfamilienhäuser zählen zum Bestand, ihre Bewohner werden aber nicht als Haushalte simuliert.</p>

      <h3>Quellen</h3>
      <ul className="sources">
        <li>Statistisches Bundesamt (Destatis): EU-SILC 2025, Tabelle „Einkommen nach Einkommensarten und Haushaltstyp“, Median des monatlichen Haushaltsnettoeinkommens: Alleinlebende 1.958 €, Paare ohne Kind 4.000 €, Alleinerziehende 2.872 €, Paare mit Kind(ern) 5.502 €. <a href="https://www.destatis.de/DE/Themen/Gesellschaft-Umwelt/Einkommen-Konsum-Lebensbedingungen/Lebensbedingungen-Armutsgefaehrdung/Tabellen/einkommen-einkommensarten-typ-2.html" target="_blank" rel="noreferrer">destatis.de</a>. Bei Destatis zählen zu „Alleinlebende“ auch Studierende und Rentner. Das Modell führt diese als eigene Typen mit Modellannahmen.</li>
        <li>Statistisches Bundesamt (2026): 206.600 fertiggestellte Wohnungen 2025, niedrigster Wert seit 2012.</li>
        <li>Grimm/zu Eicken, Haus & Grund (2026): Angebotsmieten rund 36 % über Bestandsmieten; Mietbelastung Alleinlebender 27,6 % bei Neuanmietung, 20,3 % im Bestand.</li>
        <li>DIW Berlin (2018): Mietpreisbremse wirkt nur nach starkem Mietanstieg, einmalig rund −3 %, kein Hinweis auf weniger Neubau.</li>
        <li>Hahn/Kholodilin/Waltl, DIW Wochenbericht 8/2021: Mietendeckel in Berlin, regulierte Angebotsmieten 7–11 % niedriger, Inserate etwa halbiert.</li>
        <li>Sagner/Voigtländer, IW (2026): Lock-in; Mietinserate seit 2022 bundesweit rund 12 % weniger.</li>
        <li>Institut der deutschen Wirtschaft (2022): Bauzinsen 2022 auf rund 3 % verdreifacht.</li>
        <li>Deutscher Bundestag (2026): 27.283 neu geförderte Sozialwohnungen 2025, jährlich rund 55.000 aus der Bindung (Schätzung).</li>
        <li>Bundesregierung (2025): Mietpreisbremse bis Ende 2029, 10 % über Vergleichsmiete, Neubau nach 1.10.2014 ausgenommen.</li>
        <li>Haufe (2026): Berliner Vergesellschaftungs-Rahmengesetz; Entschädigung 8–18 Mrd. € für rund 220.000 Wohnungen (Schätzung der Initiative).</li>
        <li>Steiner, FU Berlin (2023); Baumgartinger/Jäger (2026): Wiener Gemeindebau, niedrigere Wohnkostenbelastung, aber vor allem höhere Einkommen profitieren.</li>
      </ul>
      <p className="muted">Alle Regeln und Werte im Detail stehen in der Datei MODEL.md im Projekt.</p>
    </Modal>
  );
}
