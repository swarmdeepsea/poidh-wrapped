// node tools/shots.mjs <baseUrl> <outDir> [path...]  -> 1440px and 390px screenshots
import { chromium } from 'playwright';
const [base, out, ...paths] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/Users/safwaan/Library/Caches/ms-playwright/chromium-1259/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing' });
for (const p of paths.length ? paths : ['/']) {
  for (const [w, h, tag] of [[1440, 900, 'desktop'], [390, 844, 'mobile']]) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: tag === 'mobile' ? 2 : 1 });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    await page.goto(base + p, { waitUntil: 'networkidle' }).catch((e) => errs.push(e.message));
    await page.waitForTimeout(Number(process.env.WAIT || 2200));
    const name = (p === '/' ? 'home' : p.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '').slice(0, 40)) + (process.env.SUFFIX || '');
    await page.screenshot({ path: `${out}/${name}-${tag}.png`, fullPage: process.env.FULL === '1' });
    if (errs.length) console.log(p, tag, 'ERRORS:', errs.slice(0, 5).join(' | '));
    await page.close();
  }
}
await browser.close();
console.log('done');
