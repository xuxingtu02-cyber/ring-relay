import { packet, good, heartOf, battOf, median, lock, b64 } from './ring.js';
let bad = 0; const ok = (c, m) => { console.log((c ? '  ' : '✗ ') + m); bad += !c; }, hex = p => Buffer.from(p).toString('hex');
ok(hex(packet('batt')) === '03' + '00'.repeat(14) + '03' && hex(packet('start')) === '690101' + '00'.repeat(12) + '6b', '跟 Mac 那版发出去的一样');
for (const x of ['reboot', 'constructor', '__proto__']) { let t = 0; try { packet(x); } catch { t = 1; } ok(t, '不会说 ' + x); }
const mk = (...b) => { const p = new Uint8Array(16); p.set(b); p[15] = p.reduce((a, c) => a + c, 0) & 255; return p; };
ok(heartOf(mk(0x69, 1, 0, 71)) === 71 && heartOf(mk(0x69, 1, 0, 0)) === null && heartOf(mk(0x69, 1, 1, 71)) === null && heartOf(mk(0x69, 3, 0, 98)) === null, '只认心率，0、报错、血氧不算');
ok(battOf(mk(3, 90, 1)).pct === 90 && median([87, 87, 86, 86, 86, 86, 84, 84]) === 86, '电量、中位数');
const k = b64(crypto.getRandomValues(new Uint8Array(32))), A = await lock(k), B = await lock(k), C = await lock(b64(crypto.getRandomValues(new Uint8Array(32))));
const m = await A.seal('to-ring', { do: 'blink' });
ok(!m.includes('blink') && !Buffer.from(m, 'base64url').toString('latin1').includes('blink'), '传出去的看不出写了什么'); ok(await C.open('to-ring', m) === null, '别的钥匙打不开'); ok(await B.open('to-mac', m) === null, '去的话不能当回话');
ok((await B.open('to-ring', m))?.do === 'blink', '自己的钥匙打得开'); ok(await B.open('to-ring', m) === null, '同一句再放一遍不认');
const u = Buffer.from(await A.seal('to-ring', { do: 'heart' }), 'base64url'); u[20] ^= 1; ok(await B.open('to-ring', u.toString('base64url')) === null, '改过一个字就打不开');
const old = await A.seal('to-ring', { do: 'heart' }); await new Promise(r => setTimeout(r, 30)); ok(await B.open('to-ring', old, 10) === null, '过期的不认'); ok(A.toRing === B.toRing && A.toRing !== A.toMac && !A.toRing.includes(k.slice(0, 8)), '两头去同一个地方，地址里没有钥匙');
const { pack, unpack } = await import('./post.js'); const long = pack(0x30, new Uint8Array(300).fill(7)), two = new Uint8Array([...pack(0xD0, []), ...long, 0x30]);
ok(hex(long.slice(0, 3)) === '30ac02', '长度照 MQTT 写（300 → ac 02）'); const [got, rest] = unpack(two); ok(got.length === 2 && got[1][1].length === 300 && rest.length === 1, '两包半粘在一起也分得开'); ok(unpack(long.slice(0, 100))[0].length === 0, '半包先攒着');
const { qr, svg } = await import('./qr.js'); const g = qr('https://example.com/#k=' + k), eye = [...'1111111100000110111011011101101110110000011111111'].map(Number);   // 真扫得出来另外拿相机验过，这里守住样子
ok(g.length === 41 && g.flat().every(v => v === 0 || v === 1) && [[0, 0], [0, 34], [34, 0]].every(([R, C]) => eye.every((v, i) => g[R + (i / 7 | 0)][C + i % 7] === v)) && svg(g).startsWith('<svg'), '二维码：41 格，三只眼睛都在');
let long2 = 0; try { qr('h'.repeat(135)); } catch { long2 = 1; } ok(long2 && qr('h'.repeat(134)).length === 41, '太长就说太长，不画一张扫不出的');
console.log(bad ? '有坏的 ' + bad : '全过'); process.exit(bad ? 1 : 0);
