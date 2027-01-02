// 小邮差：一块 ESP32-S3，替手机牵着戒指。话跟手机那页说的一样，锁也一样，电脑那头不用改。
// Wi-Fi、戒指的名字、钥匙写在 secrets.h（照 secrets.example.h），那个文件别给人。
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <BLEDevice.h>
#include <mbedtls/gcm.h>
#include <mbedtls/sha256.h>
#include <mbedtls/base64.h>
#include <sys/time.h>
#include <lwip/netdb.h>
#include <algorithm>
#include <vector>
#include "words.h"
#include "secrets.h"   // 要在 waves.h 前头，里头的歇几分钟才算数
#include "waves.h"

static const char *SERV = "6e40fff0-b5a3-f393-e0a9-e50e24dcca9e", *RX_ID = "6e400002-b5a3-f393-e0a9-e50e24dcca9e", *TX_ID = "6e400003-b5a3-f393-e0a9-e50e24dcca9e";
#define SAY(...) Serial.printf(__VA_ARGS__)

// ---- 锁：跟 ring.js 的 lock 是同一把 ----
uint8_t raw[32]; String toRing, toMac;
String b64(const uint8_t *d, size_t n) {
  std::vector<uint8_t> o(n * 4 / 3 + 8); size_t w = 0; mbedtls_base64_encode(o.data(), o.size(), &w, d, n);
  String s; for (size_t i = 0; i < w; i++) { char c = o[i]; if (c == '=') break; s += c == '+' ? '-' : c == '/' ? '_' : c; } return s;
}
bool unb64(String s, std::vector<uint8_t> &o) {
  s.replace('-', '+'); s.replace('_', '/'); while (s.length() % 4) s += '='; o.resize(s.length()); size_t w = 0;
  if (mbedtls_base64_decode(o.data(), o.size(), &w, (const uint8_t *)s.c_str(), s.length())) return false; o.resize(w); return true;
}
String topicOf(const char *way) {
  std::vector<uint8_t> v(raw, raw + 32); v.insert(v.end(), way, way + strlen(way)); uint8_t h[32]; mbedtls_sha256(v.data(), v.size(), h, 0);
  String t = b64(h, 32); t.replace('-', 'x'); t.replace('_', 'x'); return "r" + t.substring(0, 39 + 1);
}
int64_t nowMs() { timeval t; gettimeofday(&t, nullptr); return (int64_t)t.tv_sec * 1000 + t.tv_usec / 1000; }
bool clockOk() { return time(nullptr) > 1700000000; }
String newId() { uint8_t b[9]; esp_fill_random(b, 9); return b64(b, 9); }
String seal(const char *way, const String &fields, String id = "") {   // way 也锁进去，发去戒指的话不能原样丢回来当回话
  if (!id.length()) id = newId(); String j = "{\"id\":\"" + id + "\"," + fields + ",\"at\":" + String((long long)nowMs()) + "}"; size_t n = j.length();
  std::vector<uint8_t> o(12 + n + 16); esp_fill_random(o.data(), 12); mbedtls_gcm_context g; mbedtls_gcm_init(&g); mbedtls_gcm_setkey(&g, MBEDTLS_CIPHER_ID_AES, raw, 256);
  int e = mbedtls_gcm_crypt_and_tag(&g, MBEDTLS_GCM_ENCRYPT, n, o.data(), 12, (const uint8_t *)way, strlen(way), (const uint8_t *)j.c_str(), o.data() + 12, 16, o.data() + 12 + n); mbedtls_gcm_free(&g);
  return e ? String() : b64(o.data(), o.size());
}
String field(const String &j, const char *k) {   // 只认自己人写的那几样，开锁以后才走到这儿
  String key = String("\"") + k + "\":"; int i = j.indexOf(key); if (i < 0) return ""; i += key.length();
  if (j[i] == '"') { int e = j.indexOf('"', i + 1); return e < 0 ? String() : j.substring(i + 1, e); }
  int e = i; while (e < (int)j.length() && j[e] != ',' && j[e] != '}') e++; return j.substring(i, e);
}
String seen[48]; int seenAt = 0;
bool openIt(const char *way, const String &text, String &out) {   // 打不开、太旧、见过的，都不理
  std::vector<uint8_t> u; if (text.length() > 2000 || !unb64(text, u) || u.size() < 29 || !clockOk()) return false; size_t n = u.size() - 28; std::vector<uint8_t> p(n + 1, 0);
  mbedtls_gcm_context g; mbedtls_gcm_init(&g); mbedtls_gcm_setkey(&g, MBEDTLS_CIPHER_ID_AES, raw, 256);
  int e = mbedtls_gcm_auth_decrypt(&g, n, u.data(), 12, (const uint8_t *)way, strlen(way), u.data() + 12 + n, 16, u.data() + 12, p.data()); mbedtls_gcm_free(&g); if (e) return false;
  out = String((const char *)p.data()); int64_t d = nowMs() - atoll(field(out, "at").c_str()); if (d > 60000 || d < -60000) return false;
  String id = field(out, "id"); if (!id.length()) return false; for (auto &s : seen) if (s == id) return false; seen[seenAt++ % 48] = id; return true;
}

// ---- 传话：最小的 MQTT（3.1.1，QoS 0），两个站同时连 ----
std::vector<String> jobs; void heard(const String &);
#ifdef TRIAL
#define HEAR SAY
#else
#define HEAR(...)
#endif
bool alone();   // 一个站都没通着
struct Station {
  const char *host; WiFiClientSecure c; std::vector<uint8_t> buf; bool ready = false; int fails = 0; uint32_t next = 0, pinged = 0, since = 0, last = 0, asked = 0; std::vector<uint32_t> doors; uint32_t at = 0, bad = 0;   // 一个站有几个门牌，哑了就换一个敲
  void put(uint8_t head, const std::vector<uint8_t> &b) { std::vector<uint8_t> o{head}; size_t n = b.size(); do { uint8_t d = n % 128; n /= 128; o.push_back(n ? d | 128 : d); } while (n); o.insert(o.end(), b.begin(), b.end()); c.write(o.data(), o.size()); }
  static void str(std::vector<uint8_t> &v, const String &s) { v.push_back(s.length() >> 8); v.push_back(s.length() & 255); v.insert(v.end(), s.c_str(), s.c_str() + s.length()); }
  uint32_t pick(uint32_t ip) {
#ifdef FIRST_DOOR
    if (!at) ip = FIRST_DOOR;   // 试哑门用
#endif
    if (ip && std::find(doors.begin(), doors.end(), ip) == doors.end()) { if (doors.size() > 5) doors.erase(doors.begin()); doors.push_back(ip); }
    if (ip && ip != bad) return ip; for (auto d : doors) if (d != bad) return d; return ip; }
  void drop(const char *why) { SAY("%s：%s\n", host, why); if (WiFi.status() == WL_CONNECTED) bad = at; ready = false; asked = 0; c.stop(); buf.clear(); next = millis() + 4000; }
  void poll() {
    if (WiFi.status() != WL_CONNECTED) { if (c || ready) drop("没网"); return; }
    if (!c.connected()) { if (ready || buf.size()) drop("那头挂了"); if ((int32_t)(millis() - next) < 0) return; next = millis() + 8000; uint32_t t0 = millis(); addrinfo q = {}, *a = nullptr; q.ai_family = AF_INET; q.ai_socktype = SOCK_STREAM; at = pick(!getaddrinfo(host, nullptr, &q, &a) && a ? ((sockaddr_in *)a->ai_addr)->sin_addr.s_addr : 0); bool in = at && (c.setInsecure(), c.setHandshakeTimeout(8), c.setConnectionTimeout(3000), c.connect(IPAddress(at), 8883, host, nullptr, nullptr, nullptr)); if (a) freeaddrinfo(a);   // 走套了壳的 8883：手机流量上不套壳的 1883 连得上、听不见。不验对方证件，因为里头的话早用自己的钥匙锁过了
        // 不用 WiFiClient 自己查门牌：它跟对表撞上会摔
      if (!in) { bad = at; SAY("%s：敲不开门，%lu 毫秒\n", host, millis() - t0); next = millis() + (fails < 6 ? 8000 << fails++ : 600000); if (alone()) next = millis() + 5000; return; } fails = 0;
      std::vector<uint8_t> v; str(v, "MQTT"); v.insert(v.end(), {4, 2, 0, 45}); String id = "r" + newId() ; id.replace('-', 'x'); id.replace('_', 'x'); str(v, id); put(0x10, v); SAY("%s：敲开了 %s，%lu 毫秒\n", host, c.remoteIP().toString().c_str(), millis() - t0); since = last = millis(); return; }
    while (c.available()) { uint8_t t[256]; int n = c.read(t, sizeof t); if (n <= 0) break; HEAR("  %s 来 %d 字\n", host, n); buf.insert(buf.end(), t, t + n); if (buf.size() > 8000) return drop("话太长"); }
    while (buf.size() >= 2) { size_t n = 0, m = 1, i = 1; uint8_t d; bool part = false; do { if (i >= buf.size()) { part = true; break; } if (i > 4) return drop("包坏了"); d = buf[i++]; n += (d & 127) * m; m *= 128; } while (d & 128); if (part || buf.size() < i + n) break;
      std::vector<uint8_t> b(buf.begin() + i, buf.begin() + i + n); uint8_t h = buf[0]; buf.erase(buf.begin(), buf.begin() + i + n);
      if (h >> 4 == 2) { if (b.size() < 2 || b[1]) return drop("不让进"); std::vector<uint8_t> v{0, 1}; str(v, toRing); v.push_back(0); put(0x82, v); }
      else if (h >> 4 == 9) { if (b.size() < 3 || b[2] > 2) return drop("不让听"); ready = true; pinged = millis(); SAY("通着 %s\n", host); }
      else if (h >> 4 == 13) last = millis();   // 只有这句「我在」才说明我的话它听得见。别人捎来的信不算：耳朵好使，嗓子哑着，照样收得到信
      else if (h >> 4 == 3 && b.size() > 2) { size_t k = 2 + (b[0] << 8 | b[1]) + ((h >> 1 & 3) ? 2 : 0); if (k <= b.size()) heard(String((const char *)b.data() + k, b.size() - k)); } }
    if (!ready && millis() - since > 10000) return drop("等太久"); if (!ready) return;
    if (asked && (int32_t)(last - asked) >= 0) asked = 0; if (asked && millis() - asked > 12000) return drop("没动静");   // 问了不应就重敲
    if (millis() - pinged > 5000) { pinged = millis(); if (!asked) asked = pinged; uint8_t p[2] = {0xC0, 0}; c.write(p, 2); HEAR("  %s 问一声\n", host); }   // 五秒问一声：手机热点上，线闲着几秒就叫人掐了
  }
  void say(const String &t) { if (!ready) return; std::vector<uint8_t> v; str(v, toMac); v.insert(v.end(), t.c_str(), t.c_str() + t.length()); put(0x30, v); }
} st[] = {{"broker.emqx.io"}, {"broker.hivemq.com"}};
bool alone() { for (auto &s : st) if (s.ready) return false; return true; }
void tell(const String &fields) { if (!clockOk()) return; String t = seal("to-mac", fields); for (auto &s : st) s.say(t); }

// ---- 戒指：只会说这几句 ----
BLEClient *cl; BLERemoteCharacteristic *rx; volatile bool held = false; QueueHandle_t ears; 
uint8_t sumOf(const uint8_t *p) { uint8_t s = 0; for (int i = 0; i < 15; i++) s += p[i]; return s; }
Waves waves; volatile uint32_t waved = 0; void onWave() { waves.seen(millis()); waved = waved + 1; }
void onRing(BLERemoteCharacteristic *, uint8_t *d, size_t n, bool) { if (n != 16 || d[15] != sumOf(d)) return; if (d[0] == 0x02) { if (d[1] == 2) onWave(); return; } P16 p; memcpy(p.b, d, 16); xQueueSend(ears, &p, 0); }
bool talk(Word w) { static const uint8_t W[5][3] = {{0x03}, {0x10}, {0x69, 1, 1}, {0x69, 1, 3}, {0x6a, 1, 0}}; uint8_t p[16] = {0}; memcpy(p, W[w], 3); p[15] = sumOf(p); return held && rx && rx->writeValue(p, 16, false); }
bool ask(uint8_t op, const uint8_t *arg, int n) { uint8_t p[16] = {0}; if (op != 0x15 && op != 0x43 && op != 0x37 && op != 0x39) return false; p[0] = op; memcpy(p + 1, arg, n); p[15] = sumOf(p); return held && rx && rx->writeValue(p, 16, false); }   // 翻它自己存的，都是读
struct Hands : BLEClientCallbacks { void onConnect(BLEClient *) override {} void onDisconnect(BLEClient *) override { held = false; SAY("戒指松手了\n"); } } hands;
void rest(uint32_t ms) { uint32_t t = millis(); do { for (auto &s : st) s.poll(); delay(15); } while (millis() - t < ms); }   // 等的时候也听着外头
bool until(uint8_t op, P16 &p, uint32_t ms) { uint32_t t = millis(); while (millis() - t < ms) { while (xQueueReceive(ears, &p, 0)) if (p.b[0] == op) return true; rest(10); } return false; }
int battery(bool &charging) { P16 p; xQueueReset(ears); for (int i = 0; i < 2; i++) if (talk(BATT) && until(0x03, p, 3000)) { charging = p.b[2]; return p.b[1]; } return -1; }
volatile bool scanned; void scanDone(BLEScanResults) { scanned = true; }
bool grab() {
  BLEScan *sc = BLEDevice::getScan(); sc->setActiveScan(true); sc->setInterval(100); sc->setWindow(80); scanned = false; if (!sc->start(10, scanDone, false)) return false; for (uint32_t t = millis(); !scanned && millis() - t < 13000;) rest(50); BLEScanResults *r = sc->getResults(); int best = -1; int n = r->getCount();   // 戒指三四秒才广播一声
  for (int i = 0; i < n; i++) { BLEAdvertisedDevice d = r->getDevice(i); if (d.haveName()) SAY("  %s %d\n", d.getName().c_str(), d.getRSSI()); if (d.haveName() && d.getName() == RING_NAME && (best < 0 || d.getRSSI() > r->getDevice(best).getRSSI())) best = i; }
  SAY("周围 %d 样，%s\n", n, best < 0 ? "没见着戒指" : "见着戒指了"); if (best < 0) { sc->clearResults(); return false; }
  BLEAdvertisedDevice d = r->getDevice(best); SAY("信号 %d\n", d.getRSSI()); bool ok = false; const char *step = "连上";
  if (cl->connect(d.getAddress(), d.getAddressType(), 12000)) { step = "找说话的地方"; auto *s = cl->getService(SERV); if (s) { step = "找嘴和耳朵"; rx = s->getCharacteristic(RX_ID); auto *tx = s->getCharacteristic(TX_ID); if (rx && tx) { tx->registerForNotify(onRing); held = true; step = "问电量"; bool c; int b = battery(c); if (b >= 0) { ok = true; SAY("牵上了，电量 %d%%\n", b); } } } }
  if (!ok) { SAY("停在「%s」\n", step); held = false; rx = nullptr; if (cl->isConnected()) cl->disconnect(); } sc->clearResults(); return ok;
}
void heart(const String &re) {
  std::vector<int> v; P16 p; xQueueReset(ears); talk(START); uint32_t t = millis();
  while (held && v.size() < 8 && millis() - t < 40000) { if (until(0x69, p, 4000)) { if (p.b[1] == 1 && !p.b[2] && p.b[3] >= 30 && p.b[3] <= 220) v.push_back(p.b[3]); } else talk(MORE); } talk(STOP);
  if (v.empty()) return tell("\"re\":\"" + re + "\",\"heart\":null"); String all; for (int x : v) all += (all.length() ? "," : "") + String(x); std::sort(v.begin(), v.end()); int m = (v[(v.size() - 1) / 2] + v[v.size() / 2] + 1) / 2;
  tell("\"re\":\"" + re + "\",\"heart\":{\"bpm\":" + String(m) + ",\"all\":[" + all + "]}");
}
void collect(uint8_t op, std::vector<P16> &v) { P16 p; uint32_t wait = 6000; while (v.size() < 60 && until(op, p, wait)) { v.push_back(p); wait = 2000; if (op != 0x43 && (p.b[1] == 255 || (v[0].b[1] == 0 && v.size() >= v[0].b[2]))) break; } }
void day(const String &re, int back) {   // 它自己存的一天，跟手机那页的 day 一样
  time_t t = time(nullptr) + TZ_HOURS * 3600 - back * 86400; struct tm d; gmtime_r(&t, &d); uint32_t zero = t - t % 86400; char date[11]; strftime(date, sizeof date, "%Y-%m-%d", &d);
  std::vector<P16> v; uint8_t a[4] = {(uint8_t)zero, (uint8_t)(zero >> 8), (uint8_t)(zero >> 16), (uint8_t)(zero >> 24)}; xQueueReset(ears); ask(0x15, a, 4); collect(0x15, v); String h, s; int every = 5, size = 0; bool none = v.empty();
  for (auto &p : v) { if (p.b[1] == 255) none = true; if (p.b[1] == 0) { size = p.b[2]; if (p.b[3]) every = p.b[3]; } }
  if (!none) for (int i = 1; i < size; i++) for (auto &p : v) if (p.b[1] == i) { int from = i == 1 ? 6 : 2, base = i == 1 ? 0 : 9 + 13 * (i - 2); for (int j = from; j < 15; j++) { int m = (base + j - from) * every, x = p.b[j]; if (m < 1440 && x >= 30 && x <= 220) { char c[20]; snprintf(c, sizeof c, "%s[\"%02d:%02d\",%d]", h.length() ? "," : "", m / 60, m % 60, x); h += c; } } break; }
  v.clear(); uint8_t b[5] = {(uint8_t)back, 0x0f, 0, 0x5f, 1}; xQueueReset(ears); ask(0x43, b, 5); collect(0x43, v);
  for (auto &p : v) if (p.b[1] != 255 && p.b[1] != 240) s += (s.length() ? ",[" : "[") + String(p.b[4] * 15) + "," + String(p.b[9] | p.b[10] << 8) + "]";
  tell("\"re\":\"" + re + "\",\"day\":{\"date\":\"" + date + "\",\"heart\":[" + h + "],\"steps\":[" + s + "]}");
}
// 压力 0x37、HRV 0x39 的一天：第 1 包 12 个数，往后一包 13 个；没存就是空的
String slotsOf(uint8_t op, int back) {
  uint8_t a[4] = {(uint8_t)back, 0, 0, 0}; std::vector<P16> v; xQueueReset(ears); ask(op, a, op == 0x37 ? 1 : 4); collect(op, v); String s; int every = 30, size = 0;
  for (auto &p : v) { if (p.b[1] == 255) return ""; if (p.b[1] == 0) { size = p.b[2]; if (p.b[3]) every = p.b[3]; } }
  for (int i = 1; i < size; i++) for (auto &p : v) if (p.b[1] == i) { int from = i == 1 ? 3 : 2, base = i == 1 ? 0 : 12 + 13 * (i - 2); for (int j = from; j < 15; j++) { int m = (base + j - from) * every; if (m < 1440 && p.b[j]) { char c[20]; snprintf(c, sizeof c, "%s[\"%02d:%02d\",%d]", s.length() ? "," : "", m / 60, m % 60, p.b[j]); s += c; } } break; }
  return s;
}
void mood(const String &re, int back) {
  time_t t = time(nullptr) + TZ_HOURS * 3600 - back * 86400; struct tm d; gmtime_r(&t, &d); char date[11]; strftime(date, sizeof date, "%Y-%m-%d", &d); String a = slotsOf(0x37, back), b = slotsOf(0x39, back);
  tell("\"re\":\"" + re + "\",\"mood\":{\"date\":\"" + date + "\",\"stress\":[" + a + "],\"hrv\":[" + b + "]}");
}
// 睡眠在另一间屋，问的时候才去敲门；只会问这一句，是读。拆开来看是电脑那头的事
uint8_t big[3000]; volatile size_t bigN = 0; void onBig(BLERemoteCharacteristic *, uint8_t *d, size_t n, bool) { if (bigN + n <= sizeof big) { memcpy(big + bigN, d, n); bigN = bigN + n; } }
void slept(const String &re) {
  static uint8_t Q[7] = {0xbc, 0x27, 1, 0, 0xff, 0, 0xff}; BLERemoteService *s = cl->getService("de5bf728-d711-4e47-af26-65e3012a5dc7");
  BLERemoteCharacteristic *r = s ? s->getCharacteristic("de5bf72a-d711-4e47-af26-65e3012a5dc7") : nullptr, *t = s ? s->getCharacteristic("de5bf729-d711-4e47-af26-65e3012a5dc7") : nullptr; if (!r || !t) return tell("\"re\":\"" + re + "\",\"err\":\"这枚戒指没有睡眠那本\"");
  bigN = 0; t->registerForNotify(onBig); r->writeValue(Q, 7, false); size_t at = 0, len = 0; bool got = false;
  for (uint32_t from = millis(); held && !got && millis() - from < 12000;) { rest(30); at = 0; while (bigN >= at + 6) { if (big[at] != 0xbc) { at++; continue; } len = big[at + 2] | big[at + 3] << 8; if (bigN < at + 6 + len) break; if (big[at + 1] == 0x27) { got = true; break; } at += 6 + len; } }
  t->registerForNotify(nullptr); SAY("睡眠 收到 %u 个字节，%s\n", (unsigned)bigN, got ? "齐了" : "没齐"); tell("\"re\":\"" + re + (got ? "\",\"sleep\":\"" + b64(big + at + 6, len) + "\"" : String("\",\"err\":\"睡眠没问着\"")));
}
// 挥手当「想他了」：挥一阵，顿一下，再挥一阵，停住。怎么数在 waves.h
void waveOn(bool on) { auto w = [](uint8_t v) { uint8_t p[16] = {0x02, v}; p[15] = sumOf(p); if (held && rx) rx->writeValue(p, 16, false); }; if (on) { w(4); rest(300); w(5); } else w(6); }
String pokeId; bool acked = false;
#ifndef NIGHT_DARK
#define NIGHT_DARK false
#endif
bool night() { if (!NIGHT_DARK) return false; int h = (nowMs() / 3600000 + TZ_HOURS + 24) % 24; return h >= 22 || h < 8; }   // 怕晃醒的写 NIGHT_DARK true：夜里信照送，不闪
void hands_up() { static uint32_t shown = 0; if (shown != waved) { shown = waved; SAY("挥手，第 %lu 下（应过一回歇 %lu 分钟）\n", shown, (unsigned long)(Waves::COOL / 60000)); } if (!waves.ready(millis())) return; SAY("想他了，去告诉那头\n");
  pokeId = newId(); acked = false; for (int i = 0; i < 3 && !acked; i++) { String t = seal("to-mac", "\"poke\":true,\"wave\":true", pokeId); for (auto &s : st) s.say(t); uint32_t at = millis(); while (!acked && millis() - at < 3000) rest(50); }
  SAY(acked ? "那头知道了\n" : "那头没人应\n"); if (acked && !night()) { waveOn(false); talk(BLINK); waveOn(true); } }
void heard(const String &t) {
  String j; if (!openIt("to-ring", t, j)) return; String act = field(j, "do"), id = field(j, "id"), ack = field(j, "ack"); if (ack.length()) { if (ack == pokeId) acked = true; return; } if (!act.length()) return;
  if (act == "ping") return tell("\"re\":\"" + id + "\",\"board\":true,\"ring\":" + (held ? "true" : "false")); if (jobs.size() < 4) jobs.push_back(j);
}
void answer(const String &j);
void work(const String &j) { if (WAVE_BUTTON && held) waveOn(false); answer(j); if (WAVE_BUTTON && held) waveOn(true); }   // 办别的事时先不看挥手
void answer(const String &j) {
  String act = field(j, "do"), re = field(j, "id"); SAY("那头说：%s\n", act.c_str()); if (!held) return tell("\"re\":\"" + re + "\",\"err\":\"小邮差醒着，但没牵着戒指\"");
  if (act == "blink") { int n = field(j, "n").toInt(); n = n < 1 ? 6 : n > 20 ? 20 : n; bool ok = true; for (int i = 0; i < n && ok; i++) { ok = talk(BLINK); rest(3000); } return tell("\"re\":\"" + re + (ok ? "\",\"ok\":true" : "\",\"err\":\"戒指松手了\"")); }
  if (act == "heart") return heart(re); if (act == "sleep") return slept(re); if (act == "mood") { int n = field(j, "n").toInt(); return mood(re, n < 0 ? 0 : n > 6 ? 6 : n); } if (act == "day") { int n = field(j, "n").toInt(); return day(re, n < 0 ? 0 : n > 6 ? 6 : n); } if (act == "batt") { bool c = false; int b = battery(c); return tell("\"re\":\"" + re + "\",\"batt\":" + (b < 0 ? String("null") : "{\"pct\":" + String(b) + ",\"charging\":" + (c ? "true}" : "false}"))); }
  tell("\"re\":\"" + re + "\",\"err\":\"不会这个\"");
}

#ifndef SKIP_NETS
#define SKIP_NETS 0   // 试热点用：编的时候 -DSKIP_NETS=1，就装作不认识家里的网
#endif
int whichNet() { if (WiFi.status() != WL_CONNECTED) return 0; String now = WiFi.SSID(); int i = 0; for (auto &n : NETS) { i++; if (now == n[0]) return i; } return -1; }   // 只说第几个，不说名字
const int NET_N = sizeof NETS / sizeof NETS[0];
void join() {   // 按写的先后一个个敲：家里的在前头，在家就不费手机流量
  for (int k = SKIP_NETS; k < NET_N; k++) { WiFi.disconnect(); rest(100); WiFi.begin(NETS[k][0], NETS[k][1]); for (uint32_t at = millis(); millis() - at < 8000;) { if (WiFi.status() == WL_CONNECTED) { SAY("连上第 %d 个网\n", k + 1); return; } rest(50); } }
}
#ifdef TRIAL
void feel() {   // 试线：各敲一下，看哪条路是通的
  static const struct { const char *h; int p; } D[] = {{"www.baidu.com", 80}, {"broker.emqx.io", 1883}, {"broker.emqx.io", 8883}, {"broker.emqx.io", 8084}};
  for (auto &d : D) { uint32_t t = millis(); addrinfo q = {}, *a = nullptr; q.ai_family = AF_INET; q.ai_socktype = SOCK_STREAM; int g = getaddrinfo(d.h, nullptr, &q, &a); uint32_t t1 = millis(); WiFiClient c; bool in = !g && a && c.connect(IPAddress(((sockaddr_in *)a->ai_addr)->sin_addr.s_addr), d.p, 2500); if (a) freeaddrinfo(a); SAY("  试 %s:%d %s 查%lu 敲%lu\n", d.h, d.p, in ? "通" : "不通", t1 - t, millis() - t1); c.stop(); }
}
#endif
uint32_t tryAt = 0, sayAt = 0; int misses = 0;
void setup() {
  Serial.begin(115200); pinMode(LED_BUILTIN, OUTPUT); digitalWrite(LED_BUILTIN, HIGH); delay(1500); SAY("小邮差上班\n"); std::vector<uint8_t> k; if (!unb64(RING_KEY, k) || k.size() != 32) { SAY("钥匙不对\n"); while (1) delay(1000); } memcpy(raw, k.data(), 32); toRing = topicOf("to-ring"); toMac = topicOf("to-mac");
  ears = xQueueCreate(32, sizeof(P16)); WiFi.mode(WIFI_STA); configTime(0, 0, "ntp.aliyun.com", "ntp.tencent.com", "pool.ntp.org"); st[0].doors.push_back(IPAddress(44, 232, 241, 40));   // 12-30 手机流量上通的那个，先记着；换了也不要紧，门牌照样现查
  BLEDevice::init("xiao-youchai"); cl = BLEDevice::createClient(); cl->setClientCallbacks(&hands);
}
void loop() {
  if (WiFi.status() != WL_CONNECTED) join(); for (auto &s : st) s.poll(); digitalWrite(LED_BUILTIN, held ? LOW : HIGH);   // 灯亮＝牵着
  if (held && WAVE_BUTTON) hands_up(); if (jobs.size()) { String j = jobs[0]; jobs.erase(jobs.begin()); work(j); }
  if (!held && (int32_t)(millis() - tryAt) >= 0) { misses = grab() ? 0 : misses + 1; if (held && WAVE_BUTTON) waveOn(true); tryAt = millis() + (misses > 10 ? 30000 : 3000); }
  if (millis() - sayAt > 15000) { sayAt = millis(); SAY("第 %d 个网 %d 格 钟 %d 站 %d%d 戒指 %d 余 %u\n", whichNet(), (int)WiFi.RSSI(), clockOk(), st[0].ready, st[1].ready, held, ESP.getFreeHeap());
#ifdef TRIAL
    feel();
#endif
  } delay(10);
}
