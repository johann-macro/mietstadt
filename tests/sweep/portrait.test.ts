import { test } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from 'react-dom/server';
import { writeFileSync } from 'node:fs';
import { Portrait } from '../../src/ui/Portrait';
import { PERSONAS } from '../../src/sim/personas';
test.skipIf(!process.env.PORTRAIT)('portraits', () => {
  const html = '<body style="margin:0;background:#fff;display:flex;gap:16px;padding:16px">' + renderToStaticMarkup(createElement('div', { style: { display: 'flex', gap: 16 } }, ...PERSONAS.map((p) => createElement(Portrait, { p, size: 220, key: p.id })))) + '</body>';
  writeFileSync(process.env.PORTRAIT!, html);
});
