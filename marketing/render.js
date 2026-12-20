// Renders ad.html frame by frame into PNGs: node render.js <lang> <outdir> [fps] [only-times...]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const [lang = 'en', out = 'frames', fpsArg = '30', ...only] = process.argv.slice(2);
  const fps = Number(fpsArg);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  await p.goto('file://' + path.resolve(__dirname, 'ad.html') + '?lang=' + lang);
  await p.waitForTimeout(500);
  const dur = await p.evaluate(() => window.DURATION);
  const times = only.length ? only.map(Number) : Array.from({ length: Math.round(dur * fps) }, (_, i) => i / fps);
  require('fs').mkdirSync(out, { recursive: true });
  for (let i = 0; i < times.length; i++) {
    await p.evaluate((t) => window.render(t), times[i]);
    await p.screenshot({ path: `${out}/f${String(i).padStart(4, '0')}.png` });
  }
  await b.close();
})();
