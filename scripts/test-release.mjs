import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { chromium } from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const root = resolve(process.env.RELEASE_INITIAL_DIR || 'dist');
const nextDir = process.env.RELEASE_NEXT_DIR, laterDir = process.env.RELEASE_LATER_DIR;
assert.equal(Boolean(nextDir),Boolean(laterDir),'Supply both additional release directories');
const independent=Boolean(nextDir);
const initial = JSON.parse(await readFile(resolve(root, 'version.json'), 'utf8'));
assert.match(initial.version, /^\d+\.\d+\.\d+$/);
assert.match(initial.build, /^(?:[a-f0-9]{40}|local-[a-f0-9]{16})$/);
const roots=[root,...(independent?[resolve(nextDir),resolve(laterDir)]:[])];
const builds=independent?await Promise.all(roots.map(async dir=>JSON.parse(await readFile(resolve(dir,'version.json'),'utf8')).build)):[initial.build, ...['f', 'e', 'd'].map(c => c.repeat(40)).filter(id => id !== initial.build)];
assert.equal(new Set(builds).size,builds.length,'Release builds must be distinct');
let build = builds[0], checks = 0;
const mime = {'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.webmanifest':'application/manifest+json','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const activeRoot=independent?roots[builds.indexOf(build)]:root;
    const path = resolve(activeRoot, '.' + decodeURIComponent(url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname));
    if (!path.startsWith(activeRoot + '/')) throw new Error('Invalid path');
    let data = await readFile(path);
    if (url.pathname.endsWith('/version.json') && url.searchParams.has('check')) checks++;
    if (!independent && build !== initial.build && ['.js','.html','.json'].includes(extname(path))) {
      let source = data.toString().replaceAll(initial.build, build);
      if (url.pathname === '/sw.js') {
        source = source.replace(/(arcade-offline-|CACHE_REVISION = '|cacheName = prefix \+ ')([a-f0-9]{14,16})/g, '$1$2-' + build.slice(0,7));
      }
      data = Buffer.from(source);
    }
    if (url.pathname.endsWith('/version.json') && url.searchParams.has('check') && build !== initial.build) {
      const manifest = JSON.parse(data.toString());
      manifest.history = [{version:manifest.version,date:'2026-12-26',notes:[{type:'fix',summary:'A verified update note.'},...Array.from({length:30},(_,i)=>({type:'improvement',summary:`Synthetic release note ${i+1} for keyboard scrolling.`}))]}];
      data = Buffer.from(JSON.stringify(manifest));
    }
    res.writeHead(200, {'Content-Type':mime[extname(path)] ?? 'application/octet-stream','Cache-Control':'no-store'});
    res.end(data);
  } catch {
    res.writeHead(404, {'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
    res.end(await readFile(resolve(root, '404.html')));
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const browser = await chromium.launch({headless:true, ...(process.env.RELEASE_CHROMIUM_PATH ? {executablePath:process.env.RELEASE_CHROMIUM_PATH,args:['--no-sandbox','--no-proxy-server']} : {})});
try {
  const context = await browser.newContext({viewport:{width:390,height:844}});
  const page = await context.newPage();
  const origin = 'http://127.0.0.1:' + server.address().port;
  const errorContext = await browser.newContext({javaScriptEnabled:false});
  const errorPage = await errorContext.newPage();
  for (const viewport of [{width:320,height:640},{width:768,height:1024},{width:1366,height:768}]) {
    await errorPage.setViewportSize(viewport);
    const response = await errorPage.goto(origin+'/missing/nested/page/');
    assert.equal(response.status(), 404);
    await errorPage.getByRole('heading', {name:'Page not found'}).waitFor();
    assert.equal(await errorPage.getByRole('link', {name:'Back to game library'}).getAttribute('href'), '/');
    assert.equal(await errorPage.locator('meta[name="robots"]').getAttribute('content'), 'noindex');
  }
  await errorPage.keyboard.press('Tab');
  await errorPage.keyboard.press('Tab');
  assert.equal(await errorPage.getByRole('link', {name:'Back to game library'}).evaluate(link => link === document.activeElement), true);
  await Promise.all([errorPage.waitForURL(origin+'/'), errorPage.keyboard.press('Enter')]);
  assert.equal(new URL(errorPage.url()).pathname, '/');
  await errorContext.close();
  // Audit the same fallback with scripting enabled (axe requires it).
  await page.goto(origin+'/missing/nested/page/');
  const errorAudit = await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  assert.deepEqual(errorAudit.violations.map(v => v.id), [], '404 page accessibility');
  const footer = () => page.locator('[data-build]');
  const notice = page.getByRole('complementary', {name:'App update'});
  const waitBuild = id => page.waitForFunction(id => document.querySelector('[data-build]')?.getAttribute('data-build') === id, id);
  const check = () => page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await page.goto(origin+'/games/tic-tac-toe/');
  await waitBuild(initial.build);
  const historyButton = page.getByRole('contentinfo').getByRole('button',{name:"What's New"});
  await historyButton.click();
  const historyDialog = page.getByRole('dialog',{name:"What's New"});
  await historyDialog.getByRole('heading',{name:'Coming Soon'}).waitFor();
  const historyRegion=historyDialog.getByRole('region',{name:'Release notes and roadmap'});
  assert.equal(await historyRegion.getAttribute('tabindex'),'0','release history accepts keyboard focus');
  const historyAudit = await new AxeBuilder({page}).include('.release-history-dialog[open]').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  assert.deepEqual(historyAudit.violations.map(v=>v.id), [], 'release history accessibility');
  await page.keyboard.press('Escape');
  await historyDialog.waitFor({state:'hidden'});
  assert.ok(await historyButton.evaluate(el=>el===document.activeElement),'release history restores focus');
  for (const method of ['icon','footer','backdrop']) {
    await historyButton.click();
    await historyDialog.waitFor({state:'visible'});
    if (method==='icon') await historyDialog.getByRole('button',{name:'Close release history',exact:true}).click();
    else if (method==='footer') await historyDialog.getByRole('button',{name:'Close',exact:true}).click();
    else {
      const bounds = await historyDialog.boundingBox();
      assert.ok(bounds);
      await page.mouse.move(bounds.x+bounds.width/2,bounds.y+20);
      await page.mouse.down();
      await page.mouse.move(2,2);
      await page.mouse.up();
      assert.ok(await historyDialog.isVisible(),'dragging out of the dialog must not dismiss it');
      await page.mouse.click(2,2);
    }
    await historyDialog.waitFor({state:'hidden'});
    await page.waitForFunction(el=>el===document.activeElement,await historyButton.elementHandle());
  }
  // Portfolio footer: DOM order, policy, signature, touch targets and responsive positions.
  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({width, height: 844});
    const shellFooter = page.getByRole('contentinfo');
    const identity = shellFooter.locator('.footer-identity');
    const policy = shellFooter.getByRole('link', {name:'Privacy Policy', exact:true});
    const signature = shellFooter.getByRole('link', {name:'David Watson', exact:true});
    await identity.waitFor({state:'visible'});
    assert.equal(await identity.locator('[data-build]').count(), 1);
    assert.deepEqual(await shellFooter.getByRole('link').allTextContents(), ['Privacy Policy','David Watson']);
    assert.equal(await policy.getAttribute('href'), '/privacy/');
    assert.equal(await signature.getAttribute('href'), 'https://davidlwatsonjr.com/');
    const [box, p, s] = await Promise.all([identity.boundingBox(), policy.boundingBox(), signature.boundingBox()]);
    assert.ok(box && p && s && p.height >= 24 && s.height >= 24);
    assert.ok(p.x + p.width <= s.x + 1 && Math.abs(p.y-s.y) <= 2);
    assert.ok(width === 320 ? box.y + box.height <= p.y + 1 : Math.abs(box.y + box.height/2 - p.y - p.height/2) <= 2);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    const footerAudit = await new AxeBuilder({page}).include('.portfolio-footer').withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();
    assert.deepEqual(footerAudit.violations.map(v => v.id), [], 'footer accessibility');
    await policy.focus();
    await page.keyboard.press('Tab');
    assert.ok(await signature.evaluate(el => el === document.activeElement));
  }
  await page.setViewportSize({width:390,height:844});

  await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, {timeout:30000});
  const controlledError = await context.newPage();
  const missingResponse = await controlledError.goto(origin+'/missing/nested/page/');
  assert.equal(missingResponse.status(), 404, 'Active service worker preserves the 404 status');
  await controlledError.getByRole('heading', {name:'Page not found'}).waitFor();
  await controlledError.close();
  await page.locator('.board .cell:not([aria-disabled])').first().click();
  await page.locator('.board .computer').waitFor({state:'visible'});
  const savedBoard=await page.locator('.board .cell').allTextContents();
  await page.evaluate(() => localStorage.setItem('release-test-sentinel', 'preserved'));
  assert.equal(await notice.count(), 0);
  const firstChecks = checks;
  build = builds[1];
  await check();
  // Initial mount check may be in flight; focus again if needed.
  await page.waitForTimeout(250); await check();
  await notice.waitFor({state:'visible',timeout:20000});
  assert.ok(checks > firstChecks, 'version check must reach network through the active worker');
  const audit = await new AxeBuilder({page}).include('.release-notice').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  assert.deepEqual(audit.violations.map(v => v.id), [], 'update notice accessibility');
  // The update controls stay in DOM/tab order, fit on one line and retain touch
  // targets. At larger text sizes the buttons may wrap as units, never as labels.
  const actions = notice.getByRole('button');
  assert.deepEqual(await actions.allTextContents(), ["What's New", 'Later', 'Update now']);
  for (const [width,height,textScale] of [[320,640,1],[360,640,1],[390,844,1],[768,1024,1],[1366,768,1],[320,640,2],[390,844,2],[480,800,2]]) {
    await page.setViewportSize({width,height});
    await page.evaluate(scale => document.documentElement.style.fontSize = scale === 1 ? '' : '200%', textScale);
    const layout = await notice.evaluate(el => {
      const bounds = el.getBoundingClientRect();
      const buttons = [...el.querySelectorAll('button')].map(button => {
        const box = button.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(button);
        const label = range.getBoundingClientRect();
        return { x:box.x,y:box.y,right:box.right,bottom:box.bottom,width:box.width,height:box.height,
          labelFits:range.getClientRects().length === 1 && label.left >= box.left && label.right <= box.right };
      });
      return { fits:bounds.left>=0 && bounds.top>=0 && bounds.right<=innerWidth && bounds.bottom<=innerHeight,
        buttonsFit:buttons.every(b => b.x>=bounds.left && b.right<=bounds.right && b.bottom<=bounds.bottom),
        buttons };
    });
    assert.ok(layout.fits && layout.buttonsFit, 'notice and actions fit '+width+'px at '+textScale+'x text');
    assert.ok(layout.buttons.every(b => b.width>=44 && b.height>=44 && b.labelFits), 'single-line labels and touch targets');
    if(width>=768 && textScale===1) {
      const [,later,updateNow] = layout.buttons;
      assert.ok(later.y===updateNow.y && later.right<=updateNow.x, 'primary action sits to the right of Later at '+width+'px');
    }
  }
  await page.evaluate(() => document.documentElement.style.removeProperty('font-size'));
  await page.setViewportSize({width:390,height:844});
  await actions.nth(0).focus();
  await page.keyboard.press('Tab');
  assert.ok(await actions.nth(1).evaluate(el => el===document.activeElement));
  await page.keyboard.press('Tab');
  assert.ok(await actions.nth(2).evaluate(el => el===document.activeElement));
  assert.equal(await footer().getAttribute('data-build'), initial.build, 'open app must not reload automatically');
  await notice.getByRole('button',{name:"What's New"}).click();
  const pendingDialog=page.getByRole('dialog',{name:/What’s new in v/});
  await pendingDialog.waitFor();
  await pendingDialog.getByText('A verified update note.',{exact:true}).waitFor();
  const pendingRegion=pendingDialog.getByRole('region',{name:'Release notes',exact:true});
  assert.ok(await pendingRegion.evaluate(el=>el.scrollHeight>el.clientHeight),'long notes require scrolling');
  assert.ok(await pendingDialog.getByRole('button',{name:'Close release history',exact:true}).evaluate(el=>el===document.activeElement),'dialog opens on close icon');
  await page.keyboard.press('Tab');
  assert.ok(await pendingRegion.evaluate(el=>el===document.activeElement),'long release notes can be reached by Tab');
  await page.keyboard.press('PageDown');
  await page.waitForFunction(()=>document.querySelector('.release-history-dialog[open] .release-history-scroll')?.scrollTop>0,null,{timeout:5000});
  assert.ok(await pendingRegion.evaluate(el=>el.scrollTop>0),'keyboard scrolls release notes');
  const pendingAudit=await new AxeBuilder({page}).include('.release-history-dialog[open]').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();
  assert.deepEqual(pendingAudit.violations.map(v=>v.id),[],'long pending release history accessibility');
  await pendingDialog.getByRole('button',{name:'Close',exact:true}).click();
  await pendingDialog.waitFor({state:'hidden'});
  assert.equal(await footer().getAttribute('data-build'),initial.build,'reading notes must not refresh');
  await page.getByRole('button',{name:'Update now'}).click();
  await waitBuild(builds[1]);
  await page.locator('.board .cell').nth(8).waitFor({state:'visible'});
  assert.deepEqual(await page.locator('.board .cell').allTextContents(),savedBoard);
  await notice.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(() => localStorage.getItem('release-test-sentinel')), 'preserved');
  await context.setOffline(true);
  await page.reload();
  await waitBuild(builds[1]);
  await page.locator('.board .cell').nth(8).waitFor({state:'visible'});
  assert.deepEqual(await page.locator('.board .cell').allTextContents(),savedBoard);
  await context.setOffline(false);
  build = builds[2]; await check(); await page.waitForTimeout(250); await check();
  await notice.waitFor({state:'visible',timeout:20000});
  await page.getByRole('button',{name:'Later'}).click();
  await notice.waitFor({state:'hidden'});
  await check();
  assert.equal(await footer().getAttribute('data-build'), builds[1]);
  await page.locator('.board .cell').nth(8).waitFor({state:'visible'});
  assert.deepEqual(await page.locator('.board .cell').allTextContents(),savedBoard);
  await page.locator('.board .cell:not([aria-disabled])').first().click();
  await page.locator('.board .computer').nth(1).waitFor({state:'visible'});
  await context.close();
  console.log('Release checks passed: running identity, live notification, explicit update, preserved storage, offline reload and dismissal.');
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
