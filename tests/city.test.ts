import { describe, expect, test } from 'vitest';
import { cityStats, generateCity } from '../src/city/generate';
import { Ground, Owner, isResidential } from '../src/city/types';

describe('Modellstadt', () => {
  const c = generateCity(20261220); // Seed der App
  const st = cityStats(c);

  test('ist deterministisch (gleicher Seed, gleiche Stadt)', () => {
    const c2 = generateCity(20261220);
    expect(Array.from(c2.ground)).toEqual(Array.from(c.ground));
    expect(c2.buildings.map((b) => [b.x, b.y, b.type, b.units, b.owner])).toEqual(c.buildings.map((b) => [b.x, b.y, b.type, b.units, b.owner]));
  });

  // Vorgabe „grob 1.500 bis 3.000“: bestehende Gebäude plus die geplanten auf den Bauflächen
  test('hat grob 1.500 bis 3.000 Gebäude und rund 30.000 simulierte Wohnungen', () => {
    expect(st.buildings).toBeGreaterThanOrEqual(1400);
    expect(c.buildings.length).toBeGreaterThanOrEqual(1500);
    expect(st.buildings).toBeLessThanOrEqual(3000);
    expect(st.units).toBeGreaterThan(28000);
    expect(st.units).toBeLessThan(32000);
  });

  test('enthält Fluss, Meer, Strand, Brücken, Bahn, Hügel und freie Flächen', () => {
    const has = (g: Ground) => c.ground.some((v) => v === g);
    for (const g of [Ground.River, Ground.Sea, Ground.Beach, Ground.Rail, Ground.Park, Ground.Free]) expect(has(g)).toBe(true);
    expect(c.bridge.reduce((a, b) => a + b, 0)).toBeGreaterThan(6);
    expect(Math.max(...c.height)).toBeGreaterThanOrEqual(3);
    expect(c.parcels.length).toBeGreaterThanOrEqual(6);
  });

  test('zwei Konzerne über, einer unter der Schwelle von 3.000 echten Wohnungen', () => {
    const real = (o: Owner) => c.buildings.filter((b) => b.owner === o).reduce((a, b) => a + b.units, 0) * 4;
    expect(real(Owner.KonzernA)).toBeGreaterThan(3000);
    expect(real(Owner.KonzernB)).toBeGreaterThan(3000);
    expect(real(Owner.KonzernC)).toBeLessThan(3000);
  });

  test('Lagequalität liegt zwischen 0 und 1 und ist im Zentrum höher als am Rand', () => {
    const res = c.buildings.filter((b) => isResidential(b.type));
    for (const b of res) { expect(b.lage).toBeGreaterThanOrEqual(0); expect(b.lage).toBeLessThanOrEqual(1); }
    const mid = c.lage[28 * 64 + 28], edge = c.lage[50 * 64 + 4];
    expect(mid).toBeGreaterThan(edge);
  });
});
