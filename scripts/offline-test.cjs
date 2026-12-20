// Prüft die fertige Einzeldatei dist/index.html ohne Netz über file://.
// Voraussetzung: Playwright mit Chromium (z. B. `npx playwright install chromium`).
// Aufruf: npm run test:offline
const path = require('path');
const { chromium } = require('playwright');

(async () => {
  const file = 'file://' + path.resolve(__dirname, '..', 'dist', 'index.html') + (process.env.Q || ''); // z. B. Q='?gl=1' erzwingt WebGL
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, offline: true });
  const page = await ctx.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push('Skriptfehler: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push('Konsole: ' + m.text()); });
  page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) problems.push('Netzzugriff: ' + r.url()); });

  await page.goto(file);
  await page.waitForSelector('#boot', { state: 'detached', timeout: 30000 });
  // Einstiegshilfe erscheint beim ersten Öffnen
  if (await page.getByRole('dialog', { name: 'So spielst du' }).count() === 0) problems.push('Einstiegshilfe fehlt');
  else await page.getByRole('button', { name: 'Los geht’s' }).click();
  const start = await page.locator('.tb-date').innerText();
  await page.getByRole('button', { name: 'Abspielen' }).click();
  await page.waitForTimeout(3000);
  await page.getByRole('button', { name: 'Pause' }).click();
  const end = await page.locator('.tb-date').innerText();
  if (start === end) problems.push(`Zeit läuft nicht (${start})`);
  const workers = page.workers().length;
  if (workers < 1) problems.push('Simulation läuft nicht im Web Worker');
  for (const tab of ['Stadt B', 'Vergleich', 'Stadt A']) {
    await page.getByRole('tab', { name: tab }).click();
    await page.waitForTimeout(800);
  }
  await page.getByRole('button', { name: 'So funktioniert das Modell' }).click();
  if (await page.getByText('Quellen', { exact: true }).count() === 0) problems.push('Modellseite ohne Quellen');
  await page.keyboard.press('Escape');
  await page.screenshot({ path: path.resolve(__dirname, '..', 'shots', 'offline-test.png') });
  await browser.close();

  console.log(`Monat ${start} -> ${end}, Web Worker: ${workers}`);
  if (problems.length) { console.error('FEHLER:\n' + problems.join('\n')); process.exit(1); }
  console.log('Offline-Test bestanden: keine Fehler, kein Netzzugriff.');
})();
