const { chromium } = require('playwright');
const dir = process.argv[2];
(async () => {
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, baseURL: 'http://127.0.0.1:3000' });
  await ctx.grantPermissions(['camera', 'microphone']);
  await ctx.addInitScript(() => {
    window.clipeoDesktop = {
      platform: 'darwin',
      info: async () => ({ version: '2.1.1', platform: 'darwin', arch: 'x64', rosetta: false, videos: '/Users/ana/Movies/Clipeo' }),
      siteInfo: async () => null,
      checkUpdate: async () => window.__up, updateState: async () => window.__up,
      update: async () => null, onUpdate: (fn) => { window.__upfn = fn; return () => {}; },
      supportReport: async () => ({ file: 'x.txt' }), diagnose: async () => null,
      saveReaction: async () => ({ file: 'Reacciones/Reacción 2026-12-04.mp4', converted: true }),
      showFile: async () => {}, showFolder: async () => {},
    };
    window.__up = { status: 'available', current: '2.1.0', latest: '2.1.1', size: 461000000, canInstall: true };
    // The "camera": an animated creator drawn on a canvas.
    const md = navigator.mediaDevices, orig = md.getUserMedia.bind(md);
    md.getUserMedia = async (c) => {
      const out = new MediaStream();
      if (c && c.audio) (await orig({ audio: true })).getAudioTracks().forEach((t) => out.addTrack(t));
      if (c && c.video) {
        const cv = document.createElement('canvas'); cv.width = 1280; cv.height = 720; const g = cv.getContext('2d');
        const t0 = performance.now();
        const draw = () => {
          const t = (performance.now() - t0) / 1000;
          const bg = g.createLinearGradient(0, 0, 1280, 720); bg.addColorStop(0, '#1e1b4b'); bg.addColorStop(1, '#4c1d95'); g.fillStyle = bg; g.fillRect(0, 0, 1280, 720);
          g.fillStyle = 'rgba(236,72,153,.55)'; g.fillRect(0, 70, 1280, 14);           // LED strip
          g.fillStyle = 'rgba(56,189,248,.35)'; g.fillRect(0, 96, 1280, 6);
          g.beginPath(); g.arc(640, 400, 330, 0, 7); g.fillStyle = 'rgba(255,255,255,.08)'; g.fill();   // ring light
          g.lineWidth = 18; g.strokeStyle = 'rgba(255,255,255,.35)'; g.stroke();
          g.fillStyle = '#fff';
          const ph = t % 6, face = ph < 1.6 ? '😮' : ph < 3.4 ? '😱' : '🤣';
          const bob = Math.sin(t * (face === '🤣' ? 14 : 4)) * (face === '🤣' ? 16 : 8);
          g.save(); g.translate(640, 430 + bob); g.rotate(Math.sin(t * 3) * 0.06 + (face === '🤣' ? Math.sin(t * 9) * 0.08 : 0));
          g.font = '430px "Noto Color Emoji"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(face, 0, 0);
          g.font = '210px "Noto Color Emoji"'; g.fillText('🎧', 0, -150); g.restore();
          if (face === '😱') { g.font = '170px "Noto Color Emoji"'; g.fillText('🙌', 250, 560 + bob); g.fillText('🙌', 1030, 560 - bob); }
          requestAnimationFrame(draw);
        };
        draw();
        out.addTrack(cv.captureStream(30).getVideoTracks()[0]);
      }
      return out;
    };
  });
  const r = await ctx.request.post('/api/auth/login', { data: { email: 'frames@example.com', password: 'promo-pass-12345' } });
  console.log('login', r.status());
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  const fs = require('fs'); fs.rmSync(dir + '/sc', { recursive: true, force: true }); fs.mkdirSync(dir + '/sc');
  const cdp = await ctx.newCDPSession(p); const shots = [];
  cdp.on('Page.screencastFrame', async (f) => { const n = shots.length; fs.writeFileSync(`${dir}/sc/${String(n).padStart(5, '0')}.jpg`, Buffer.from(f.data, 'base64'));
    shots.push(f.metadata.timestamp); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  const t0 = Date.now(); const mark = (n) => console.log('mark', n, (Date.now() - t0) / 1000);
  await p.goto('/reaccion'); await p.waitForTimeout(2000);
  await p.locator('input[type=file]').first().setInputFiles(dir + '/clip.mp4');
  await p.waitForTimeout(800);
  await p.getByRole('button', { name: /Cámara/ }).first().click();
  await p.getByRole('button', { name: /Encender mi cámara/ }).click();
  await p.waitForTimeout(1500);
  await p.getByRole('button', { name: /Diseño/ }).first().click();
  await p.waitForTimeout(400);
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1440, maxHeight: 900, everyNthFrame: 1 });
  mark('studio');
  for (const n of [/Burbuja/, /Tú arriba/]) { await p.getByRole('button', { name: n }).click(); await p.waitForTimeout(1300); }
  await p.getByRole('button', { name: /Texto/ }).first().click();
  await p.locator('textarea').pressSequentially('NO PUEDE SER 😱', { delay: 60 });
  await p.waitForTimeout(500);
  mark('record');
  await p.getByRole('button', { name: /Grabar mi reacción/ }).click();
  await p.waitForTimeout(7000);
  mark('end');
  await cdp.send('Page.stopScreencast'); fs.writeFileSync(dir + '/sc/times.json', JSON.stringify(shots));
  await p.screenshot({ path: dir + '/studio.png' });
  await p.goto('/soporte'); await p.waitForTimeout(1500);
  await p.screenshot({ path: dir + '/update.png' });
  await ctx.close(); await b.close();
})();
