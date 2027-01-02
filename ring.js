// 戒指的话和传话的锁。手机网页、Mac 那头、测试都用这一份。
export const SERV = '6e40fff0-b5a3-f393-e0a9-e50e24dcca9e', RX = '6e400002-b5a3-f393-e0a9-e50e24dcca9e', TX = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';
const CMDS = { batt: [0x03], blink: [0x10], start: [0x69, 1, 1], more: [0x69, 1, 3], stop: [0x6a, 1, 0, 0] };   // 只有这几句，别的不会说
const WEEK = n => { if (!Number.isInteger(n) || n < 0 || n > 6) throw new Error('只存得下七天'); return n; };
const ASK = {   // 翻它自己存的，都是读
  day: s => { if (!Number.isInteger(s) || s < 0 || s > 0xffffffff || s % 86400) throw new Error('要整天'); return [0x15, s & 255, s >> 8 & 255, s >> 16 & 255, s >>> 24]; },
  steps: n => [0x43, WEEK(n), 0x0f, 0, 0x5f, 1], stress: n => [0x37, WEEK(n)], hrv: n => [0x39, WEEK(n)],
};
export function packet(name, arg) {
  const c = Object.hasOwn(ASK, name) ? ASK[name](arg) : Object.hasOwn(CMDS, name) ? CMDS[name] : null; if (!c) throw new Error('不会说这句: ' + name);
  const p = new Uint8Array(16); p.set(c); p[15] = p.slice(0, 15).reduce((a, b) => a + b, 0) & 255; return p;
}
export const good = p => p.length === 16 && p[15] === (p.slice(0, 15).reduce((a, b) => a + b, 0) & 255);
export const heartOf = p => good(p) && p[0] === 0x69 && p[1] === 1 && p[2] === 0 && p[3] >= 30 && p[3] <= 220 ? p[3] : null;
export const battOf = p => good(p) && p[0] === 0x03 ? { pct: p[1], charging: !!p[2] } : null;
const hm = m => String(m / 60 | 0).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
export function dayDone(ps, op = 0x15) { const h = ps.find(p => p[0] === op && p[1] === 0); return ps.some(p => p[0] === op && p[1] === 255) || !!h && new Set(ps.filter(p => p[0] === op).map(p => p[1])).size >= h[2]; }
export function dayOf(ps) {   // 一天的心跳：[['08:30', 82], ...]；没存是 []
  const by = new Map(ps.filter(p => good(p) && p[0] === 0x15).map(p => [p[1], p])), h = by.get(0); if (by.has(255) || !h || !by.has(1)) return [];
  const v = [...by.get(1).slice(6, 15)], every = h[3] || 5; for (let i = 2; i < h[2]; i++) v.push(...(by.has(i) ? by.get(i).slice(2, 15) : new Array(13).fill(0)));
  return v.map((x, i) => [i * every, x]).filter(([m, x]) => m < 1440 && x >= 30 && x <= 220).map(([m, x]) => [hm(m), x]);
}
export const stepsOf = ps => ps.filter(p => good(p) && p[0] === 0x43 && p[1] !== 255 && p[1] !== 240).map(p => [p[4] * 15, p[9] | p[10] << 8]);   // [[第几分钟, 步数], ...]
export function slotsOf(ps, op) {   // 压力 0x37、HRV 0x39 的一天：[['09:30', 41], ...]；没打开、没存是 []
  const by = new Map(ps.filter(p => good(p) && p[0] === op).map(p => [p[1], p])), h = by.get(0); if (by.has(255) || !h || !by.has(1)) return [];
  const v = [...by.get(1).slice(3, 15)], every = h[3] || 30; for (let i = 2; i < h[2]; i++) v.push(...(by.has(i) ? by.get(i).slice(2, 15) : new Array(13).fill(0)));
  return v.map((x, i) => [i * every, x]).filter(([m, x]) => m < 1440 && x).map(([m, x]) => [hm(m), x]);
}
// 睡眠走另一条道，只会问这一句，是读
export const BIG = { serv: 'de5bf728-d711-4e47-af26-65e3012a5dc7', rx: 'de5bf72a-d711-4e47-af26-65e3012a5dc7', tx: 'de5bf729-d711-4e47-af26-65e3012a5dc7', ask: new Uint8Array([0xbc, 0x27, 1, 0, 0xff, 0, 0xff]) };
export function bigOf(b) {   // 一段段攒起来的字节 → 睡眠那本的内容；还没收全是 null
  for (let at = 0; b.length - at >= 6;) { if (b[at] !== 0xbc) { at++; continue; } const n = b[at + 2] | b[at + 3] << 8; if (b.length - at < 6 + n) return null; if (b[at + 1] === 0x27) return b.slice(at + 6, at + 6 + n); at += 6 + n; }
  return null;
}
const STAGE = { 2: '浅睡', 3: '深睡', 4: '做梦', 5: '醒着' };
export function nightsOf(b) {   // → [{ ago: 几天前醒的, from: '23:27', to: '06:30', eve: 是不是头一天晚上就睡了, seg: [['23:27', '浅睡', 30], ...] }]
  const out = []; for (let at = 1; at + 2 < b.length;) {
    const ago = b[at], n = b[at + 1], d = b.slice(at + 2, at + 2 + n); at += 2 + n; if (n < 4 || d.length < n) break;
    const a = d[0] | d[1] << 8, z = d[2] | d[3] << 8, seg = []; let t = a; for (let i = 4; i + 1 < n; i += 2) { if (d[i + 1] && STAGE[d[i]]) seg.push([hm(t % 1440), STAGE[d[i]], d[i + 1]]); t += d[i + 1]; }
    if (seg.length) out.push({ ago, from: hm(a % 1440), to: hm(z % 1440), eve: z < a, seg });
  } return out;
}
export const median = v => { const s = [...v].sort((a, b) => a - b), n = s.length; return Math.round((s[(n - 1) >> 1] + s[n >> 1]) / 2); };

const te = new TextEncoder(), td = new TextDecoder();
export const b64 = u => btoa(String.fromCharCode(...u)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64 = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
export async function lock(keyText) {
  const raw = unb64(keyText); if (raw.length !== 32) throw new Error('钥匙不对');
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
  const topic = async way => 'r' + b64(new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array([...raw, ...te.encode(way)])))).replace(/[-_]/g, 'x').slice(0, 40);
  const seen = new Set();
  return {
    toRing: await topic('to-ring'), toMac: await topic('to-mac'),
    async seal(way, obj) {   // way 也锁进去：发去戒指的话不能原样丢回来当回话
      const iv = crypto.getRandomValues(new Uint8Array(12)), body = te.encode(JSON.stringify({ id: b64(crypto.getRandomValues(new Uint8Array(9))), ...obj, at: Date.now() }));
      const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(way) }, key, body)); return b64(new Uint8Array([...iv, ...c]));
    },
    async open(way, text, maxAge = 60000) {   // 打不开、太旧、见过的，都是 null
      try {
        const u = unb64(text), o = JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12), additionalData: te.encode(way) }, key, u.slice(12))));
        if (Math.abs(Date.now() - o.at) > maxAge || seen.has(o.id)) return null; seen.add(o.id); return o;
      } catch { return null; }
    },
  };
}
