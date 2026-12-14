const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require(process.cwd() + '/apps/documents/node_modules/playwright');
const targets =
  'documents spreadsheet presentation whiteboard pdf cad building-design circuits parametric 3d photo-studio vector-studio audio-studio music-studio video-studio api-client'.split(
    ' ',
  );

const mode = process.env.SYNC_CASE || 'auto';
const scope = mode === 'rename' ? targets.slice(0, 5) : targets;
const apps = process.argv.length > 2 ? process.argv.slice(2) : scope;
if (
  !apps.every((app) => scope.includes(app)) ||
  !['auto', 'close', 'blank', 'failure', 'shortcut', 'rename'].includes(mode)
)
  throw new Error('Unknown test case');
// Serve the packaged SDK unchanged. Only its desktop RPC peer is simulated.
const hostScript = `
<script>
window.events=[];window.writing=0; window.earlyExit=false;window.filesWritten=[]; const files=new Map(),kv=new Map();
window.addEventListener('message',async e=>{
 const m=e.data;
 if(!m?.__wandesk_rpc) return;
 window.events.push(m.method);
 if(m.method==='ui.exit' && writing) earlyExit=true;
 if(m.method==='fs.write'){
   writing++;
   await new Promise(resolve=>setTimeout(resolve,100));
   writing--;
   if(${mode === 'failure'}){ e.source.postMessage({__wandesk_rpc_res:true,id:m.id,error:'Write failed',status:503},location.origin);return; }
 }
 let result=null;
 if(m.method==='auth.getUser') result={username:'test-editor',email:'test@example.org',id:'test-editor',uid:'test-editor'};
 if(/list|readdir|find/i.test(m.method)) result=[];

 if(m.method==='fs.mkdir') result={is_dir:true,name:'App',id:'local-test',path:m.payload?.path || '/Apps'};
 const {path,key,value,body}=m.payload||{};
 if(m.method==='kv.set') kv.set(key,value);
 if(m.method==='kv.get') result=kv.get(key)??null;
 if(m.method==='fs.write'){ result={path,name:path.split('/').pop(),revision:'1',id:path,mtime:Date.now(),size:body.size}; filesWritten.push([path,body.size]);files.set(path,{...result,bytes:new Uint8Array(await body.arrayBuffer())}); }
 if(m.method==='fs.rename'){
   const {from,to}=m.payload;
   const original=files.get(from);
   if(original){
     result={...original,path:to,name:to.split('/').pop()};
     files.delete(from);files.set(to,result);
   }
 }
 if(m.method==='fs.read') result=files.get(path);
 if(m.method==='fs.stat') result=files.get(path);
 if(['fs.stat','fs.read'].includes(m.method)&&!result) { e.source.postMessage({__wandesk_rpc_res:true,id:m.id,error:'File not found',status:404},location.origin); return; }
 e.source.postMessage({__wandesk_rpc_res:true,id:m.id,result},location.origin);
});
</script>
`;
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const parts = url.pathname.split('/').filter(Boolean);

  if (parts[0] === 'test' && targets.includes(parts[1])) {
    const app = parts[1],
      lang = url.searchParams.get('lang') || 'zh-CN';
    const { release } = JSON.parse(fs.readFileSync(`apps/${app}/dist-wandesk/.release.json`));
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(
      `<!doctype html>${hostScript}<iframe style="width:100%;height:95vh;border:0" src="/apps/${app}/r/${release}/index.html?lang=${lang}"></iframe>`,
    );
    return;
  }
  if (parts[0] !== 'apps' || !targets.includes(parts[1]) || url.pathname.endsWith('offline-worker.js')) {
    res.writeHead(404).end();
    return;
  }
  const [, app, releaseMarker, release, ...asset] = parts;
  if (!scope.includes(app) || parts.includes('..')) return res.writeHead(404).end();
  const file = path.join('apps', app, 'dist-wandesk', ...(releaseMarker === 'r' ? asset : parts.slice(2)));
  if (fs.existsSync(file) && fs.statSync(file).isFile()) {
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  } else res.writeHead(404).end();
});
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const site = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || 'chrome',
    headless: true,
    args: ['--disable-dev-shm-usage', '--enable-unsafe-swiftshader'],
  });

  let index = 0;
  const testers = Array.from({ length: 3 }, async () => {
    const context = await browser.newContext({
      serviceWorkers: process.env.TEST_WORKERS || 'block',
      viewport: { width: 1350, height: 900 },
    });
    await context.route(
      (url) => !url.href.startsWith(site) && !url.href.startsWith('data:'),
      (r) => r.abort(),
    );
    while (index < apps.length) {
      const app = apps[index++],
        page = await context.newPage(),
        errs = [],
        missing = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error' && !msg.text().includes('Failed to load resource'))
          console.log(app, msg.text().slice(0, 190));
      });
      page.on('pageerror', (e) => errs.push(String(e).slice(0, 240)));
      page.on('response', (r) => {
        const url = r.url();
        if (r.status() === 404 && url.startsWith(site) && !url.endsWith('/offline-worker.js'))
          missing.push(url.replace(/^.*?\/r\/[a-f0-9]{64}\//, '/'));
      });
      try {
        const lang = 'en';
        page.on('dialog', async (d) => {
          errs.push(d.message());
          await d.dismiss();
        });
        await page.addInitScript(() => {
          window.addEventListener(
            'keydown',
            (e) => {
              if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') window.saveKey = e;
            },
            true,
          );
          let sdk;
          Object.defineProperty(window, 'wandesk', {
            configurable: true,
            get: () => sdk,
            set(value) {
              sdk = value;
              const expose = value.app.expose;
              value.app.expose = function (...args) {
                const exposed = expose.apply(this, args);
                window.exposed = true;
                return exposed;
              };
            },
          });
        });
        await page.goto(site + '/test/' + app + '?lang=' + lang, {
          waitUntil: 'domcontentloaded',
          timeout: 12000,
        });
        const frame = await (await page.waitForSelector('iframe')).contentFrame();
        await frame.waitForFunction(() => window.wandesk?.__sdk && document.body, { timeout: 12000 });
        await page.waitForTimeout(3100);
        page.setDefaultTimeout(3500);
        if (app === 'video-studio') await frame.getByText('New project', { exact: true }).first().click();
        if (app === 'whiteboard') await frame.evaluate(() => app.adoptBoard(app.board('Untitled board')));
        await frame.waitForFunction(
          () => window.exposed && window.app && !(window.app instanceof HTMLElement),
          null,
          { timeout: 5000 },
        );
        if (app === 'audio-studio') {
          await frame.evaluate(() => {
            void app.app.commands.run('file.newAudio');
          });
          await frame.getByText('OK', { exact: true }).last().click();
        }
        if (app === 'video-studio') await frame.waitForFunction(() => !!window.app?.store);
        await frame.evaluate(async (id) => {
          const a = window.app;
          if (id === 'building-design') a.app.newProject('metric');
          if (id === 'circuits') await a.app.openExample();
          if (id === 'api-client') a.app.newRequest();
          if (id === 'photo-studio')
            await a.tool('new_document', { name: 'Cloud test', width: 320, height: 240, background: '#ffffff' });
          if (id === 'vector-studio') a.newDocument({ name: 'Cloud test', width: 320, height: 240 });
        }, app);
        if (app === '3d')
          await frame
            .getByText('Continue', { exact: true })
            .first()
            .click({ timeout: 800 })
            .catch(() => {});
        if (app === '3d') await page.keyboard.press('Escape');
        if (app === 'parametric') await frame.getByText('New part', { exact: true }).first().click();
        await frame.evaluate(() => window.focus());
        if (mode === 'blank') await page.waitForTimeout(2000);
        const before = await page.evaluate(() => filesWritten.slice());
        const visible = await frame.evaluate(() =>
          Array.from(document.querySelectorAll('button,[role=switch]'))
            .filter(
              (x) =>
                x.getClientRects().length &&
                /^(save|autosave)(\s*\(.*\))?$/i.test(x.innerText.trim() || x.ariaLabel || x.title),
            )
            .map((x) => x.outerHTML.slice(0, 100)),
        );
        if (mode !== 'blank') {
          if (app === 'pdf') {
            await frame.getByText('Page', { exact: true }).first().click();
            await frame.getByText('Insert blank page after', { exact: true }).first().click();
          } else if (app === 'documents') {
            await frame
              .locator('canvas:visible')
              .first()
              .click({ position: { x: 140, y: 140 } });
            await page.keyboard.type('Cloud test');
          } else
            await frame.evaluate(async (id) => {
              const a = window.app,
                c = a.app;
              switch (id) {
                case 'spreadsheet':
                  return a.tool('write_cells', { start_cell: 'A1', values: [['Cloud test']] });
                case 'presentation':
                  return a.tool('add_slide', { layout: 'title', title: 'Cloud test' });
                case 'whiteboard':
                  return a.mutate(() =>
                    a.current.items.push(a.sanitizeItem({ type: 'rect', x: 0, y: 0, w: 80, h: 50 })),
                  );
                case 'building-design':
                  return a.tool('create_level', { name: 'Cloud', elevation: 6 });
                case 'parametric':
                  return c.store.change('Rename part', (d) => {
                    d.name = 'Cloud';
                  });
                case 'cad': {
                  const d = c.doc.drawing;
                  return d.transaction('Line', () => d.add({ type: 'LINE', start: [0, 0], end: [100, 100] }));
                }
                case 'circuits':
                  c.project.rename('Cloud test');
                  return c.project.dirty;
                case '3d':
                  return a.tool('run_script', {
                    code: 'bpy.ops.mesh.primitive_cube_add({location:[4,0,0]});',
                    description: 'Add cube',
                    language: 'javascript',
                  });
                case 'photo-studio':
                  return a.tool('add_rect', { name: 'Block', x: 0, y: 0, width: 64, height: 64, fill: '#0088ff' });
                case 'vector-studio':
                  return a.addSvgNodes(
                    '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="120"><rect width="20" height="20"/></svg>',
                  );
                case 'api-client': {
                  const t = c.activeTab;
                  t.draft.url = 'https://example.test';
                  c.draftChanged(t);
                  return t.kind;
                }
                case 'audio-studio': {
                  const d = c.active;
                  d.apply('Audio test', {
                    ...d.state,
                    channels: d.state.channels.map((ch) => ch.constructor.silence(48000)),
                  });
                  return d.dirty;
                }
                case 'music-studio':
                  c.store.apply('Tempo', (p) => ({ ...p, bpm: 130 }));
                  return c.store.dirty;
                case 'video-studio':
                  return a.store.update('Rename', (p) => {
                    p.name = 'Cloud test';
                  });
              }
            }, app);
        }
        if (['shortcut', 'blank'].includes(mode)) {
          await frame.evaluate(() => window.focus());
          await page.keyboard.press(process.platform === 'darwin' ? 'Meta+s' : 'Control+s');
          if (!(await frame.evaluate(() => window.saveKey?.defaultPrevented)))
            errs.push('Save shortcut was not handled');
        }
        if (['auto', 'shortcut', 'rename'].includes(mode))
          await page.waitForFunction(() => filesWritten.length > 0, null, { timeout: 7000 });
        if (mode === 'rename') {
          await page.waitForTimeout(650);
          const title = frame
            .locator(
              {
                documents: 'input.canvas-title',
                spreadsheet: 'button.doc-title',
                presentation: 'button.document-title',
                pdf: '.document-title button',
                whiteboard: '#board-title',
              }[app],
            )
            .first();
          await title.click();
          const input = ['documents', 'whiteboard'].includes(app)
            ? title
            : frame.locator('dialog input:visible,[role=dialog] input:visible,input:focus').last();
          await input.fill('CloudRenamed');
          await input.press('Enter');
          if (app === 'spreadsheet') await input.waitFor({ state: 'detached' });
          await page.waitForFunction(
            () =>
              [...files.values()].some(
                (file) =>
                  file.name.startsWith('CloudRenamed.') ||
                  (file.name.endsWith('.json') && new TextDecoder().decode(file.bytes).includes('CloudRenamed')),
              ),
            null,
            { timeout: 5500 },
          );
        }
        await page.evaluate(() =>
          document
            .querySelector('iframe')
            .contentWindow.postMessage({ __wandesk_close_request: true }, location.origin),
        );
        if (mode !== 'failure')
          await page.waitForFunction(() => events.includes('ui.exit'), null, { timeout: 5000 }).catch(() => {});
        else await page.waitForTimeout(1500);
        const result = await page.evaluate(() => ({
          writes: filesWritten,
          attempted: events.includes('fs.write'),
          pickers: events.filter((x) => x.includes('Picker')),
          watch: events.includes('ui.watchClose'),
          exit: events.includes('ui.exit'),
          earlyExit,
        }));
        const dialogs = await frame.locator('dialog[open],[role=dialog]:visible').allInnerTexts();
        const ok =
          !errs.length &&
          !missing.length &&
          !before.length &&
          !visible.length &&
          !result.pickers.length &&
          result.watch &&
          !result.earlyExit &&
          (mode === 'failure'
            ? result.attempted && !result.exit
            : result.exit &&
              !dialogs.length &&
              (mode === 'blank'
                ? !result.attempted
                : result.writes.some(
                    ([p, size]) => size > 0 && !p.includes('/.versions/') && !p.endsWith('/index.json'),
                  )));
        if (!ok) process.exitCode = 1;
        console.log(
          app,
          mode,
          ok ? 'PASS' : 'FAIL',
          JSON.stringify({ before, visible, ...result, dialogs, errs, missing }).slice(0, 1000),
        );
      } catch (e) {
        if (mode === 'rename') {
          console.log(
            await page.evaluate(() => [
              events.slice(-14),
              [...files.keys()],
              document.querySelector('iframe').contentDocument.body.innerText.slice(-240),
            ]),
          );
        }
        process.exitCode = 1;
        console.log(app, mode, 'FAIL', String(e).slice(0, 300), errs);
      }
      await page.close();
    }
    await context.close();
  });
  await Promise.all(testers);
  await browser.close();
  server.close();
})().catch((e) => {
  console.error(e);
  server.close();
  process.exitCode = 1;
});
