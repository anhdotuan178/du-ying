// Thu tiếng trong app. Không dùng bộ nghe có sẵn của Safari vì nó hay điếc khi mở từ màn hình chính iPhone.
import { toWav } from './extra.js';
let ctx = null, ready = null;
export const canRecord = () => !!(navigator.mediaDevices?.getUserMedia && (window.AudioContext || window.webkitAudioContext) && window.AudioWorkletNode);
/** Phải gọi ngay trong cú chạm, nếu không iPhone chặn. */
export function wake() {
  if (!ctx || ctx.state === 'closed') { ctx = new (window.AudioContext || window.webkitAudioContext)(); ready = ctx.audioWorklet.addModule('js/mic-worklet.js'); ready.catch(() => { ctx = null; }); }
  if (ctx.state !== 'running') ctx.resume();
}
/** Thu một lượt nói, tự dừng khi im lặng. Trả về {done: Promise<Blob|null>, stop, cancel}. */
export function record(onLevel = () => {}) {
  wake();
  let finish, cancelled = false;
  const stopped = new Promise(r => { finish = r; });
  const done = (async () => {
    const asked = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    let stream, src, node;
    try {
      stream = await asked; await ready; if (ctx.state !== 'running') await ctx.resume();
      const chunks = [], rate = ctx.sampleRate; let n = 0, quiet = 0, voiced = 0, floor = 0.01;
      src = ctx.createMediaStreamSource(stream); node = new AudioWorkletNode(ctx, 'mic', { numberOfOutputs: 1 });
      node.port.onmessage = ({ data }) => {
        chunks.push(data); n += data.length; let e = 0; for (const x of data) e += x * x; const rms = Math.sqrt(e / data.length), dt = data.length / rate;
        floor = rms < floor ? floor * 0.9 + rms * 0.1 : floor * 0.9995 + rms * 0.0005; onLevel(Math.min(1, rms * 8));
        if (rms > Math.max(0.012, floor * 3)) { voiced += dt; quiet = 0; } else quiet += dt;
        if (voiced > 0.25 && quiet > 1.5 || voiced <= 0.25 && n / rate > 9 || n / rate > 60) finish();
      };
      src.connect(node); node.connect(ctx.destination); // worklet không phát ra gì, chỉ để Safari chịu chạy
      const dead = setTimeout(() => { if (!n) finish(); }, 4000);
      await stopped; clearTimeout(dead);
      if (cancelled) return null; if (!n) throw new Error('Micrô không có tiếng vào. Đóng hẳn app rồi mở lại, hoặc dùng micrô trên bàn phím.');
      return voiced > 0.25 ? toWav(chunks, rate) : null;
    } catch (e) {
      if (e.name === 'NotAllowedError') throw new Error('App chưa được dùng micrô. iPhone: Cài đặt > Ứng dụng > Safari > Micrô > Cho phép, rồi mở lại app.');
      if (e.name === 'NotFoundError' || e.name === 'NotReadableError') throw new Error('Không dùng được micrô. Có thể ứng dụng khác đang giữ nó.');
      throw e;
    } finally { src?.disconnect(); node?.disconnect(); if (node) node.port.onmessage = null; (stream || await asked.catch(() => null))?.getTracks().forEach(t => t.stop()); onLevel(0); }
  })();
  return { done, stop: () => finish(), cancel: () => { cancelled = true; finish(); } };
}
const clean = t => t.replace(/[\p{Extended_Pictographic}\uFE0F•“”"]/gu, ' ').replace(/(\d)–(\d)/g, '$1 đến $2').replace(/https?:\S+/g, '').trim();
export const prime = () => { if (window.speechSynthesis) speechSynthesis.speak(new SpeechSynthesisUtterance(' ')); };
export const hush = () => window.speechSynthesis?.cancel();
export function speak(text) {
  return new Promise(done => {
    const t = clean(text).slice(0, 700); if (!window.speechSynthesis || !t) return done();
    speechSynthesis.cancel(); const s = new SpeechSynthesisUtterance(t); s.lang = 'vi-VN';
    const v = speechSynthesis.getVoices().find(x => /^vi/i.test(x.lang)); if (v) s.voice = v;
    const limit = setTimeout(done, 3000 + t.length * 120); s.onend = s.onerror = () => { clearTimeout(limit); done(); }; speechSynthesis.speak(s);
  });
}
