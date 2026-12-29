// 电脑这头，给小机用的（Node 22 以上，不用装别的）：
//   node remote.mjs newkey            造一把钥匙，只做一次
//   node remote.mjs qr [小机的名字]    把带钥匙的链接画成二维码，存成一个文件，手机扫完就删
//   node remote.mjs ping | batt | blink [几回] | heart
//   node remote.mjs wait [分钟]        等手机那头按「想他了」，按了就退出（退出码 0），没按到点退出（1）
import { lock, b64 } from './ring.js'; import { post } from './post.js'; import { qr, svg } from './qr.js'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const KEY = process.env.RING_KEY || path.join(import.meta.dirname, 'key'), [cmd, n] = process.argv.slice(2), bye = (c, ...a) => { console.log(...a); setTimeout(() => process.exit(c), 300); };
if (cmd === 'newkey') { if (fs.existsSync(KEY)) { console.log('已经有钥匙了，不覆盖'); process.exit(1); } fs.writeFileSync(KEY, b64(crypto.getRandomValues(new Uint8Array(32))), { mode: 0o600 }); console.log('钥匙写好了，在 ' + KEY + '（内容没打印，也别往聊天里贴）'); process.exit(0); }
if (!['qr', 'ping', 'blink', 'heart', 'batt', 'wait'].includes(cmd)) { console.log('用法：node remote.mjs newkey | qr [名字] | ping | batt | blink [几回] | heart | wait [分钟]'); process.exit(2); }
if (!fs.existsSync(KEY)) { console.log('还没有钥匙，先跑 node remote.mjs newkey'); process.exit(2); }
if (cmd === 'qr') {   // 链接里有钥匙，所以只存成文件，不打印
  const page = process.env.RING_PAGE || 'https://xuxingtu02-cyber.github.io/ring-relay/', out = path.join(import.meta.dirname, 'ring-qr.html'); let pic;
  try { pic = svg(qr(page + '#k=' + fs.readFileSync(KEY, 'utf8').trim() + (n ? '&n=' + encodeURIComponent(n) : ''))); } catch (e) { console.log(e.message); process.exit(1); }
  fs.rmSync(out, { force: true }); fs.writeFileSync(out, `<!doctype html><meta charset="utf-8"><title>扫完删掉</title><body style="margin:0;display:grid;place-items:center;min-height:100vh;font:18px sans-serif"><div style="width:min(80vw,420px);text-align:center">${pic}<p>用手机相机扫。扫完把这个文件删掉，它就是钥匙。</p></div>`, { mode: 0o600 });
  console.log('画好了：' + out + '，用浏览器打开给手机扫，扫完删掉'); process.exit(0);
}
const L = await lock(fs.readFileSync(KEY, 'utf8').trim()), id = b64(crypto.getRandomValues(new Uint8Array(9))); let sent = 0, done = false;
const say = async o => P.send(L.toRing, await L.seal('to-ring', o));
const P = post(L.toMac, async t => {
  const o = await L.open('to-mac', t); if (!o || done) return;
  if (cmd === 'wait') { if (o.poke) { done = true; await say({ ack: o.id }); bye(0, new Date().toLocaleString('zh-CN'), '那头按了「想他了」'); } return; }
  if (o.re === id) { done = true; const { id: _, at, re, ...r } = o; bye(o.err || r.heart === null ? 1 : 0, JSON.stringify(r), ((Date.now() - sent) / 1000).toFixed(1) + ' 秒'); }
}, async up => { if (up && cmd !== 'wait') { if (!sent) { sent = 1; await new Promise(r => setTimeout(r, 1200)); sent = Date.now(); } if (sent > 1) await say({ id, do: cmd, n: n ? +n : undefined }); }   /* 又通了一个站就再说一遍：对面也许只在那个站。同一个 id，对面只当一回 */ else if (up && !sent) { sent = 1; console.log('耳朵开着'); } });
const max = cmd === 'wait' ? (+n || 60) * 60 : { heart: 60, blink: 75 }[cmd] || 12;
setTimeout(() => { if (!done) bye(1, cmd === 'wait' ? '到点了，没人按' : sent > 1 ? '没回话：手机那页没开着，或者没网' : '传话站一个都没连上'); }, max * 1000);
