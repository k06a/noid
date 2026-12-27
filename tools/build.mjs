// Single-file packer for NOID.
//
//   node tools/build.mjs          -> dist/index.html  (minified, Zopfli-packed, streamed chunks)
//   node tools/build.mjs --dev    -> dist/dev.html    (readable inline sources, same chunk order)
//   node tools/build.mjs --fast   -> fewer Zopfli iterations (quick local iteration)
//
// Layout of the produced file (strictly in order of use, so the game boots while
// the rest of the document is still streaming in):
//
//   <head> css </head> <canvas> <script>boot loader</script>
//   <script>N("…chunk 1: engine + title…")</script>
//   <script>N("…chunk 2: gameplay…")</script>
//   <script>N("…chunk 3: bosses + music…")</script>
//
// Every chunk is: sources -> terser (shared top-level name cache) -> Zopfli raw
// deflate -> base64. The loader inflates with DecompressionStream('deflate-raw').
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const DEV = args.has('--dev');
const FAST = args.has('--fast');

const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'src/manifest.json'), 'utf8'));
const read = f => fs.readFileSync(path.join(root, 'src', f), 'utf8');

// package.json is the source of truth for the version; git describe only adds detail
// (commits since the tag, -dirty) when the latest tag is this same version. Older tags
// must not win, or the game shows a stale version and the Update button never fires.
let version = 'v' + pkg.version;
try {
  const d = execSync('git describe --tags --always --dirty', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  if (d == version || d.startsWith(version + '-')) version = d;
} catch { /* not a git checkout */ }
if (process.env.NOID_VERSION) version = process.env.NOID_VERSION;      // tests build two "releases" of the same sources
const dist = path.resolve(root, process.env.NOID_OUT || 'dist');

// release notes (notes.json, newest first): the latest few are baked into the game and served in build.json
const notes = JSON.parse(fs.readFileSync(path.join(root, 'notes.json'), 'utf8')).slice(0, 8);
if (notes[0].v != pkg.version) console.warn(`! notes.json starts at ${notes[0].v} but package.json says ${pkg.version}`);
const subst = s => s.replaceAll('__VERSION__', version).replace('__NOTES__', () => JSON.stringify(notes));
const chunks = manifest.chunks.map(c => ({
  name: c.name,
  src: subst(c.files.map(f => `// ---- ${f}\n${read(f)}`).join('\n')),
}));

// translations: src/lang/<id>.json, each { "ENGLISH TEXT": "translation" }. Packed as tab-separated lines: the keys
// once, then one line of values per language in the same order; an empty value means "not translated, show English".
const langDir = path.join(root, 'src/lang');
const langs = fs.readdirSync(langDir).filter(f => f.endsWith('.json')).sort().map(f => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(langDir, f), 'utf8'))]);
const langKeys = [...new Set(langs.flatMap(([, d]) => Object.keys(d)))].sort();
const clean = v => ('' + (v || '')).replace(/[\t\n]/g, ' ');
const langPack = ['', ...langKeys].join('\t') + '\n' + langs.map(([id, d]) => [id, ...langKeys.map(k => clean(d[k]))].join('\t')).join('\n');

let html = read('boot.html');
let boot = subst(read('boot.js'));
let scripts = '';
const report = [];

if (DEV) {
  scripts = chunks.map((c, i) =>
    `<script>'use strict';\n${c.src.replaceAll('</script', '<\\/script')}\n</script>\n<script>__chunk(${i + 1})</script>` +
    (i ? '' : `\n<script>window.__lang = ${JSON.stringify(langPack).replaceAll('</', '<\\/')}; __langReady();</script>`)).join('\n');
} else {
  const { minify } = await import('terser');
  const zopfli = (await import('@gfx/zopfli')).default;
  const nameCache = {};
  const opts = () => ({
    ecma: 2020,
    compress: { passes: 2, toplevel: false, unsafe_math: true, pure_getters: true, drop_debugger: true },
    mangle: { toplevel: true, reserved: ['N', 'NOID'] },   // N is the loader's entry point: no game symbol may take that name
    nameCache,
    format: { comments: false, ascii_only: false },
  });
  // pass 1: whole program, only to give every top-level symbol one stable short name
  await minify(chunks.map(c => c.src).join('\n'), opts());
  boot = (await minify(boot, { ecma: 2020, compress: { passes: 2 }, mangle: true })).code;
  for (const c of chunks) {
    const min = (await minify("'use strict';" + c.src, opts())).code;
    const raw = Buffer.from(min, 'utf8');
    const packed = Buffer.from(await zopfli.deflateAsync(raw, { numiterations: FAST ? 3 : 40, blocksplitting: true }));
    report.push([c.name, Buffer.byteLength(c.src), raw.length, packed.length]);
    scripts += `<script>N("${packed.toString('base64')}")</script>\n`;
    if (c == chunks[0]) {
      const lp = Buffer.from(await zopfli.deflateAsync(Buffer.from(langPack, 'utf8'), { numiterations: FAST ? 3 : 40, blocksplitting: true }));
      report.push(['lang', Buffer.byteLength(langPack), Buffer.byteLength(langPack), lp.length]);
      scripts += `<script>NL("${lp.toString('base64')}")</script>\n`;
    }
  }
}

const assets = path.join(root, 'assets');
const home = (pkg.homepage || '').replace(/\/?$/, '/');
html = html.replaceAll('__FAVICON__', fs.readFileSync(path.join(assets, 'favicon.png')).toString('base64')).replaceAll('__HOME__', home);
html = html.replace('/*BOOT*/', () => boot).replace('<!--CHUNKS-->', () => scripts).replaceAll('__VERSION__', version);
if (!DEV) html = html.replace(/\n\s*/g, '\n').replace(/>\n</g, '><');

fs.mkdirSync(dist, { recursive: true });
const out = path.join(dist, DEV ? 'dev.html' : 'index.html');
fs.writeFileSync(out, html);
for (const f of ['icon-180.png', 'icon-512.png', 'preview.png']) fs.copyFileSync(path.join(assets, f), path.join(dist, f));

// the service worker that stores the game for offline starts and offline updates (see src/sw.js)
fs.writeFileSync(path.join(dist, 'sw.js'), DEV ? read('sw.js') : (await (await import('terser')).minify(read('sw.js'), { ecma: 2020, compress: { passes: 2 }, mangle: true })).code);

// NOID Math, the bomb in an expression: a page of its own, served as it lies in math/ (no packing)
fs.cpSync(path.join(root, 'math'), path.join(dist, 'math'), { recursive: true });
// its scripts carry a mark of their contents, so a browser never runs an old one from its cache under a new page
{
  const page = path.join(dist, 'math', 'index.html');
  fs.writeFileSync(page, fs.readFileSync(page, 'utf8').replace(/<script src="([\w.]+)">/g, (_, f) => `<script src="${f}?v=${zlib.crc32(fs.readFileSync(path.join(dist, 'math', f))).toString(36)}">`));
}

// numbers for the README badges (served next to the game)
if (!DEV) {
  const bytes = Buffer.byteLength(html), gz = zlib.gzipSync(html, { level: 9 }).length;
  fs.writeFileSync(path.join(dist, 'build.json'), JSON.stringify({
    version, bytes, gzip: gz, kb: +(bytes / 1024).toFixed(1), gzipKb: +(gz / 1024).toFixed(1), notes,
    chunks: report.map(([name, src, min, zopfli]) => ({ name, src, min, zopfli })),
  }));
}
const kb = n => (n / 1024).toFixed(1).padStart(7) + ' kB';
console.log(`NOID ${version} -> ${path.relative(root, out)}`);
for (const [n, s, m, z] of report) console.log(`  ${n.padEnd(6)} src ${kb(s)}  min ${kb(m)}  zopfli ${kb(z)}`);
console.log(`  total  ${kb(html.length)}   (over the wire, gzip: ${kb(zlib.gzipSync(html, { level: 9 }).length)})`);
