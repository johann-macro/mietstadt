import { test } from 'vitest';
import { writeFileSync } from 'node:fs';
import { VARIANTS, run, summary } from './sweep';
test.skipIf(!process.env.SWEEP)('Sweep Teil 2', () => {
  const out: Record<string, ReturnType<typeof summary>> = {};
  VARIANTS.forEach(([name, p], k) => { if (k % 4 === 2) out[name] = summary(run(p)); });
  writeFileSync((process.env.SWEEP_OUT ?? '/tmp') + '/sweep-2.json', JSON.stringify(out));
}, 3600000);
