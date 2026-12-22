import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { readFileSync, existsSync } from 'node:fs';

const ext = resolve('extension');
test('package and runtime agree', () => {
  const json = file => JSON.parse(readFileSync(file,'utf8'));
  const manifest = json('extension/manifest.json');
  const lock = json('package-lock.json');
  for (const item of [json('package.json'),lock,lock.packages['']]) {
    assert.equal(item.version,manifest.version);
  }
  assert.ok(readFileSync('CHANGELOG.md','utf8').includes(`## ${manifest.version}\n`));
  assert.equal(manifest.permissions, undefined);
});
for (const mode of ['unmodified baseline', 'click to resume', 'switch back to resume']) {
  const enabled = mode !== 'unmodified baseline';
  const switchBack = mode === 'switch back to resume';
  test(mode, async t => {
    const ctx = await chromium.launchPersistentContext('', {
      channel: 'chromium', headless: false,
      args: enabled && existsSync(ext) ? [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] : []
    });
    t.after(() => ctx.close());
    await ctx.route('**/*', r => r.fulfill({contentType:'text/html',body:`
      <button onclick="start()">Connect</button><script>
      window.keys=[];
      addEventListener('keydown', e => keys.push(e.code), true);
      async function start(){
        const entered = new Promise(resolve => document.addEventListener('fullscreenchange', resolve, {once:true}));
        await document.documentElement.requestFullscreen();
        await entered;
        await navigator.keyboard.lock();
        window.ready=true;
      }</script>`}));
    const p = ctx.pages()[0];
    p.setDefaultTimeout(3500);
    await p.goto('https://windows.cloud.microsoft/webclient/');
    let other;
    if (switchBack) {
      // Use a separate window so switching away doesn't exit tab fullscreen.
      const cdp = await ctx.newCDPSession(p);
      await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: false });
      const popup = p.waitForEvent('popup');
      await p.evaluate(() => { window.open('about:blank', '', 'popup,width=400,height=300'); });
      other = await popup;
      await p.bringToFront();
    }
    // Allow the first headed Chromium window to finish rendering on cold CI runners.
    await p.locator('button').click({ timeout: 30000 });
    await p.waitForFunction(() => window.ready);
    await p.keyboard.press('ControlLeft+AltLeft+KeyK');
    assert.deepEqual(await p.evaluate(()=>keys),['ControlLeft','AltLeft','KeyK']);
    await p.keyboard.press('ControlLeft+AltLeft');
    await p.keyboard.press('KeyA');
    assert.equal(await p.evaluate(()=>keys.includes('KeyA')), !enabled);
    assert.ok(await p.evaluate(()=>!!document.fullscreenElement));
    if (!enabled) return;
    await p.evaluate(()=>navigator.keyboard.lock());
    await p.keyboard.press('KeyB');
    assert.equal(await p.evaluate(()=>keys.includes('KeyB')),false);
    if (switchBack) {
      await other.bringToFront();
      await p.waitForFunction(() => !document.hasFocus(), null, { polling: 50 });
      assert.ok(await p.locator('[data-cloud-pc-local]').count());
      await p.bringToFront();
      await p.waitForFunction(() => document.hasFocus());
    } else {
      await p.mouse.click(400,300);
    }
    await p.waitForFunction(()=>!document.querySelector('[data-cloud-pc-local]'));
    await p.keyboard.press('KeyC');
    assert.ok(await p.evaluate(()=>keys.includes('KeyC') && !keys.includes('Escape') && !!document.fullscreenElement));
  });
}
