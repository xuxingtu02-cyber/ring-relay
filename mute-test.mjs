// 传话站哑了（信照送来，问它在不在它不答），这头发不发现得了。假的站，不上网
const all = []; let mute = true;
globalThis.WebSocket = class { constructor() { this.readyState = 0; all.push(this); setTimeout(() => { this.readyState = 1; this.onopen?.(); }, 5); }
  send(b) { const t = b[0] >> 4, say = (...x) => setTimeout(() => this.onmessage?.({ data: new Uint8Array(x).buffer }), 2); this.asked = (this.asked || 0) + (t === 12);
    if (t === 1) say(0x20, 2, 0, 0); if (t === 8) { say(0x90, 3, 0, 1, 0); this.mail = setInterval(() => say(0x30, 4, 0, 1, 97, 98), 20); } if (t === 12 && !this.mute) say(0xD0, 0); }
  close() { clearInterval(this.mail); this.readyState = 2; } };   // 死线：说了再见，对面不回，onclose 不来
const { post } = await import('./post.js'); let bad = 0; const ok = (c, m) => { console.log((c ? '  ' : '✗ ') + m); bad += !c; }, nap = ms => new Promise(r => setTimeout(r, ms));
let mail = 0; const ups = []; const P = post('a', () => mail++, n => ups.push(n), ['x'], 100);
await nap(60); all[0].mute = false; await nap(700); ok(all.length === 1 && all[0].asked >= 5 && P.ready === 1, '答得上来的站，一直坐着不走');
all[0].mute = true; const was = mail; await nap(260); ok(mail > was + 5 && P.ready === 0, '信照样来，可问它不答：两声之内就当它走了');
await nap(3000); ok(all.length === 2 && P.ready === 1 && ups.join() === '1,0,1', '三秒后换一条，又通了'); const kept = mail; await nap(60); ok(mail > kept, '新的那条收得到信');
P.close(); await nap(3200); ok(all.length === 2, '自己关的，不再去敲'); console.log(bad ? '有坏的 ' + bad : '全过'); process.exit(bad ? 1 : 0);
