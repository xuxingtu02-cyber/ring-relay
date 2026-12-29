// 一天的山：先 node remote.mjs day，再 node ridge.mjs [日期] → out/<日期>.html。心跳越快山越高；断开一小时以上的地方搭桥；还没到的时候是雾；灯笼是 Ta 按「想你了」。
// 想在山上写字：events/<日期>.json 里 {"notes":[{"t":"16:00","say":"溜出去了"}],"rest":"后头还没走到"}。
import fs from 'node:fs'; import path from 'node:path';
export const W = 1600, H = 900, L = 70, R = 70, min = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
export const X = m => L + (W - L - R) * m / 1440, Y = b => 655 - (Math.min(Math.max(b, 45), 125) - 50) * 7.2;
export function parts(rows, gap = 60) { const out = [[]]; for (const r of rows) { const p = out.at(-1).at(-1); if (p && min(r[0]) - min(p[0]) > gap) out.push([]); out.at(-1).push(r); } return out.filter(p => p.length); }
const rnd = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
export function line(p) {   // 过每一个点，不冒过两头（单调三次）
  if (p.length < 2) return p; const n = p.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d.push((p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]));
  m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 / (1 / d[i - 1] + 1 / d[i]);
  const out = []; for (let i = 0; i < n - 1; i++) { const h = p[i + 1][0] - p[i][0]; for (let x = p[i][0]; x < p[i + 1][0]; x += 3) { const t = (x - p[i][0]) / h, a = t * t, b = a * t; out.push([x, (2 * b - 3 * a + 1) * p[i][1] + (b - 2 * a + t) * h * m[i] + (3 * a - 2 * b) * p[i + 1][1] + (b - a) * h * m[i + 1]]); } } out.push(p[n - 1]); return out;
}
const f = v => v.toFixed(1), path_ = a => a.map(([x, y], i) => (i ? 'L' : 'M') + f(x) + ' ' + f(y)).join('');
export function draw(day, rows, steps, ev, upto) {
  const g = rnd(20261229), ps = parts(rows), t = (x, y, s, o = '') => `<text x="${f(x)}" y="${f(y)}" ${o}>${s}</text>`; let s = '';
  // 天：从夜里走到天亮，再到黑
  s += `<defs><linearGradient id="sky"><stop offset="0" stop-color="#1b2140"/><stop offset=".24" stop-color="#2c3157"/><stop offset=".285" stop-color="#8a6478"/><stop offset=".31" stop-color="#e6a583"/><stop offset=".36" stop-color="#f1d9bd"/><stop offset=".5" stop-color="#e9e4d4"/><stop offset=".68" stop-color="#efd8b8"/><stop offset=".73" stop-color="#d98f74"/><stop offset=".78" stop-color="#5a4a68"/><stop offset=".85" stop-color="#262b4c"/><stop offset="1" stop-color="#191e3a"/></linearGradient>
<linearGradient id="m" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#3d5a55"/><stop offset=".55" stop-color="#2b4341"/><stop offset="1" stop-color="#1c2d2f"/></linearGradient><linearGradient id="foot" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#1c2d2f" stop-opacity="0"/><stop offset="1" stop-color="#1c2d2f"/></linearGradient>
<linearGradient id="fog"><stop offset="0" stop-color="#ece6d8" stop-opacity="0"/><stop offset="1" stop-color="#ece6d8" stop-opacity="1"/></linearGradient><filter id="b"><feGaussianBlur stdDeviation="16"/></filter><filter id="glow" x="-200%" y="-200%" width="500%" height="500%"><feGaussianBlur stdDeviation="9"/></filter></defs><rect width="${W}" height="${H}" fill="url(#sky)"/>`;
  for (let i = 0; i < 90; i++) { const x = X(g() * 385), y = 40 + g() * 330; s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(.6 + g() * 1.3)}" fill="#fff6df" opacity="${f(.35 + g() * .6)}"/>`; }
  s += `<circle cx="${f(X(95))}" cy="150" r="31" fill="#f6ecd0"/><circle cx="${f(X(95) + 13)}" cy="142" r="28" fill="#1f2545"/>`;
  // 后面两层是同一条山脊，远了就淡、就平
  const curves = ps.map(p => line(p.map(([h, b]) => [X(min(h)), Y(b)])));
  const flat = curves.flat(), soft = (x, w) => { let n = 0, v = 0; for (const [a, y] of flat) { const q = Math.exp(-(((a - x) / w) ** 2)); n += q; v += q * y; } return n > 1e-6 ? v / n : flat.at(-1)[1]; }, end = X(upto) + 260;
  for (const [w, k, up, c, o, sh] of [[95, .55, 118, '#8d9aa8', .38, 60], [48, .8, 52, '#5f7a7a', .5, -30]]) { const a = []; for (let x = -20; x <= end; x += 8) a.push([x, 620 - up + (soft(x + sh, w) - 590) * k]); s += `<path d="${path_(a)}V${H}H-20Z" fill="${c}" opacity="${o}"/>`; }
  s += `<rect x="-40" y="600" width="${W + 80}" height="70" fill="#f3e9d8" opacity=".28" filter="url(#b)"/>`;
  curves.forEach((a, i) => { const l = i ? 26 : a[0][0] + 5, last = i === curves.length - 1, r = last ? 230 : 26, z = a.at(-1); s += `<path class="ridge" d="M${f(a[0][0] - l)} ${H}L${f(a[0][0] - (i ? 9 : l))} ${f(a[0][1] + (i ? 70 : 6))}${path_(a).replace('M', 'L')}${last ? `C${f(z[0] + 60)} ${f(z[1] + 10)} ${f(z[0] + 130)} ${f(z[1] + 70)} ${f(z[0] + 230)} ${f(z[1] + 60)}V${H}` : `L${f(z[0] + 9)} ${f(z[1] + 70)}L${f(z[0] + r)} ${H}`}Z" fill="url(#m)"/><path d="${path_(a)}" fill="none" stroke="#f4dfbd" stroke-width="2.2" stroke-linejoin="round" opacity=".85"/>`; });
  const all = curves.flat(), at = m => { const x = X(m); return all.reduce((a, b) => Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a)[1]; };
  // 桥：没戴着的那一段，红绳搭过去
  for (let i = 0; i < curves.length - 1; i++) { const a = curves[i].at(-1), b = curves[i + 1][0], q = u => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u + 46 * 4 * u * (1 - u)]; const pts = [...Array(25)].map((_, j) => q(j / 24)); s += `<g class="bridge">` + pts.slice(1, -1).map(([x, y]) => `<path d="M${f(x)} ${f(y - 15)}V${f(y)}" stroke="#c23b35" stroke-width="1"/>`).join('') + `<path d="${path_(pts)}" stroke="#7b2f2b" stroke-width="4" fill="none"/><path d="${path_(pts.map(([x, y]) => [x, y - 15]))}" stroke="#d8453d" stroke-width="2.4" fill="none"/></g>`; }
  // 脚印：走得多的钟头密一点
  for (const [, m, n] of steps) { const k = Math.min(Math.round(n / 60), 26); for (let j = 0; j < k; j++) { const mm = m + 60 * (j + .5) / k; if (mm > upto || (ps.length > 1 && ps.some((p, i) => i && mm < min(p[0][0]) && mm > min(ps[i - 1].at(-1)[0])))) continue; s += `<ellipse class="step" cx="${f(X(mm))}" cy="${f(at(mm) + 20 + (j % 2) * 8)}" rx="3" ry="1.7" fill="#f4dfbd" opacity=".75"/>`; } }
  // 灯笼：她按「想他了」
  (ev.press || []).forEach((h, i, all_) => { const m = min(h), near = i && m - min(all_[i - 1]) < 25, x = X(m) + (near ? 15 : 0), y = at(m) - 6, top = near ? 96 : 62; s += `<g class="lamp"><path d="M${f(x)} ${f(y)}V${f(y - top)}" stroke="#7b2f2b" stroke-width="2"/><circle cx="${f(x)}" cy="${f(y - top + 9)}" r="22" fill="#ff7a55" opacity=".75" filter="url(#glow)"/><rect x="${f(x - 8)}" y="${f(y - top - 2)}" width="16" height="21" rx="7" fill="#d8322c"/><path d="M${f(x - 4)} ${f(y - top + 19)}h8" stroke="#f2c46a" stroke-width="3"/></g>`; });
  s += `<rect y="790" width="${W}" height="110" fill="url(#foot)"/>`;
  // 雾：还没走到
  const fx = X(upto); if (upto < 1380) s += `<rect class="fog" x="${f(fx - 30)}" y="0" width="180" height="${H}" fill="url(#fog)"/><rect x="${f(fx + 149)}" y="0" width="${f(W - fx - 149)}" height="${H}" fill="#ece6d8"/>`;
  // 字
  s += `<g font-family="'Songti SC',serif" font-size="21" text-anchor="middle">`;
  for (const { t: h, say, dy = -24, dx = 0, in: inside, down, dark } of ev.notes || []) { const m = min(h), x = X(m) + dx, y = at(m) + dy, c = !dark && (inside || m < 400 || m > 1080) ? '#f6e7cc' : '#4a3226'; if (down) [...say].forEach((z, i) => s += t(x, y + i * 25, z, `fill="${c}"`)); else s += t(x, y, say, `fill="${c}"`); }
  for (let h = 0; h <= 24; h += 3) if (h * 60 <= upto + 20) s += t(X(h * 60), 868, h + ' 点', 'fill="#dfd3bb" font-size="18" opacity=".8"');
  if (upto < 1200) s += t((fx + 150 + W) / 2, 430, ev.rest || '后头还没走到', 'fill="#8a7a68" font-size="26"');
  s += `</g>`; const bs = rows.map(r => r[1]);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${day}，心跳画成的山，最低 ${Math.min(...bs)}，最高 ${Math.max(...bs)}">${s}</svg>`;
}
if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const now = new Date(), pad = v => String(v).padStart(2, '0'), today = [now.getFullYear(), pad(now.getMonth() + 1), pad(now.getDate())].join('-'), day = process.argv[2] || today, dir = import.meta.dirname; if (!/^\d{4}-\d\d-\d\d$/.test(day)) { console.log('日期写成 2027-01-05 这样'); process.exit(2); }
  const F = path.join(process.env.RING_DAYS || path.join(dir, 'days'), day + '.json'), E = path.join(dir, 'events', day + '.json'); if (!fs.existsSync(F) || !JSON.parse(fs.readFileSync(F)).heart?.length) { console.log(day + ' 还没倒出来，先跑 node remote.mjs day'); process.exit(1); }
  const d = JSON.parse(fs.readFileSync(F)), ev = { press: d.press, ...(fs.existsSync(E) ? JSON.parse(fs.readFileSync(E)) : {}) }, rows = d.heart, last = min(rows.at(-1)[0]), svg = draw(day, rows, (d.steps || []).map(([m, n]) => [day, m, n]), ev, day !== today || last >= 1380 ? 1440 : last + 5); fs.mkdirSync(path.join(dir, 'out'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'out', day + '.html'), `<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>一天的山 ${day}</title><style>body{margin:0;min-height:100vh;background:#15192f;display:grid;place-items:center}svg{width:100vw;height:auto;max-height:100vh;display:block}</style>${svg}</html>`); console.log(path.join(dir, 'out', day + '.html'), rows.length + ' 格');
}
