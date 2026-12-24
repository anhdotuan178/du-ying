// Các hàm thuần, kiểm thử được bằng Node.
import { fold } from './parse.js';
import { addDays, pad, parseISO } from './dates.js';

export function toWav(chunks, rate, out = 16000) {
  const len = chunks.reduce((a, c) => a + c.length, 0), all = new Float32Array(len); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length; }
  const step = rate / out, n = Math.floor(len / step), v = new DataView(new ArrayBuffer(44 + n * 2)), str = (p, s) => [...s].forEach((c, i) => v.setUint8(p + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, out, true); v.setUint32(28, out * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const a = Math.floor(i * step), b = Math.max(a + 1, Math.floor((i + 1) * step)); let s = 0; for (let j = a; j < b; j++) s += all[j]; v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s / (b - a))) * 32767, true); }
  return new Blob([v.buffer], { type: 'audio/wav' });
}
/** Che dữ liệu riêng trong báo lỗi kỹ thuật. */
export const mask = s => String(s).normalize('NFC').replace(/DUYING\w*\.[\w+/=]+/g, '[mã]').replace(/https?:\/\/[^\s)]+/g, u => { try { const x = new URL(u); return x.pathname.startsWith('/du-ying/') ? x.pathname.slice(8) + (u.match(/:\d+(:\d+)?$/)?.[0] || '') : '[link]'; } catch { return '[link]'; } })
  .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[email]').replace(/["“'‘][^"”'’\n]{1,200}["”'’]/g, '"…"').replace(/[\w-]{25,}/g, '[mã]').replace(/\d{6,}/g, '[số]').slice(0, 900);
/** Tên ghi một giờ, lịch lại đặt giờ khác. "trước 14:00" thì không tính là nhầm. */
export function timeClash(title, time) {
  if (!time) return null; const f = fold(title); let m; const re = /\b(\d{1,2})\s*(?:h|:|gio)\s*(\d{2})?(?![\da-z])/g;
  while ((m = re.exec(f))) {
    if (+m[1] > 23 || +(m[2] || 0) > 59 || /(truoc|sau|den|toi|khoang|-|–|trong)\s*$/.test(f.slice(0, m.index)) || /^\s*(-|–|den\b)/.test(f.slice(re.lastIndex))) continue;
    const t = `${pad(+m[1])}:${m[2] || '00'}`, noon = `${pad(+m[1] + 12)}:${m[2] || '00'}`; if (t !== time && noon !== time) return t; return null;
  }
  return null;
}
/** Xếp việc chưa có giờ vào chỗ trống. busy(date) → [[từ, đến]] tính bằng phút. */
export function planSlots(tasks, busy, today, nowMin, mins = 30) {
  const used = {}, out = [];
  for (const t of tasks) {
    let hit = null; const last = t.due < today ? today : t.due;
    for (let d = today, n = 0; d <= last && n < 14 && !hit; d = addDays(d, 1), n++) {
      if (d !== last && [0, 6].includes(parseISO(d).getDay())) continue;
      const b = [...busy(d), ...(used[d] || []), [690, 810]].sort((x, y) => x[0] - y[0]); let cur = d === today ? Math.max(480, Math.ceil((nowMin + 10) / 15) * 15) : 480;
      for (const [a, z] of [...b, [1080, 1080]]) { if (a - cur >= mins && cur + mins <= 1080) { hit = [d, cur]; break; } cur = Math.max(cur, z); }
    }
    if (hit) { (used[hit[0]] ||= []).push([hit[1], hit[1] + mins]); out.push({ id: t.id, title: t.title, date: hit[0], time: `${pad(Math.floor(hit[1] / 60))}:${pad(hit[1] % 60)}` }); }
  }
  return out;
}
const esc = s => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
const foldLine = l => { let s = '', n = 0; for (const c of l) { const b = new TextEncoder().encode(c).length; if (n + b > 73) { s += '\r\n '; n = 1; } s += c; n += b; } return s; };
/** Sự kiện dạng Google (từ sync.toEntries) → nội dung .ics */
export function toIcs(entries, stamp = new Date()) {
  const z = stamp.toISOString().replace(/[-:]|\.\d+/g, ''), dt = x => (x.date ? `;VALUE=DATE:${x.date.replace(/-/g, '')}` : `;TZID=Asia/Ho_Chi_Minh:${x.dateTime.replace(/[-:]/g, '')}`);
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Du Ying//VI', 'BEGIN:VTIMEZONE', 'TZID:Asia/Ho_Chi_Minh', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0700', 'TZOFFSETTO:+0700', 'END:STANDARD', 'END:VTIMEZONE'];
  for (const e of entries) L.push('BEGIN:VEVENT', `UID:${e.id}@du-ying`, `DTSTAMP:${z}`, `DTSTART${dt(e.start)}`, `DTEND${dt(e.end)}`, `SUMMARY:${esc(e.summary)}`, ...(e.location ? [`LOCATION:${esc(e.location)}`] : []), ...(e.description ? [`DESCRIPTION:${esc(e.description)}`] : []), ...(e.recurrence || []), ...e.reminders.overrides.flatMap(r => ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Du Ying', `TRIGGER:-PT${r.minutes}M`, 'END:VALARM']), 'END:VEVENT');
  return [...L, 'END:VCALENDAR'].map(foldLine).join('\r\n') + '\r\n';
}
