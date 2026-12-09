// Smoke test of the Windows/desktop shell (run on a machine with the desktop dependencies installed:
// cd rehabroom/desktop && npm install). On Linux use:  xvfb-run -a node rehabroom/tests/electron.smoke.js
const { _electron } = require('playwright'); const path = require('path');
const DESK = path.join(__dirname, '..', 'desktop');
(async () => {
  const app = await _electron.launch({ executablePath: require(path.join(DESK, 'node_modules', 'electron')), args: [DESK, '--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--disable-gpu'] });
  const win = await app.firstWindow(); const errs = []; win.on('pageerror', e => errs.push(String(e)));
  await win.waitForSelector('h1', { timeout: 15000 });
  console.log('url', win.url(), '| title', await win.title(), '| UA has Electron:', await win.evaluate(() => /Electron\//.test(navigator.userAgent)), '| secure:', await win.evaluate(() => isSecureContext));
  await win.goto(win.url().split('#')[0] + '#/start'); await win.fill('input[aria-label="Your name"]', 'Dr. Test'); await win.click('text=Continue'); await win.waitForSelector('.preview video'); await win.waitForTimeout(1200);
  console.log('camera preview ok:', await win.evaluate(() => { const v = document.querySelector('.preview video'); return v.videoWidth > 0; }), '| check text:', (await win.textContent('.check-row >> nth=0')).trim().slice(0, 40));
  
  console.log('install button hidden when wrapped:', !(await win.locator('text=Install RehabRoom').count()), '| sw registered:', await win.evaluate(() => navigator.serviceWorker.getRegistrations().then(r => r.length)));
  console.log('errors:', errs.join('|') || 'none');
  await app.close();
})().catch(e => { console.log('FAIL', String(e).slice(0, 400)); process.exit(1); });
