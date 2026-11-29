// Scripted play session against the dev build: node tools/play.mjs "<js to run in page>" name t1,t2,... [w h] [lang]
import { open } from './harness.mjs';
const [, , setup = '', name = 'play', times = '1,3', w = '360', h = '640', lang = 'en'] = process.argv;
const t = await open('dist/dev.html', { w: +w, h: +h, dsf: 2, touch: false, lang });
await t.sleep(700);
await t.page.evaluate(`(()=>{${setup}
  window.__bot=setInterval(()=>{ if(typeof balls=='undefined')return;
    const b=balls.filter(b=>!b.stuck&&!b.hole&&b.vy>0).sort((a,b)=>b.y-a.y)[0];
    if(b) inp.mx=b.x+Math.sin(performance.now()/250)*5; else if(drops.length) inp.mx=drops[0].x;
    if(!window.__nofire) inp.keys.Space=1; },16);
})()`);
let last = 0, i = 0;
for (const s of times.split(',').map(Number)) {
  await t.sleep((s - last) * 1000); last = s;
  await t.shot(`${name}-${i++}`);
  console.log(s + 's', JSON.stringify(await t.page.evaluate(() => window.NOID.info())));
}
await t.browser.close();
if (t.errors.length) { console.error([...new Set(t.errors)].slice(0, 12).join('\n')); process.exit(1); }
