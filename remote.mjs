// 电脑这头，给小机用的（Node 22 以上，不用装别的）：
//   node remote.mjs newkey            造一把钥匙，只做一次
//   node remote.mjs qr [小机的名字]    把带钥匙的链接画成二维码，存成一个文件，手机扫完就删
//   node remote.mjs ping | batt | blink [几回] | heart
//   node remote.mjs day [几天前]       把戒指存的一天倒进 days/，再 node ridge.mjs 画成山
//   node remote.mjs sleep             看戒指记的睡眠，也记进 days/
//   node remote.mjs mood [几天前]      看戒指记的压力和 HRV（要先打开），也记进 days/
//   node remote.mjs wait [分钟]        等手机那头按「想他了」，按了就退出（退出码 0），没按到点退出（1）
import { lock, b64, unb64, nightsOf } from './ring.js'; import { post } from './post.js'; import { qr, svg } from './qr.js'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const KEY = process.env.RING_KEY || path.join(import.meta.dirname, 'key'), [cmd, n] = process.argv.slice(2), bye = (c, ...a) => { console.log(...a); setTimeout(() => process.exit(c), 300); };
if (cmd === 'newkey') { if (fs.existsSync(KEY)) { console.log('已经有钥匙了，不覆盖'); process.exit(1); } fs.writeFileSync(KEY, b64(crypto.getRandomValues(new Uint8Array(32))), { mode: 0o600 }); console.log('钥匙写好了，在 ' + KEY + '（内容没打印，也别往聊天里贴）'); process.exit(0); }
if (!['qr', 'ping', 'blink', 'heart', 'batt', 'day', 'sleep', 'mood', 'wait'].includes(cmd)) { console.log('用法：node remote.mjs newkey | qr [名字] | ping | batt | blink [几回] | heart | day [几天前] | sleep | mood [几天前] | wait [分钟]'); process.exit(2); }
if (!fs.existsSync(KEY)) { console.log('还没有钥匙，先跑 node remote.mjs newkey'); process.exit(2); }
if (cmd === 'qr') {   // 链接里有钥匙，所以只存成文件，不打印
  const page = process.env.RING_PAGE || 'https://xuxingtu02-cyber.github.io/ring-relay/', out = path.join(import.meta.dirname, 'ring-qr.html'); let pic;
  try { pic = svg(qr(page + '#k=' + fs.readFileSync(KEY, 'utf8').trim() + (n ? '&n=' + encodeURIComponent(n) : ''))); } catch (e) { console.log(e.message); process.exit(1); }
  fs.rmSync(out, { force: true }); fs.writeFileSync(out, `<!doctype html><meta charset="utf-8"><title>扫完删掉</title><body style="margin:0;display:grid;place-items:center;min-height:100vh;font:18px sans-serif"><div style="width:min(80vw,420px);text-align:center">${pic}<p>用手机相机扫。扫完把这个文件删掉，它就是钥匙。</p></div>`, { mode: 0o600 });
  console.log('画好了：' + out + '，用浏览器打开给手机扫，扫完删掉'); process.exit(0);
}
const book = (date, f) => { const p = path.join(process.env.RING_DAYS || path.join(import.meta.dirname, 'days'), date + '.json'); fs.mkdirSync(path.dirname(p), { recursive: true, mode: 0o700 }); const d = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {}; f(d); fs.writeFileSync(p, JSON.stringify(d), { mode: 0o600 }); return p; };   // 一天一个本子，只在这台电脑上
const L = await lock(fs.readFileSync(KEY, 'utf8').trim()), id = b64(crypto.getRandomValues(new Uint8Array(9))), ask = b64(crypto.getRandomValues(new Uint8Array(9))); let sent = 0, done = false, asked = false, empty = null;
const say = async o => P.send(L.toRing, await L.seal('to-ring', o));
const P = post(L.toMac, async t => {
  const o = await L.open('to-mac', t); if (!o || done) return;
  if (cmd === 'wait') { if (o.poke) { done = true; await say({ ack: o.id }); const t = new Date(); book([t.getFullYear(), String(t.getMonth() + 1).padStart(2, '0'), String(t.getDate()).padStart(2, '0')].join('-'), d => (d.press ??= []).push(t.toTimeString().slice(0, 5))); bye(0, new Date().toLocaleString('zh-CN'), o.wave ? '那头挥手了：想他了' : '那头按了「想他了」'); } return; }
  if (o.re === ask) { if (o.ring) empty = null; return; }   // 那句「没牵着」作废，真牵着的那个还在忙
  if (o.re === id && (o.page && !o.ring || /没牵着/.test(o.err || ''))) {   // 手机那页开着、戒指却在小邮差手里：先别信，问问还有谁
    if (asked) return; asked = true; empty = o; await say({ id: ask, do: 'ping' }); return void setTimeout(() => { if (done || !empty) return; done = true; const { id: _, at, re, ...r } = empty; bye(o.err ? 1 : 0, JSON.stringify(r)); }, 4000); }
  if (o.re === id) { done = true; const { id: _, at, re, ...r } = o;
    if (r.day) { const { date, heart, steps } = r.day; if (!/^\d{4}-\d\d-\d\d$/.test(date)) return bye(1, '日子不对'); if (!heart.length) return bye(1, date + ' 没存心跳。先在 QRing 里打开「全天心率」，过一天再来'); const p = book(date, d => { d.heart = heart; d.steps = steps; }); return bye(0, `${date}：心跳 ${heart.length} 格，步数 ${steps.length} 个钟头，在 ${p}`); }
    if (r.mood) { const { date, stress, hrv } = r.mood; if (!/^\d{4}-\d\d-\d\d$/.test(date)) return bye(1, '日子不对'); if (!stress.length && !hrv.length) return bye(1, date + ' 没存压力和 HRV。没打开，或者才打开还没攒出来'); const p = book(date, d => { if (stress.length) d.stress = stress; if (hrv.length) d.hrv = hrv; }), last = (n, v) => `${n} ${v.length} 格` + (v.length ? '，末几格 ' + v.slice(-3).map(x => x.join(' ')).join('、') : ''); return bye(0, `${date}：${last('压力', stress)}；${last('HRV', hrv)}。在 ${p}`); }
    if (typeof r.sleep === 'string') { const ns = nightsOf(unb64(r.sleep)).sort((a, b) => a.ago - b.ago); if (!ns.length) return bye(1, '没记着睡觉：夜里没戴，或者还没睡过一晚');
      const len = m => (m >= 60 ? (m / 60 | 0) + ' 小时 ' : '') + m % 60 + ' 分', sum = (g, k) => g.filter(x => x[1] === k).reduce((a, x) => a + x[2], 0);
      const rows = ns.map(({ ago, eve, ...n }) => { const d = new Date(); d.setDate(d.getDate() - ago); const date = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'), p = book(date, x => { x.sleep = n; }); return [`${date}：${eve ? '头天晚上 ' : ''}${n.from} 睡下，${n.to} 醒。` + ['浅睡', '深睡', '做梦'].map(k => k + ' ' + len(sum(n.seg, k))).join('，') + `；中间醒着 ${n.seg.filter(x => x[1] === '醒着').length} 段，共 ${len(sum(n.seg, '醒着'))}`, p]; });
      return bye(0, rows[0][0] + '。记在 ' + rows[0][1] + (rows.length > 1 ? `（连着前头 ${rows.length - 1} 晚都记了）` : '')); }
    bye(o.err || r.heart === null ? 1 : 0, JSON.stringify(r), ((Date.now() - sent) / 1000).toFixed(1) + ' 秒'); }
}, async up => { if (up && cmd !== 'wait') { if (!sent) { sent = 1; await new Promise(r => setTimeout(r, 1200)); sent = Date.now(); } if (sent > 1) await say({ id, do: cmd, n: n ? +n : undefined }); }   /* 又通了一个站就再说一遍：对面也许只在那个站。同一个 id，对面只当一回 */ else if (up && !sent) { sent = 1; console.log('耳朵开着'); } });
if (cmd !== 'wait') setInterval(() => { if (sent > 1 && !done && P.ready) say({ id, do: cmd, n: n ? +n : undefined }); }, 4000).unref();   // 没人应就再说一遍，路上丢了一封也不要紧
const max = cmd === 'wait' ? (+n || 60) * 60 : { heart: 60, blink: 75, day: 30, sleep: 40, mood: 30 }[cmd] || 12;
setTimeout(() => { if (!done) bye(1, cmd === 'wait' ? '到点了，没人按' : sent > 1 ? '没回话：手机那页没开着，或者没网' : '传话站一个都没连上'); }, max * 1000);
