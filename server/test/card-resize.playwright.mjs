// Exercise every ranked span without remounting the card on each resize.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { sampleDataFor } from './card-samples.mjs';
import { buildAsciiTileOverrideCss } from '../public/app/asciifin-ui.js';

const dir = fileURLToPath(new URL('../seed-artifacts/', import.meta.url));
const tiles = fs.readdirSync(dir).filter(f => f.endsWith('.json')).flatMap(f => JSON.parse(fs.readFileSync(dir + f)));
const spans = [[1,1],[2,1],[3,1],[1,2],[2,2],[3,2],[4,2],[6,2],[2,3],[3,3],[4,3],[2,4],[3,4],[4,4],[6,4]];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const issues = new Set();
let checked = 0;
try {
  const page = await browser.newPage();
  page.on('pageerror', e => issues.add(e.message));
  await page.route(/^https?:/, route => route.abort());
  for (let i = 0; i < tiles.length; i += 8) {
    const group = tiles.slice(i,i+8).map(t => ({ ...t, payload: sampleDataFor(t.slug) ?? t.defaultData ?? {} }));
    const report = await page.evaluate(async ({group,spans,crt}) => {
      document.body.replaceChildren();
      const frames = await Promise.all(group.map(t => new Promise(resolve => {
        const f = document.createElement('iframe');
        f.style.cssText = 'position:absolute;top:0;left:0;border:none';
        f.onload = () => resolve(f);
        f.srcdoc = '<!doctype html><style>*{box-sizing:border-box}'+t.css+'</style><style id="theme"></style><body>'+t.html+
          '<script>window.HERMES_DATA='+JSON.stringify(t.payload).replace(/</g,'\\u003c')+';'+t.js+'</script>';
        document.body.append(f);
      })));
      const errors = new Set();
      const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
      for (const width of [960,1280,1920]) {
        frames.forEach(f => f.contentDocument.getElementById('theme').textContent = width===960 ? crt : '');
        for (const [w,h] of spans) {
          for (const f of frames) {
            f.width = Math.round((width + 8)*w/6 - 8);
            f.height = Math.round((width*9/16 + 8)*h/4 - 8);
          }
          await frame(); await frame();
          frames.forEach((f,j) => {
            const doc = f.contentDocument;
            const fail = reason => errors.add(group[j].slug+' '+width+' '+w+'x'+h+' '+reason);
            if (!doc.body.innerText.trim() && !doc.querySelector('canvas,svg,img,video') && !doc.getAnimations().length) fail('blank');
            if (doc.documentElement.scrollWidth > doc.documentElement.clientWidth+2) fail('page overflow');
            for (const el of doc.querySelectorAll('.eyebrow,#heading,.vs-name,.ck-lbl,.tl-ttl,.mp-cell-ttl,.mp-cttl')) {
              if (!el.getClientRects().length || !el.textContent.trim()) continue;
              if (el.clientWidth < 2) fail('zero-width '+el.className);
              if (el.scrollWidth > el.clientWidth+2 && el.clientWidth) {
                const initial = el.scrollLeft;
                el.scrollLeft = 10;
                if (el.scrollLeft < 1) fail('unreachable heading '+el.className);
                el.scrollLeft = initial;
              }
            }
          });
        }
      }
      return [...errors];
    }, {group, spans, crt:buildAsciiTileOverrideCss(true,'amber')});
    report.forEach(e=>issues.add(e));
    checked += 3*spans.length*group.length;
    console.log(checked,'renders,',issues.size,'issues');
  }
} finally { await browser.close(); }
if (issues.size) {
  console.error([...issues].join('\n'));
  process.exitCode = 1;
}
