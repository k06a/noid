// Headless-Chrome harness used by the smoke test and by ad-hoc scripted play sessions.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHROME = process.env.CHROME || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium-browser', '/usr/bin/chromium',
].find(p => fs.existsSync(p));

export async function open(file = 'dist/dev.html', { w = 360, h = 640, dsf = 2, touch = true, lang = 'en', seed = null } = {}) {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox', '--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', `--lang=${lang}`],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h, deviceScaleFactor: dsf, hasTouch: touch, isMobile: touch });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + (e.stack || e.message)));
  page.on('console', m => { if (m.type() == 'error' || m.type() == 'warning') errors.push(m.type() + ': ' + m.text()); else if (process.env.VERBOSE) console.log('[page]', m.text()); });
  await page.evaluateOnNewDocument(l => { try { localStorage.setItem('noid_lang', JSON.stringify(l)); } catch (e) { } }, lang);
  if (seed) await page.evaluateOnNewDocument(o => { try { for (const k in o) localStorage.setItem(k, JSON.stringify(o[k])); } catch (e) { } }, seed);      // storage as a test wants it, before the game reads it
  if (process.env.NO_DS) await page.evaluateOnNewDocument(() => { delete window.DecompressionStream; });   // exercise the inflate fallback
  const [f, hash] = file.split('#');
  await page.goto(/^https?:/.test(file) ? file : pathToFileURL(path.join(root, f)).href + (hash ? '#' + hash : ''));
  fs.mkdirSync(path.join(root, 'shots'), { recursive: true });
  const shot = async name => { const p = path.join(root, 'shots', name + '.png'); await page.screenshot({ path: p }); return p; };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // logical (180 x H) -> viewport coordinates
  const toView = async (x, y) => page.evaluate((x, y) => { const r = document.getElementById('c').getBoundingClientRect(); const [w, h] = window.NOID.size; return [r.left + x / w * r.width, r.top + y / h * r.height]; }, x, y);
  const tap = async (x, y) => { const [vx, vy] = await toView(x, y); await page.touchscreen.tap(vx, vy); };
  return { browser, page, errors, shot, sleep, tap, toView };
}
