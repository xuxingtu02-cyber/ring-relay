// 真 Chrome 开网页，假戒指，真走一趟传话站（用一次性的钥匙，传的是假数）
import { spawn, execFile } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http';
import { b64 } from './ring.js';
let bad = 0; const ok = (c, m) => { console.log((c ? '  ' : '✗ ') + m); bad += !c; }, sleep = ms => new Promise(r => setTimeout(r, ms));
const dir = import.meta.dirname, srv = http.createServer((q, r) => { const f = q.url.split(/[?#]/)[0] === '/' ? 'index.html' : path.basename(q.url); try { r.setHeader('content-type', f.endsWith('.js') ? 'text/javascript' : 'text/html'); r.end(fs.readFileSync(path.join(dir, f))); } catch { r.statusCode = 404; r.end(); } }); await new Promise(r => srv.listen(0, '127.0.0.1', r));
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-')), kf = path.join(D, 'key'), k = b64(crypto.getRandomValues(new Uint8Array(32))); fs.writeFileSync(kf, k);
const c = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + D, 'about:blank'], { stdio: 'ignore' });
const fake = `(()=>{const sent=window.sent=[];let tx;const ears=[];const say=(...b)=>{const p=new Uint8Array(16);p.set(b);p[15]=p.reduce((a,c)=>a+c,0)&255;ears.forEach(f=>f({target:{value:new DataView(p.buffer)}}))};
let t;const rx={writeValueWithoutResponse:async()=>{throw new Error('不会')},writeValue:async p=>{window.sent.push(p[0]);if(p[0]===3)setTimeout(()=>say(3,99,0),30);if(p[0]===0x69&&!t){let n=0;t=setInterval(()=>say(0x69,1,0,n++<3||window.mute?0:71),60)}if(p[0]===0x6a){clearInterval(t);t=0}}};
tx={addEventListener:(n,f)=>{if(n==='characteristicvaluechanged')ears.push(f)},startNotifications:async()=>{}};const dev={addEventListener:(n,f)=>window.drop=f,gatt:{connect:async()=>({getPrimaryService:async()=>({getCharacteristic:async u=>u.startsWith('6e400002')?rx:tx})})}};
Object.defineProperty(navigator,'bluetooth',{value:{requestDevice:async()=>dev}})})()`;
try {
  let port; for (let i = 0; i < 60 && !port; i++) { await sleep(150); try { port = fs.readFileSync(path.join(D, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch {} }
  const t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page'), ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r);
  let n = 0; const w = new Map(), errs = []; ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) w.get(m.id)?.(m.result); if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.text); };
  const cdp = (method, params = {}) => new Promise(r => { w.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); }), ev = async e => (await cdp('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true, userGesture: true })).result.value;
  await cdp('Runtime.enable'); await cdp('Page.enable'); await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 780, deviceScaleFactor: 2, mobile: true }); await cdp('Page.addScriptToEvaluateOnNewDocument', { source: fake });
  const go = async h => { await cdp('Page.navigate', { url: 'about:blank' }); await cdp('Page.navigate', { url: `http://127.0.0.1:${srv.address().port}/${h}` }); await sleep(900); };
  await go(''); ok(await ev(`document.getElementById('l').disabled && document.getElementById('r').textContent.includes('没往外传')`), '没钥匙：没牵上时按钮灰着，写明没往外传');
  await ev(`document.getElementById('c').click()`); await sleep(1500); ok((await ev(`document.getElementById('s').textContent`)).includes('99%'), '点一下牵上，读到电量');
  await ev(`document.getElementById('l').click()`); await sleep(1800); ok(await ev(`document.getElementById('n').textContent==='71' && sent.at(-1)===0x6a`), '听到 71，听完关灯'); ok(await ev(`document.documentElement.scrollWidth<=390`), '390 宽不横滚');
  fs.writeFileSync(path.join(os.tmpdir(), 'ring-page.png'), Buffer.from((await cdp('Page.captureScreenshot')).data, 'base64'));
  if (process.argv[2] !== 'relay') { await ev(`(drop(),0)`); const gone=await ev(`document.getElementById('l').disabled`); await sleep(1500); ok(gone && (await ev(`document.getElementById('s').textContent`)).includes('牵上了') && !(await ev(`document.getElementById('l').disabled`)), '松手了自己重新牵'); await go(''); await ev(`navigator.bluetooth.requestDevice=async o=>{window.opt=o;throw 2}`); await ev(`document.getElementById('a').click()`); await sleep(200); ok(await ev(`opt.acceptAllDevices===true && document.getElementById('g').textContent.includes('挑戒指没成：2')`), '全列出来；没成时说停在哪步'); ok(!errs.length, '没报错 ' + errs); throw 0; }
  const mac = (...a) => new Promise(r => execFile('node', [path.join(dir, 'remote.mjs'), ...a], { env: { ...process.env, RING_KEY: kf }, timeout: 25000 }, (e, o) => r(o.trim()))), txt = i => ev(`document.getElementById('${i}').textContent`);
  let o = await mac('ping'); ok(o.includes('没回话'), '手机没开着，照实说：' + o);
  await go('#k=' + k + '&n=' + encodeURIComponent('小满')); ok((await txt('m')) === '想小满了', '链接带了名字，按钮就叫名字'); for (let i = 0; i < 40 && !(await txt('r')).includes('通着'); i++) await sleep(250); ok((await txt('r')).includes('通着'), '手机那页接上外头'); ok(await ev(`location.hash`) === '', '钥匙从地址栏收走了');
  o = await mac('heart'); ok(o.includes('没牵着'), '没牵着也照实说：' + o); await ev(`document.getElementById('c').click()`); await sleep(1600);
  o = await mac('heart'); ok(o.includes('"bpm":71'), 'Mac 隔着网听到：' + o); await ev(`sent.length=0`); o = await mac('blink', '2'); ok(o.includes('"ok":true') && await ev(`sent.filter(x=>x===0x10).length`) === 2, '隔着网闪，两个站都送到也只闪一遍：' + o);
  const code = (...c) => new Promise(r => execFile('node', [path.join(dir, 'remote.mjs'), ...c], { env: { ...process.env, RING_KEY: kf } }, e => r(e?.code || 0))); await ev(`window.mute=1`); ok(await code('heart') === 1 && (await txt('s')) === '小满没听着', '没贴着就说没听着，退出码 1'); await ev(`window.mute=0`); ok(await code('batt') === 0, '成了退出码 0');
  const wt = mac('wait', '1'); await sleep(3500); await ev(`document.getElementById('m').click()`); o = await wt; await sleep(600); ok(o.includes('想他了') && (await txt('s')) === '小满知道了', '按一下，电脑那头醒，手机上写「小满知道了」：' + o.split('\n').pop());
  ok(!errs.length, '没报错 ' + errs);
} catch (e) { if (e !== 0) throw e; } finally { c.kill(); srv.close(); await sleep(400); fs.rmSync(D, { recursive: true, force: true, maxRetries: 3 }); }
console.log(bad ? '有坏的 ' + bad : '全过'); process.exit(bad ? 1 : 0);
