// 手机那页开着没牵戒指，小邮差牵着：谁的话算数。用一次性的钥匙真走一趟传话站
import { lock, b64 } from './ring.js'; import { post } from './post.js'; import { execFile } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
let bad = 0; const ok = (c, m) => { console.log((c ? '  ' : '✗ ') + m); bad += !c; };
async function round(board, cmd) {
  const D = fs.mkdtempSync(path.join(os.tmpdir(), 'rt-')), kf = path.join(D, 'key'), k = b64(crypto.getRandomValues(new Uint8Array(32))); fs.writeFileSync(kf, k); const ends = [];
  const end = async f => { const L = await lock(k); let up; const on = new Promise(r => up = r); const P = post(L.toRing, async t => { const o = await L.open('to-ring', t); if (o) f(o, async a => P.send(L.toMac, await L.seal('to-mac', { re: o.id, ...a }))); }, n => n && up()); ends.push(P); await on; };
  await Promise.all([end((o, say) => say(o.do === 'ping' ? { page: true, ring: false } : { err: '手机那页开着，但没牵着戒指' })), board && end((o, say) => o.do === 'ping' ? say({ board: true, ring: true }) : setTimeout(say, 6000, { batt: { pct: 71, charging: false } }))]);
  const r = await new Promise(r => execFile(process.execPath, ['remote.mjs', cmd], { cwd: import.meta.dirname, env: { ...process.env, RING_KEY: kf } }, (e, out) => r({ code: e?.code ?? 0, out: out.trim() }))); ends.forEach(P => P.close()); fs.rmSync(D, { recursive: true }); return r;
}
const [a, b, c, d] = await Promise.all([round(true, 'batt'), round(false, 'batt'), round(true, 'ping'), round(false, 'ping')]);
ok(a.code === 0 && a.out.includes('71'), '小邮差慢六秒，也等它的：' + a.out); ok(b.code === 1 && b.out.includes('没牵着'), '只有那页，照实说没牵着：' + b.out);
ok(c.code === 0 && c.out.includes('board'), '问谁在，答的是牵着的那个：' + c.out); ok(d.code === 0 && d.out.includes('"ring":false'), '只有那页也算在：' + d.out);
console.log(bad ? bad + ' 条没过' : '全过'); process.exit(bad ? 1 : 0);
