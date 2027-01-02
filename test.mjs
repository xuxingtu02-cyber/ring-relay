import { packet, good, heartOf, battOf, dayDone, dayOf, stepsOf, slotsOf, BIG, bigOf, nightsOf, median, lock, b64 } from './ring.js';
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
// 翻存货：半小时一格，47 格摆在六包里，第 1 包先是日子再是 9 个数
ok(hex(packet('day', 1798502400)) === '1500f8326b' + '00'.repeat(10) + 'aa' && hex(packet('steps', 1)) === '43010f005f01' + '00'.repeat(9) + 'b3', '翻存货问的那句，跟 Mac 那版一样');
for (const [w, x] of [['day', 5], ['day', undefined], ['steps', 7], ['steps', -1]]) { let t = 0; try { packet(w, x); } catch { t = 1; } ok(t, `不会乱问 ${w} ${x}`); }
const slot = Array(48).fill(0); slot[0] = 66; slot[8] = 92; slot[9] = 255; slot[32] = 112; const ps = [mk(0x15, 0, 5, 30), mk(0x15, 1, 0, 0, 0, 0, ...slot.slice(0, 9)), ...[2, 3, 4].map(i => mk(0x15, i, ...slot.slice(9 + 13 * (i - 2), 22 + 13 * (i - 2))))];
ok(JSON.stringify(dayOf(ps)) === '[["00:00",66],["04:00",92],["16:00",112]]', '一天翻出来，时刻对得上，空的和怪数不算'); ok(!dayDone(ps.slice(0, 4)) && dayDone(ps) && dayDone([mk(0x15, 255)]) && dayOf([mk(0x15, 255)]).length === 0, '收齐才算完；没存就是没存');
ok(JSON.stringify(dayOf(ps.filter((_, i) => i !== 3))) === '[["00:00",66],["04:00",92],["16:00",112]]'.replace(',["16:00",112]', ''), '半路丢一包，后头的时刻不串'); ok(JSON.stringify(stepsOf([mk(0x43, 240, 2), mk(0x43, 0x26, 0x12, 0x29, 64, 0, 2, 9, 9, 9, 8, 1, 0)])) === '[[960,2057]]', '步数和钟头');
// 压力、HRV：第 1 包十二个数，往后一包十三个。跟 Mac 那版用同一份假数
const V = Object.assign(Array(51).fill(0), { 0: 41, 11: 33, 12: 55, 24: 62, 47: 60 }), Q = op => [mk(op, 0, 5, 30), mk(op, 1, 0, ...V.slice(0, 12)), ...[2, 3, 4].map(i => mk(op, i, ...V.slice(12 + 13 * (i - 2), 25 + 13 * (i - 2))))], J = JSON.stringify, want = '[["00:00",41],["05:30",33],["06:00",55],["12:00",62],["23:30",60]]';
ok(hex(packet('stress', 0)) === '37' + '00'.repeat(14) + '37' && hex(packet('hrv', 1)) === '3901' + '00'.repeat(13) + '3a', '问压力、HRV 的那两句，跟 Mac 那版一样'); for (const [w, x] of [['stress', 7], ['stress', undefined], ['hrv', -1]]) { let t = 0; try { packet(w, x); } catch { t = 1; } ok(t, `不会乱问 ${w} ${x}`); }
ok(J(slotsOf(Q(0x37), 0x37)) === want && J(slotsOf(Q(0x39).reverse(), 0x39)) === want, '一天的压力、HRV：时刻对得上，空格不算，包乱序也对'); ok(J(slotsOf(Q(0x37).filter((_, i) => i !== 2), 0x37)) === '[["00:00",41],["05:30",33],["23:30",60]]', '半路丢一包，后头的时刻不串');
ok(!slotsOf([mk(0x37, 255)], 0x37).length && !slotsOf(Q(0x37).slice(0, 1), 0x37).length && !slotsOf(Q(0x37), 0x39).length, '没存、没收全、认错门，都是空的'); ok(dayDone(Q(0x39), 0x39) && !dayDone(Q(0x39).slice(0, 4), 0x39) && dayDone([mk(0x37, 255)], 0x37) && !dayDone(Q(0x37), 0x39), '收齐才算完，各数各的');
// 睡眠：一晚一条，几天前、多长、几点睡、几点醒，后头两个一对
const night = (ago, a, z, ...s) => [ago, 4 + s.length * 2, a & 255, a >> 8, z & 255, z >> 8, ...s.flat()], msg = (k, b) => [0xbc, k, b.length & 255, b.length >> 8, 1, 2, ...b], S = [2, ...night(0, 1407, 390, [2, 30], [3, 60], [4, 20], [5, 3], [2, 250]), ...night(1, 30, 420, [2, 100], [9, 10], [3, 50])], U = a => new Uint8Array(a), [n0, n1] = nightsOf(U(S));
ok(hex(BIG.ask) === 'bc270100ff00ff', '问睡眠的那句，跟 Mac 那版一样'); ok(hex(bigOf(U([0, 1, ...msg(0x25, [9, 9]), ...msg(0x27, S)]))) === hex(U(S)) && [3, 6, 20, S.length + 5].every(i => bigOf(U(msg(0x27, S).slice(0, i))) === null), '前头夹着别的也挑得出来；没收全就说没收全');
ok(n0.ago === 0 && n0.eve && n0.from === '23:27' && n0.to === '06:30' && JSON.stringify(n0.seg.slice(0, 4)) === '[["23:27","浅睡",30],["23:57","深睡",60],["00:57","做梦",20],["01:17","醒着",3]]', '一段接一段，过零点不乱'); ok(n1.from === '00:30' && !n1.eve && JSON.stringify(n1.seg[1]) === '["02:20","深睡",50]', '零点后睡的不算头天晚上；不认得的那段跳过，时刻照走'); ok(!nightsOf(U([0])).length && !nightsOf(U(S.slice(0, 9))).length, '没有睡眠就是空的');
const M = await import('./ridge.mjs'), pic = M.draw('t', dayOf(ps).concat([['16:30', 80], ['17:00', 70]]), [['t', 960, 600]], { press: ['16:17'] }, 1025), cnt = k => pic.split(k).length - 1; ok(cnt('class="ridge"') === 3 && cnt('class="bridge"') === 2 && cnt('class="lamp"') === 1 && cnt('class="fog"') === 1 && !/NaN|undefined/.test(pic), '画得成山：断处有桥，按过的那下有灯笼，没到的地方有雾');
console.log(bad ? '有坏的 ' + bad : '全过'); process.exit(bad ? 1 : 0);
