// Tai và miệng của Du Ying. Thu tiếng ngay trong app (bộ nghe của Safari hay điếc khi mở từ màn hình chính iPhone),
// đọc bằng CIT Voice, Gemini, hoặc giọng của máy.
import { toWav, spoken } from './extra.js';
let ctx = null, ready = null, primed = false, mics = 0;
const mode = t => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch { /* máy cũ */ } };
export const canRecord = () => !!(navigator.mediaDevices?.getUserMedia && (window.AudioContext || window.webkitAudioContext) && window.AudioWorkletNode);
/** Phải gọi ngay trong cú chạm, nếu không iPhone chặn cả thu lẫn phát. */
export function wake() {
  if (!(window.AudioContext || window.webkitAudioContext)) return;
  if (!ctx || ctx.state === 'closed') { ctx = new (window.AudioContext || window.webkitAudioContext)(); ready = ctx.audioWorklet?.addModule('js/mic-worklet.js'); ready?.catch(() => { ctx = null; }); }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  if (!primed && window.speechSynthesis) { primed = true; speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); } // iPhone chỉ cho giọng máy nói sau khi được mở khóa trong cú chạm
}

// ---------- Tai ----------
/** Mở micrô một lần, nghe được nhiều lượt. quiet: im bao lâu thì coi là nói xong. */
export async function openMic(onLevel = () => {}, quiet = 0.9) {
  wake(); mics++; mode('play-and-record');
  let stream, src, node, turn = null, guard = null, pre = [], preLen = 0, floor = 0.01, echo = 0, over = 0, frames = 0;
  const asked = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  let shut = false;
  const close = () => { if (shut) return; shut = true; mics--; src?.disconnect(); node?.disconnect(); if (node) node.port.onmessage = null; stream?.getTracks().forEach(t => t.stop()); turn?.finish(); turn = guard = null; onLevel(0); mode('playback'); };
  try { stream = await asked; await ready; if (ctx.state !== 'running') await ctx.resume(); }
  catch (e) {
    close(); asked.then(s => s.getTracks().forEach(t => t.stop()), () => {});
    if (e.name === 'NotAllowedError') throw new Error('App chưa được dùng micrô. iPhone: Cài đặt > Ứng dụng > Safari > Micrô > Cho phép, rồi mở lại app.');
    if (e.name === 'NotFoundError' || e.name === 'NotReadableError') throw new Error('Không dùng được micrô. Có thể ứng dụng khác đang giữ nó.');
    throw e;
  }
  const rate = ctx.sampleRate; src = ctx.createMediaStreamSource(stream); node = new AudioWorkletNode(ctx, 'mic', { numberOfOutputs: 1 });
  node.port.onmessage = ({ data }) => {
    frames++; let e = 0; for (const x of data) e += x * x; const rms = Math.sqrt(e / data.length), dt = data.length / rate;
    if (!guard) floor = rms < floor ? floor * 0.9 + rms * 0.1 : floor * 0.9995 + rms * 0.0005;
    onLevel(Math.min(1, rms * 8));
    if (turn) {
      const t = turn; t.chunks.push(data); t.len += dt;
      if (rms > Math.max(0.012, floor * 3)) { t.voiced += dt; t.quiet = 0; } else t.quiet += dt;
      if (t.voiced > 0.25 && t.quiet > quiet || t.voiced <= 0.25 && t.len > 9 || t.len > 90) t.finish();
      return;
    }
    pre.push(data); preLen += dt; while (preLen > (guard ? 0.9 : 0.4)) preLen -= pre.shift().length / rate;
    if (guard) { // đang phát tiếng: chỉ coi là chen lời khi to hơn hẳn tiếng loa dội lại
      if (rms > Math.max(0.03, floor * 5, echo * 2.5)) { over += dt; if (over > 0.3) { const g = guard; guard = null; over = 0; g(); } } else { over = Math.max(0, over - dt); echo = echo * 0.98 + rms * 0.02; }
    }
  };
  src.connect(node); node.connect(ctx.destination); // không phát ra gì, chỉ để Safari chịu chạy
  return {
    close,
    /** Nghe một lượt. barged: giữ lại phần vừa nói chen. */
    listen(barged = false) {
      guard = null; let finish; const end = new Promise(r => { finish = r; }), t = turn = { chunks: barged ? pre : pre.slice(-Math.ceil(0.2 * rate / 128)), len: 0, voiced: barged ? 0.3 : 0, quiet: 0, finish }; pre = []; preLen = 0;
      const at = frames, dead = setTimeout(() => { if (frames === at) { t.dead = true; finish(); } }, 4000);
      const done = end.then(() => { clearTimeout(dead); if (turn === t) turn = null; if (t.dead) throw new Error('Micrô không có tiếng vào. Đóng hẳn app rồi mở lại, hoặc dùng micrô trên bàn phím.'); return t.cancelled || t.voiced <= 0.25 ? null : toWav(t.chunks, rate); });
      return { done, stop: () => finish(), cancel: () => { t.cancelled = true; finish(); } };
    },
    /** Trong lúc phát tiếng, gọi fn nếu người dùng nói chen vào. */
    watch(fn) { pre = []; preLen = 0; echo = 0.01; over = 0; guard = fn; },
  };
}
/** Thu một lượt rồi tắt micrô. */
export function record(onLevel, quiet, onReady = () => {}) {
  hush(); let turn = null, state = '';
  const done = (async () => { const mic = await openMic(onLevel, quiet); try { if (state === 'cancel') return null; turn = mic.listen(); onReady(); if (state) turn.stop(); return await turn.done; } finally { mic.close(); } })();
  return { done, stop: () => { state ||= 'stop'; turn?.stop(); }, cancel: () => { state = 'cancel'; turn?.cancel(); } };
}

// ---------- Miệng ----------
export const GEMINI_VOICES = { Aoede: 'Aoede · thoáng, nhẹ', Leda: 'Leda · trẻ trung', Kore: 'Kore · rắn rỏi', Zephyr: 'Zephyr · tươi sáng', Callirrhoe: 'Callirrhoe · thoải mái', Puck: 'Puck · hào hứng', Charon: 'Charon · rành mạch', Orus: 'Orus · chắc chắn', Enceladus: 'Enceladus · hơi thở nhẹ', Iapetus: 'Iapetus · rõ ràng' };
export const checkCit = u => /^(http:\/\/(127\.0\.0\.1|localhost):\d{2,5}|https:\/\/[\w-]+(\.[\w-]+)*\.ts\.net(:\d{2,5})?)$/.test(u);
let now = null; const badUntil = {};
export const speaking = () => !!now;
export function hush() { const n = now; if (!n) return; now = null; n.ac.abort(); n.stop?.(); window.speechSynthesis?.cancel(); n.end(); }

/** Phát PCM 16 bit ngay khi nhận được. */
function player(job) {
  const live = new Set(); let next = 0, held = [], heldLen = 0, started = false, tail = null, over = false, idle; const drained = new Promise(r => { idle = r; });
  job.stop = () => { for (const s of live) { s.onended = null; try { s.stop(); } catch { /* đã xong */ } } live.clear(); idle(); };
  const put = (buf) => { const s = ctx.createBufferSource(); s.buffer = buf; s.connect(ctx.destination); next = Math.max(next, ctx.currentTime + 0.04); s.start(next); next += buf.duration; live.add(s); s.onended = () => { live.delete(s); if (over && !live.size) idle(); }; };
  const flush = () => { started = true; held.forEach(put); held = []; };
  return {
    push(bytes, rate) {
      if (now !== job) return; if (tail) { const m = new Uint8Array(tail.length + bytes.length); m.set(tail); m.set(bytes, tail.length); bytes = m; tail = null; }
      if (bytes.length % 2) { tail = bytes.slice(-1); bytes = bytes.subarray(0, -1); } if (!bytes.length) return;
      const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), n = bytes.length / 2, buf = ctx.createBuffer(1, n, rate), f = buf.getChannelData(0); for (let i = 0; i < n; i++) f[i] = v.getInt16(i * 2, true) / 32768;
      if (started) put(buf); else { held.push(buf); heldLen += buf.duration; if (heldLen > 0.25) flush(); }
    },
    async done() { if (now !== job) return; if (!started) flush(); over = true; if (!live.size) idle(); await drained; },
  };
}
const within = (job, ms) => { const t = setTimeout(() => job.ac.abort(), ms); return () => clearTimeout(t); };
const SAY = {
  async cit(job, text, o) {
    const ok = within(job, 3500), r = await fetch(`${o.citUrl}/stream`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(o.citKey && { 'X-API-Key': o.citKey }) }, body: JSON.stringify({ text, voice_id: o.citVoice || null }), signal: job.ac.signal }); ok();
    if (!r.ok) throw new Error(`CIT ${r.status}`);
    const rd = r.body.getReader(), p = player(job); let head = new Uint8Array(0), rate = 0;
    for (;;) {
      const { done, value } = await rd.read(); if (done) break;
      if (rate) { job.heard = true; p.push(value, rate); continue; }
      const m = new Uint8Array(head.length + value.length); m.set(head); m.set(value, head.length); head = m;
      if (head.length >= 44) { rate = new DataView(head.buffer).getUint32(24, true); if (head.length > 44) { job.heard = true; p.push(head.slice(44), rate); } }
    }
    if (!job.heard) throw new Error('CIT không trả tiếng'); await p.done();
  },
  async gemini(job, text, o) {
    const ok = within(job, 12000), r = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': o.key }, signal: job.ac.signal,
      body: JSON.stringify({ model: 'gemini-3.8-flash-lite-tts', store: false, stream: true, input: [{ type: 'user_input', content: [{ type: 'text', text, annotations: [{ type: 'speech_metadata', style: 'tự nhiên, ấm áp, như đang trò chuyện' }] }] }], response_format: { type: 'audio' }, generation_config: { speech_config: [{ voice: o.gemVoice || 'Aoede' }] } }) }); ok();
    if (!r.ok) throw new Error(`Gemini ${r.status}`);
    const rd = r.body.getReader(), dec = new TextDecoder(), p = player(job); let s = '';
    for (;;) {
      const { done, value } = await rd.read(); if (done) break; s += dec.decode(value, { stream: true }); const l = s.split('\n'); s = l.pop();
      for (const x of l) if (x.startsWith('data: {')) { const d = JSON.parse(x.slice(6)).delta; if (d?.type === 'audio' && d.data) { job.heard = true; p.push(Uint8Array.from(atob(d.data), c => c.charCodeAt(0)), d.sample_rate || 24000); } }
    }
    if (!job.heard) throw new Error('Gemini không trả tiếng'); await p.done();
  },
  device(job, text) {
    return new Promise((done, no) => {
      if (!window.speechSynthesis) return no(new Error('Máy không có giọng đọc')); const s = new SpeechSynthesisUtterance(text); s.lang = 'vi-VN'; job.stop = done;
      const v = speechSynthesis.getVoices().find(x => /^vi/i.test(x.lang)); if (v) s.voice = v;
      const limit = setTimeout(done, 3000 + text.length * 120); s.onend = s.onerror = () => { clearTimeout(limit); done(); }; speechSynthesis.speak(s);
    });
  },
};
/** Thứ tự thử giọng. Đã chọn CIT hoặc giọng của máy thì không tự gửi lời sang Gemini. */
export const order = (src, o) => ({ auto: ['cit', 'gemini', 'device'], cit: ['cit', 'device'], gemini: ['gemini', 'device'], device: ['device'] }[src] || ['device']).filter(x => x === 'device' || (x === 'cit' ? o.citUrl : o.key));
/** Đọc to. Xong khi phát hết hoặc bị ngắt. Trả về nguồn giọng đã dùng, null nếu bị ngắt. */
export async function speak(text, o) {
  hush(); const t = spoken(text).slice(0, 1500); if (!t) return null; wake(); if (!mics) mode('playback'); // công tắc im lặng của iPhone không tắt tiếng trả lời
  let end; const cut = new Promise(r => { end = r; }), list = order(o.src, o), tries = list.filter(x => !(badUntil[x] > Date.now()));
  for (const src of tries.length ? tries : list) {
    const job = now = { ac: new AbortController(), end };
    try { await Promise.race([SAY[src](job, t, o), cut]); if (now !== job) return null; now = null; return src; }
    catch (e) { if (now !== job) return null; job.stop?.(); if (src !== 'device') badUntil[src] = Date.now() + 60000; o.onFail?.(src, e); if (job.heard) { now = null; return src; } }
  }
  now = null; return null;
}
export async function citVoices(url, key) {
  badUntil.cit = 0; let r; const opt = { headers: key ? { 'X-API-Key': key } : {}, signal: AbortSignal.timeout(6000) };
  try { r = await fetch(`${url}/voices`, opt); } catch { throw new Error('Không gọi được CIT Voice. Mở app CIT Voice Studio trên máy tính. Nếu trình duyệt hỏi quyền truy cập thiết bị trong mạng, chọn Cho phép.'); }
  if (r.status === 401) throw new Error('Khóa CIT chưa đúng.'); if (r.status === 403) throw new Error('CIT Voice đang tắt truy cập từ máy khác. Bật trong Cài đặt của CIT Voice Studio.');
  if (!r.ok) throw new Error('CIT Voice chưa sẵn sàng. Chờ vài giây rồi thử lại.');
  return (await r.json()).filter(v => v.id).map(v => ({ id: v.id, label: [v.id, { male: 'nam', female: 'nữ' }[v.gender], { North: 'Bắc', South: 'Nam', Central: 'Trung' }[v.region]].filter(Boolean).join(' · ') }));
}
