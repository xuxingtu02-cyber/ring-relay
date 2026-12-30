// 小邮差的邮筒：node house.mjs → body.stl、front.stl、hat.stl（毫米）。全是一层层拉伸，接缝处的面一块块补齐，出来是封死的一整块。
import fs from 'node:fs'; import path from 'node:path';
const area = p => p.reduce((s, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * y; }, 0) / 2, ccw = p => area(p) > 0 ? p : [...p].reverse(), cw = p => [...ccw(p)].reverse();
export function fill([outer, ...holes]) {   // 带洞的多边形 → 三角形（先把洞用一道缝接到外圈，再一只一只剪耳朵）
  let p = [...ccw(outer)]; const X = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), same = (a, b) => a[0] === b[0] && a[1] === b[1];
  const cross = (a, b, c, d) => !same(a, c) && !same(a, d) && !same(b, c) && !same(b, d) && X(a, b, c) * X(a, b, d) <= 1e-9 && X(c, d, a) * X(c, d, b) <= -1e-9;
  const rest = holes.map(cw).sort((a, b) => Math.max(...b.map(q => q[0])) - Math.max(...a.map(q => q[0])));
  while (rest.length) { const h = rest.shift(), all = [p, h, ...rest]; let best = null; h.forEach((a, i) => p.forEach((b, j) => { const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (best && d >= best[0]) return; if (all.some(c => c.some((u, k) => cross(a, b, u, c[(k + 1) % c.length])))) return; const s = p[(j + p.length - 1) % p.length], e = p[(j + 1) % p.length]; if (X(s, b, e) >= 0 ? !(X(s, b, a) > 0 && X(b, e, a) > 0) : (X(s, b, a) <= 0 && X(b, e, a) <= 0)) return; best = [d, i, j]; })); if (!best) throw new Error('洞接不上'); const [, i, j] = best; p = [...p.slice(0, j + 1), ...h.slice(i), ...h.slice(0, i + 1), ...p.slice(j)]; }
  const t = []; let guard = 0; while (p.length > 3) { let cut = false; for (const e of [1e-9, -1e-9]) { if (cut) break; for (let i = 0; i < p.length; i++) { const a = p[(i + p.length - 1) % p.length], b = p[i], c = p[(i + 1) % p.length]; if (X(a, b, c) <= e) continue; if (p.some(q => !same(q, a) && !same(q, b) && !same(q, c) && X(a, b, q) >= -e && X(b, c, q) >= -e && X(c, a, q) >= -e)) continue; t.push([a, b, c]); p.splice(i, 1); cut = true; break; } } if (!cut || guard++ > 5000) throw new Error('剪不动了 ' + p.length); } t.push(p); return t;
}
export class Solid {
  t = []; flat(z, poly, up) { for (const [a, b, c] of fill(poly)) this.t.push(up ? [[...a, z], [...b, z], [...c, z]] : [[...c, z], [...b, z], [...a, z]]); return this; }
  side(ring, z0, z1, out, top = ring) { const n = ring.length, fwd = area(ring) > 0 === out; for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = [...ring[i], z0], b = [...ring[j], z0], c = [...top[j], z1], d = [...top[i], z1]; this.t.push(...(fwd ? [[a, b, c], [a, c, d]] : [[b, a, d], [b, d, c]])); } return this; }
  open() { const m = new Map(), k = v => v.map(x => x.toFixed(5)).join(); for (const t of this.t) for (let i = 0; i < 3; i++) { const a = k(t[i]), b = k(t[(i + 1) % 3]), f = m.get(b + '|' + a); if (f) f > 1 ? m.set(b + '|' + a, f - 1) : m.delete(b + '|' + a); else m.set(a + '|' + b, (m.get(a + '|' + b) || 0) + 1); } return m.size; }
  get volume() { return this.t.reduce((s, [a, b, c]) => s + (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6, 0); }
  save(f) { const b = Buffer.alloc(84 + 50 * this.t.length); b.writeUInt32LE(this.t.length, 80); this.t.forEach((t, i) => t.forEach((v, j) => v.forEach((x, l) => b.writeFloatLE(x, 96 + 50 * i + 12 * j + 4 * l)))); fs.writeFileSync(f, b); }
}
const box = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], arc = (cx, cy, r, a0, a1, n = 10) => [...Array(n + 1)].map((_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; }), circle = (r, cx = 0, cy = 0, n = 72) => arc(cx, cy, r, 0, 360, n).slice(0, -1);
const round = (x0, y0, x1, y1, r) => [...arc(x1 - r, y0 + r, r, -90, 0, 5), ...arc(x1 - r, y1 - r, r, 0, 90, 5), ...arc(x0 + r, y1 - r, r, 90, 180, 5), ...arc(x0 + r, y0 + r, r, 180, 270, 5)];
// 板子 21 × 17.8；天线片 37.4～40 × 17.5～20；插头包的那层胶约 12 × 7
export const D = { W: 28, H: 35, wall: 2, deep: 44, pcbW: 17.8, pcbL: 21, pcbT: 2.6, lift: 4, gap: .3, fit: .2, R: 8 };
const { W, H, wall: w, deep, pcbW, pcbL, pcbT, lift, gap, fit, R } = D, hw = W / 2, arch = (o, extra = []) => { const x = hw - o, r = Math.max(R - o, 1); return [[-x, o], [x, o], ...extra.filter(p => p[0] > 0), ...arc(x - r, H - o - r, r, 0, 90, 12), ...arc(-x + r, H - o - r, r, 90, 180, 12), ...extra.filter(p => p[0] < 0)]; };
export function body() {
  const a = w + lift, b = a + pcbT, g = pcbW / 2 + gap, e = g - 1.2, x = hw - w, top = b + 1.8, k = 16;   // 两条带槽的肋，板子从前头推进去；后五毫米空着，让天线扣
  const usb = round(-6.75, a - 1.3, 6.75, a + 6.9, 2.5), outer = arch(0);
  const rib = s => [[s * x, w], [s * e, w], [s * e, a], [s * g, a], [s * g, b], [s * e, b], [s * e, top], [s * x, top]];
  const c2 = [...rib(1).slice(0, 1).map(() => [-x, w]), [-e, w], [e, w], [x, w], [x, top], ...arch(w).slice(2), [-x, top]], arch1 = arch(w).slice(2);
  const c1 = [[-e, w], [e, w], ...rib(1).slice(2), ...arch1, ...rib(-1).slice(2).reverse()];
  const s = new Solid(), z1 = w, z2 = w + k, z3 = w + deep;
  s.flat(0, [outer, usb], false).side(outer, 0, z1, true).side(usb, 0, z1, false).flat(z1, [c1, usb], true);
  s.side(outer, z1, z2, true).side(c1, z1, z2, false); s.flat(z2, [rib(1)], true).flat(z2, [rib(-1)], true);
  s.side(outer, z2, z3, true).side(c2, z2, z3, false).flat(z3, [outer, c2], true); return s;
}
const heart = (cx, cy, k) => [...Array(48)].map((_, i) => { const t = i / 48 * 2 * Math.PI; return [cx + k * 16 * Math.sin(t) ** 3, cy + k * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]; });
export function front() {   // 正面朝下印：投信口是通的（也透气），心是刻进去的
  const s = new Solid(), P = arch(0), slot = round(-8, 24.5, 8, 27.3, 1.2), line = round(-9.6, 29, 9.6, 29.9, .4), h = heart(0, 14.6, .36), o = arch(w + fit), i = arch(w + fit + 1.6), zf = .8, zp = 2.4, zl = zp + 4.5, a = w + lift, zq = zp + deep - pcbL - .4, prong = x => box(x, a - 2.2, x + 3.4, a + 1.4), q = [prong(-7.8), prong(4.4)];
  s.flat(0, [P, slot, line, h], false).side(P, 0, zp, true).side(slot, 0, zp, false).side(line, 0, zf, false).side(h, 0, zf, false).flat(zf, [line], false).flat(zf, [h], false);
  s.flat(zp, [P, o], true).flat(zp, [i, slot, ...q], true).side(o, zp, zl, true).side(i, zp, zl, false).flat(zl, [o, i], true); for (const p of q) s.side(p, zp, zq, true).flat(zq, [p], true); return s;   // 两根小腿顶住板子，插线时不往里跑
}
export function hat() {   // 邮差的帽子，平底，粘在顶上
  const n = 72, r0 = 7.6, r1 = 7.6, r2 = 10.4, brim = [...Array(n)].map((_, i) => { const t = i / n * 2 * Math.PI, f = Math.max(0, Math.sin(t)); return [Math.cos(t) * (r0 + .5 + 1.2 * f), Math.sin(t) * (r0 + .5 + 5.2 * f ** 1.3)]; }), A = circle(r0, 0, 0, n), B = circle(r1), C = circle(r2), T = circle(r2 - 1.6), s = new Solid();
  s.flat(0, [brim], false).side(brim, 0, 1.4, true).flat(1.4, [brim, A], true).side(A, 1.4, 4.6, true, B).side(B, 4.6, 7.6, true, C).side(C, 7.6, 9.4, true, T).flat(9.4, [T], true); return s;
}
if (process.argv[1] === import.meta.filename) for (const [n, f] of Object.entries({ body, front, hat })) { const s = f(); s.save(path.join(import.meta.dirname, n + '.stl')); const v = s.t.flat(), r = [0, 1, 2].map(i => (Math.max(...v.map(p => p[i])) - Math.min(...v.map(p => p[i]))).toFixed(1)); console.log(n, r.join(' × ') + ' mm', '面', s.t.length, '没封口的边', s.open(), '体积', (s.volume / 1000).toFixed(2) + ' cm³'); }
