// 二维码：只做一种尺寸（第 6 版，纠错 L，最多装 134 个字节），够装一条带钥匙的链接。不联网，不装别的东西。
const SIZE = 41, DATA = 136, BLOCKS = 2, EC = 18;
const EXP = [], LOG = []; for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 285; }
const mul = (a, b) => a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0;
const GEN = (() => { let g = [1]; for (let i = 0; i < EC; i++) { const n = [...g, 0]; g.forEach((c, j) => n[j + 1] ^= mul(c, EXP[i])); g = n; } return g; })();
const rest = d => { const r = [...d, ...Array(EC).fill(0)]; for (let i = 0; i < d.length; i++) { const c = r[i]; if (c) GEN.forEach((g, j) => r[i + j] ^= mul(g, c)); } return r.slice(-EC); };
function words(text) {
  const b = [...new TextEncoder().encode(text)]; if (b.length > 134) throw new Error('链接太长了，名字取短一点');
  const bits = []; const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push(v >> i & 1); };
  put(4, 4); put(b.length, 8); b.forEach(x => put(x, 8)); put(0, Math.min(4, DATA * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const w = []; for (let i = 0; i < bits.length; i += 8) w.push(parseInt(bits.slice(i, i + 8).join(''), 2)); for (let i = 0; w.length < DATA; i++) w.push(i % 2 ? 17 : 236);
  const n = DATA / BLOCKS, ds = [...Array(BLOCKS)].map((_, i) => w.slice(i * n, i * n + n)), es = ds.map(rest), out = [];
  for (let i = 0; i < n; i++) ds.forEach(d => out.push(d[i])); for (let i = 0; i < EC; i++) es.forEach(e => out.push(e[i])); return out;
}
const MASK = [(r, c) => (r + c) % 2, r => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => ((r >> 1) + Math.floor(c / 3)) % 2, (r, c) => r * c % 2 + r * c % 3, (r, c) => (r * c % 2 + r * c % 3) % 2, (r, c) => ((r + c) % 2 + r * c % 3) % 2];
function draw(cw, m) {
  const g = [...Array(SIZE)].map(() => Array(SIZE).fill(null)), set = (r, c, v) => { if (r >= 0 && c >= 0 && r < SIZE && c < SIZE) g[r][c] = v ? 1 : 0; };
  for (const [R, C] of [[0, 0], [0, SIZE - 7], [SIZE - 7, 0]]) for (let r = -1; r < 8; r++) for (let c = -1; c < 8; c++) { const d = Math.max(Math.abs(r - 3), Math.abs(c - 3)); set(R + r, C + c, d !== 2 && d < 4); }
  for (let r = -2; r < 3; r++) for (let c = -2; c < 3; c++) set(34 + r, 34 + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
  for (let i = 8; i < SIZE - 8; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  let f = 1 << 3 | m, e = f << 10; for (let i = 14; i >= 10; i--) if (e >> i & 1) e ^= 0x537 << (i - 10); f = (f << 10 | e) ^ 0x5412;   // 纠错 L = 01
  for (let i = 0; i < 15; i++) { const v = f >> i & 1; if (i < 6) set(i, 8, v); else if (i < 8) set(i + 1, 8, v); else set(SIZE - 15 + i, 8, v); if (i < 8) set(8, SIZE - 1 - i, v); else if (i < 9) set(8, 7, v); else set(8, 14 - i, v); }
  set(SIZE - 8, 8, 1);
  let n = 0; for (let c = SIZE - 1, up = true; c > 0; c -= 2, up = !up) { if (c === 6) c--; for (let k = 0; k < SIZE; k++) { const r = up ? SIZE - 1 - k : k; for (const x of [c, c - 1]) if (g[r][x] === null) { const v = n < cw.length * 8 ? cw[n >> 3] >> (7 - n % 8) & 1 : 0; n++; g[r][x] = v ^ (MASK[m](r, x) === 0 ? 1 : 0); } } }
  return g;
}
function ugly(g) {   // 越小越好认
  let s = 0; const lines = [...g, ...g[0].map((_, c) => g.map(r => r[c]))];
  for (const l of lines) { let run = 1; for (let i = 1; i <= SIZE; i++) if (l[i] === l[i - 1]) run++; else { if (run > 4) s += run - 2; run = 1; } const t = l.join(''); for (const p of ['10111010000', '00001011101']) for (let i = t.indexOf(p); i >= 0; i = t.indexOf(p, i + 1)) s += 40; }
  for (let r = 1; r < SIZE; r++) for (let c = 1; c < SIZE; c++) if (g[r][c] === g[r - 1][c] && g[r][c] === g[r][c - 1] && g[r][c] === g[r - 1][c - 1]) s += 3;
  return s + 10 * Math.floor(Math.abs(g.flat().reduce((a, b) => a + b) / SIZE ** 2 * 20 - 10));
}
export function qr(text) { const cw = words(text); return MASK.map((_, m) => draw(cw, m)).map(g => [ugly(g), g]).sort((a, b) => a[0] - b[0])[0][1]; }
export const svg = g => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE + 8} ${SIZE + 8}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${g.flatMap((r, y) => r.map((v, x) => v ? `M${x + 4} ${y + 4}h1v1h-1z` : '')).join('')}"/></svg>`;
