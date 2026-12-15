// Einstellungen als lesbare Zeilen (für den Vergleich von Stadt A und B)
import { Settings } from '../sim/params';
import { fmt0, fmt1, fmt2 } from './format';
import { sharedCity } from './store';

export function settingRows(s: Settings): [string, string][] {
  const onoff = (on: boolean, text: string) => (on ? text : 'aus');
  return [
    ['Zuzug', `${fmt1(s.zuzug)} % / Jahr`],
    ['Einkommenswachstum', `${fmt1(s.einkommen)} % / Jahr`],
    ['Bauzins (Start)', `${fmt1(s.zins)} %`],
    ['Baukosten', `${fmt0(s.baukosten)} €/m²`],
    ['Bodenpreis', `${fmt0(s.boden)} €/m²`],
    ['Genehmigungsdauer', `${fmt0(s.genehmigung)} Monate${s.beschleunigen ? ', beschleunigt' : ''}`],
    ['Mietpreisbremse', onoff(s.bremse.on, `${fmt0(s.bremse.pct)} % über Vergleichsmiete, ${fmt0(s.bremse.compliance)} % halten sich daran`)],
    ['Mietendeckel', onoff(s.deckel.on, `${fmt2(s.deckel.cap)} €/m²${s.deckel.absenkung ? ', mit Absenkung' : ''}`)],
    ['Vergesellschaftung', onoff(s.vergesellschaftung.on, `ab ${fmt0(s.vergesellschaftung.schwelle)} Whg., ${fmt0(s.vergesellschaftung.entschaedigung)} % Entschädigung${s.vergesellschaftung.kredit ? ', Kredit' : ''}`)],
    ['Neubauförderung', onoff(s.foerderung.on, `${fmt0(s.foerderung.zuschuss)} € je Whg., ${fmt0(s.foerderung.bindung)} Jahre Bindung`)],
    ['Bauland', s.bauland.length ? `${s.bauland.length} ${s.bauland.length === 1 ? 'Fläche' : 'Flächen'}: ${s.bauland.map((p) => sharedCity.parcels[p]?.name ?? p).join(', ')}` : 'keins'],
    ['Wohngeld', onoff(s.wohngeld.on, `ab ${fmt0(s.wohngeld.grenze)} % Mietbelastung`)],
  ];
}
