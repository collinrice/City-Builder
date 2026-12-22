/**
 * Redraws the app icon and launch screens into public/.
 * Needs Playwright and a running dev server: npm run dev, then node tools/make-assets.mjs
 */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const url = `${process.env.URL ?? 'http://localhost:5173'}/tools/assets.html`;
const sizes = [[375, 667, 2], [375, 812, 3], [390, 844, 3], [393, 852, 3], [402, 874, 3], [414, 896, 2], [414, 896, 3], [420, 912, 3], [428, 926, 3], [430, 932, 3], [440, 956, 3]];
mkdirSync('public/icons', { recursive: true });
mkdirSync('public/splash', { recursive: true });

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
await page.goto(url);
await page.waitForFunction(() => document.title === 'done');
const big = (await page.screenshot()).toString('base64');
for (const [size, name] of [[180, 'apple-touch-icon'], [192, 'icon-192'], [512, 'icon-512']]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>body{margin:0}img{display:block;width:100%}</style><img src="data:image/png;base64,${big}">`);
  await page.screenshot({ path: `public/icons/${name}.png` });
}
for (const [width, height, deviceScaleFactor] of sizes) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor });
  const p = await context.newPage();
  await p.goto(`${url}#splash`);
  await p.waitForFunction(() => document.title === 'done');
  await p.screenshot({ path: `public/splash/${width * deviceScaleFactor}x${height * deviceScaleFactor}.png` });
  await context.close();
}
await browser.close();
