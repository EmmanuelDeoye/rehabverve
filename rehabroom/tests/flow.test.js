// Two real browser windows (host and client) run a whole session through the screens, with a fake camera, in
// practice mode (no internet needed). Needs Playwright:  npm i -D playwright  (or use the one in your toolbox).
//   node rehabroom/tests/flow.test.js [light|dark] [m]     (m = phone size)     EXIT=1 tests quick exit instead
// Screenshots go to rehabroom/tests/out/ (ignored by git).
const { chromium } = require('playwright'); const serve = require('./serve'); const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const scheme = process.argv[2] || 'light';
(async () => {
  const { srv, base } = await serve(path.join(__dirname, '..', 'web'));
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const ctx = await b.newContext({ viewport: process.argv[3] === 'm' ? { width: 390, height: 780 } : { width: 1280, height: 800 }, isMobile: process.argv[3] === 'm', hasTouch: process.argv[3] === 'm', colorScheme: scheme, permissions: ['camera', 'microphone'] });
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('rr-settings')) localStorage.setItem('rr-settings', JSON.stringify({ practice: true })); } catch (e) {} });
  const host = await ctx.newPage(), guest = await ctx.newPage(); const errs = [];
  for (const [n, p] of [['host', host], ['guest', guest]]) { p.on('pageerror', e => errs.push(n + ': ' + String(e).slice(0, 200))); p.on('console', m => { if (m.type() === 'error') errs.push(n + ' console: ' + m.text().slice(0, 200)); }); }
  const sfx = process.argv[3] === 'm' ? 'm' : ''; const shot = async (p, n) => { const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth).catch(() => 0); if (ov > 1) console.log('  OVERFLOW', n, ov); return p.screenshot({ path: path.join(OUT, `${scheme}${sfx}-${n}.png`) }); };
  const step = async (name, fn) => { try { await fn(); console.log('ok  ', name); } catch (e) { console.log('FAIL', name, String(e).split('\n')[0].slice(0, 200)); await shot(host, 'fail-host'); await shot(guest, 'fail-guest'); throw e; } };
  try {
    await step('host start', async () => { await host.goto(base + '/#/start'); await host.fill('input[aria-label="Your name"]', 'Dr. Ada Okafor'); await shot(host, '1-start'); await host.click('text=Continue'); await host.waitForURL(/#\/check\//); });
    const id = host.url().split('/check/')[1];
    await step('host check', async () => { await host.waitForSelector('.preview video'); await host.waitForTimeout(800); await host.check('#consent'); await shot(host, '2-check'); await host.click('text=Open my room'); await host.waitForURL(/#\/room\//); });
    await step('host room waiting', async () => { await host.waitForSelector('.control-bar'); await shot(host, '3-host-room'); });
    await step('guest join', async () => { await guest.goto(base + '/#/join/' + id); await guest.fill('input[aria-label="Your name"]', 'Chidi'); await guest.click('text=Continue'); await guest.waitForURL(/#\/check\//); await guest.waitForSelector('.preview video'); await guest.waitForTimeout(800); await guest.check('#consent'); await guest.click('text=Enter the waiting room'); await guest.waitForURL(/#\/room\//); await guest.waitForSelector('.breath-orb'); await guest.click('.mood >> nth=3'); await shot(guest, '4-guest-waiting'); });
    await step('host sees lobby + admits', async () => { await host.waitForSelector('text=Chidi is in the waiting room', { timeout: 8000 }); await shot(host, '5-host-lobby'); await host.click('.banner >> text=Admit').catch(() => host.click('text=Admit')); });
    await step('both live', async () => { await guest.waitForSelector('.control-bar', { timeout: 15000 }); await host.waitForFunction(() => window.__rr.session && window.__rr.session.state === 'live', null, { timeout: 20000 }); await guest.waitForFunction(() => window.__rr.session.state === 'live', null, { timeout: 20000 }); await host.waitForTimeout(1500); await shot(host, '6-host-live'); await shot(guest, '7-guest-live'); });
    await step('remote video frames', async () => { for (const p of [host, guest]) { const ok = await p.waitForFunction(() => [...document.querySelectorAll('video')].some(v => v.videoWidth > 0 && !v.muted), null, { timeout: 10000 }); } });

    const tab = async (p, name) => { if (!(await p.locator('.room-body.has-panel').count())) await p.click('.ctl:has-text("Tools"), .ctl:has-text("Chat & more")'); await p.click(`.tabs .tab:has-text("${name}")`); };
    await step('chat both ways', async () => {
      await tab(host, 'Chat'); await host.fill('input[aria-label="Message"]', 'Hello Chidi, how was your week?'); await host.press('input[aria-label="Message"]', 'Enter');
      await guest.waitForSelector('text=Hello Chidi', { timeout: 6000 }).catch(async () => { await tab(guest, 'Chat'); await guest.waitForSelector('text=Hello Chidi', { timeout: 4000 }); });
      await tab(guest, 'Chat'); await guest.fill('input[aria-label="Message"]', 'Better, thank you'); await guest.press('input[aria-label="Message"]', 'Enter');
      await host.waitForSelector('text=Better, thank you', { timeout: 6000 }); await shot(host, '8-host-chat'); await shot(guest, '9-guest-chat'); });
    await step('check-in slider', async () => {
      await tab(host, 'Check-in'); await host.click('.tool >> nth=0'); await guest.waitForSelector('.slider-card', { timeout: 6000 }); await shot(guest, '10-guest-slider');
      await guest.fill('.slider-card input[type=range]', '7'); await guest.click('.slider-card >> text=Send'); await host.waitForSelector('text=answered: 7/10', { timeout: 6000 }); await shot(host, '11-host-checkin'); });
    await step('PHQ-9 questionnaire', async () => {
      await tab(host, 'Scales'); await host.click('.tool:has-text("PHQ-9")'); await guest.waitForSelector('.overlay.scroll', { timeout: 6000 });
      const n = await guest.locator('.overlay.scroll .opts').count(); for (let i = 0; i < n; i++) await guest.locator('.overlay.scroll .opts').nth(i).locator('label.opt').nth(i === 8 ? 1 : 0).click();
      await shot(guest, '12-guest-phq'); await guest.click('text=Send to my therapist'); await host.waitForSelector('text=PHQ-9', { timeout: 6000 }); await host.waitForSelector('.banner:has-text("item 9")', { timeout: 4000 }); await shot(host, '13-host-phq'); await guest.click('.overlay >> text=Continue'); });
    await step('take a moment (shared)', async () => { await host.click('.ctl:has-text("Take a moment")'); await guest.waitForSelector('.overlay[aria-label="Take a moment"]', { timeout: 6000 }); await host.waitForTimeout(600); await shot(guest, '14-guest-moment'); await host.click('.ctl:has-text("Take a moment")'); await host.waitForTimeout(500); });
    await step('homework', async () => { await tab(host, 'Send'); await host.fill('input[aria-label="Homework title"]', 'Daily breathing'); await host.fill('textarea[aria-label="Homework details"]', 'Five slow breaths, twice a day.'); await host.click('.panel-body .btn--primary'); await tab(guest, 'For you'); await guest.waitForSelector('text=Daily breathing', { timeout: 6000 }); await shot(guest, '15-guest-foryou'); });
    await step('help request', async () => { await guest.click('.ctl.help'); await host.waitForSelector('.banner:has-text("asked for support")', { timeout: 6000 }); await shot(host, '16-host-help'); });
    await step('board', async () => { await tab(host, 'Board'); await shot(host, '17-host-board'); });
    await step('notes', async () => { await tab(host, 'Notes'); await host.fill('textarea[aria-label="Session notes"]', 'Client reports better sleep.'); await host.waitForTimeout(500); });
    if (process.env.EXIT) {
      await step('quick exit', async () => { await guest.route('**/*wikipedia.org/**', r => r.fulfill({ status: 200, body: 'neutral' })); await guest.keyboard.press('Escape'); await guest.keyboard.press('Escape'); await guest.waitForURL(/wikipedia/, { timeout: 5000 }); const left = await guest.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('rr-rec-') && k.endsWith('.guest')).length); console.log('  guest records left:', left); await host.waitForSelector('text=/left the session|They left/', { timeout: 8000 }); await shot(host, '21-host-peer-left'); });
      console.log('errors:', errs.join('\n  ') || 'none'); await b.close(); srv.close(); return;
    }
    await step('end -> summaries', async () => { await host.click('.ctl.leave'); const ok = host.locator('.modal-card >> text=/End|Leave/').last(); await shot(host, '18-host-leave'); await ok.click(); await host.waitForURL(/#\/summary\//, { timeout: 8000 }); await guest.waitForURL(/#\/summary\//, { timeout: 8000 }); await host.waitForTimeout(500); await shot(host, '19-host-summary'); await shot(guest, '20-guest-summary'); });
  } catch (e) { console.log('STOPPED'); }
  console.log('errors:', errs.join('\n  ') || 'none');
  await b.close(); srv.close();
})();
