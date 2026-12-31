// 传话：最小的 MQTT（3.1.1，QoS 0），走网页能用的 wss。两个公用站同时连，哪个通走哪个；重复的由锁那层认出来丢掉。
export const STATIONS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];
const te = new TextEncoder(), td = new TextDecoder();
const str = s => { const b = te.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
export function pack(head, body) { let n = body.length; const len = []; do { let d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; len.push(d); } while (n); return new Uint8Array([head, ...len, ...body]); }
export function unpack(buf) {   // 从攒着的字节里取整包：[[head, body], ...], 剩下的
  const out = []; let at = 0;
  while (buf.length - at >= 2) {
    let n = 0, m = 1, i = at + 1, d; do { if (i >= buf.length) return [out, buf.slice(at)]; if (i - at > 4) throw new Error('包坏了'); d = buf[i++]; n += (d & 127) * m; m *= 128; } while (d & 128);
    if (buf.length < i + n) break; out.push([buf[at], buf.slice(i, i + n)]); at = i + n;
  }
  return [out, buf.slice(at)];
}
export function post(topic, onText, onState = () => {}, stations = STATIONS, every = 25000) {
  const lines = stations.map(url => ({ url, ready: false })); let closed = false; const state = () => onState(lines.filter(l => l.ready).length);
  const open = l => {
    if (closed) return; let buf = new Uint8Array(0), ping, ws, owed = false, over = false; try { ws = l.ws = new WebSocket(url(l), 'mqtt'); } catch { return void setTimeout(open, 5000, l); } ws.binaryType = 'arraybuffer';
    const shut = () => { if (over) return; over = true; clearTimeout(late); clearInterval(ping); ws.onmessage = ws.onclose = null; try { ws.close(); } catch {} if (l.ready) { l.ready = false; state(); } if (!closed) setTimeout(open, 3000, l); };   // 线要是死透了，等它自己说再见得等很久，这头先当它走了
    const beat = () => { if (ws.readyState !== 1) return; if (owed) return shut(); owed = true; ws.send(new Uint8Array([0xC0, 0])); };   // 上回问的「在吗」还没答，就是哑了，换一条
    const late = setTimeout(shut, 10000);
    ws.onopen = () => ws.send(pack(0x10, [...str('MQTT'), 4, 2, 0, 45, ...str('r' + Math.random().toString(36).slice(2, 14))]));
    ws.onmessage = e => {
      let got; try { [got, buf] = unpack(new Uint8Array([...buf, ...new Uint8Array(e.data)])); } catch { return ws.close(); }
      for (const [h, b] of got) {
        if (h >> 4 === 2) { if (b[1] !== 0) return ws.close(); ws.send(pack(0x82, [0, 1, ...str(topic), 0])); clearInterval(ping); ping = setInterval(beat, every); }
        if (h >> 4 === 13) owed = false;
        if (h >> 4 === 9) { clearTimeout(late); if (b[2] > 2) return ws.close(); l.ready = true; state(); }
        if (h >> 4 === 3) { const n = b[0] << 8 | b[1], q = h >> 1 & 3; onText(td.decode(b.slice(2 + n + (q ? 2 : 0)))); }
      }
    };
    ws.onclose = shut; ws.onerror = () => {};
  };
  const url = l => l.url; lines.forEach(open);
  return {
    send(to, text) { const p = pack(0x30, [...str(to), ...te.encode(text)]); let n = 0; for (const l of lines) if (l.ready && l.ws.readyState === 1) { l.ws.send(p); n++; } return n; },
    wake() { for (const l of lines) if (l.ws && l.ws.readyState > 1 && !l.ready) open(l); }, close() { closed = true; lines.forEach(l => l.ws?.close()); }, get ready() { return lines.filter(l => l.ready).length; },
  };
}
