// Translation check: finds every [english, russian] pair in the sources and reports, per language, what
// src/lang/<id>.json still lacks and what it has that the game no longer uses.
//
//   node tools/i18n.mjs            report
//   node tools/i18n.mjs --keys     print the English keys, one per line (the list a translator needs)
//   node tools/i18n.mjs --strict   exit 1 when anything is missing (not used in CI: a new string may ship in English)
//
// A string built around a number ('TIME IN ' + n + ' MIN?') is keyed with # in place of the number: 'TIME IN # MIN?'.
// Keys starting with @ are settings of a language, not text: '@art' is the order of an artifact's name.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = ['late/fp3d.js', 'core/font.js'];          // the 3D cockpit is switched off for now: its strings stay English + Russian
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'src/manifest.json'), 'utf8'));
export function keys() {
  const out = new Set();
  for (const f of manifest.chunks.flatMap(c => c.files)) {
    if (SKIP.includes(f)) continue;
    const src = fs.readFileSync(path.join(root, 'src', f), 'utf8');
    // 'EN' [+ v + 'EN']…, 'RU…'
    const re = /(['"])((?:\\.|(?!\1).)*)\1((?:\s*\+\s*[\w.]+\s*\+\s*'(?:\\.|[^'])*')*)\s*,\s*(['"])((?:\\.|(?!\4).)*)\4/g;
    let m;
    while ((m = re.exec(src))) {
      if (!/[А-Яа-яЁё]/.test(m[5])) continue;
      let en = m[2];
      if (m[3]) en += m[3].replace(/\s*\+\s*[\w.]+\s*\+\s*'((?:\\.|[^'])*)'/g, '#$1');
      en = en.replace(/\\(.)/g, '$1');
      if (/[A-Z]/.test(en) && !/[А-Яа-яЁё]/.test(en)) out.add(en);
    }
  }
  return [...out];
}
if (process.argv[1] && path.resolve(process.argv[1]) == fileURLToPath(import.meta.url)) {
  const ks = keys(), args = new Set(process.argv.slice(2));
  if (args.has('--keys')) { console.log(ks.join('\n')); process.exit(0); }
  const dir = path.join(root, 'src/lang');
  let bad = 0;
  const fold = new Set(ks.flatMap(k => [k, k.replace(/\d+/g, '#')]));
  console.log(`${ks.length} strings in the sources`);
  for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
    const d = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    const has = k => d[k] || d[k.replace(/\d+/g, '#')];
    const missing = ks.filter(k => !has(k)), extra = Object.keys(d).filter(k => k[0] != '@' && !fold.has(k));
    bad += missing.length;
    console.log(`${f.slice(0, -5).padEnd(4)} ${String(ks.length - missing.length).padStart(4)} / ${ks.length}` + (missing.length ? `   missing: ${missing.slice(0, 6).join(' | ')}${missing.length > 6 ? ' …' : ''}` : '') + (extra.length ? `   unused: ${extra.slice(0, 6).join(' | ')}${extra.length > 6 ? ' …' : ''}` : ''));
  }
  if (bad && args.has('--strict')) process.exit(1);
}
