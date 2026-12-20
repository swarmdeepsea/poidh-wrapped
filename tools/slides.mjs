// node tools/slides.mjs <url> <outPrefix> [width] [height] -> one screenshot per story slide + the summary
import { chromium } from 'playwright';
const [url, prefix, w = 390, h = 844] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/Users/safwaan/Library/Caches/ms-playwright/chromium-1259/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing' });
const page = await browser.newPage({ viewport: { width: +w, height: +h }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
await page.goto(url, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
for (let i = 0; i < Number(process.env.N || 13); i++) {
  await page.screenshot({ path: `${prefix}-${String(i).padStart(2, '0')}.png` });
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(700);
}
await page.keyboard.press('Escape');
await page.waitForTimeout(800);
await page.screenshot({ path: `${prefix}-summary.png`, fullPage: true });
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
