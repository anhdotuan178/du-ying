// Các hàm thuần, kiểm thử được bằng Node.
import { keyOf } from './excel.js';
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
/** Chữ trên màn hình → lời để đọc. */
export const spoken = s => String(s).normalize('NFC').replace(/https?:\S+/g, '').replace(/[\p{Extended_Pictographic}\uFE0F•“”"*_#]/gu, ' ').replace(/\s*\(\d+\)/g, '')
  .replace(/(\d)\s*[–-]\s*(\d+)\s*°C/g, '$1 đến $2 độ').replace(/\s*°C/g, ' độ').replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2').replace(/(\d)\s*%/g, '$1 phần trăm')
  .replace(/\b0?(\d{1,2}):(\d{2})\b/g, (_, a, b) => `${a} giờ${b === '00' ? '' : ' ' + +b}`)
  .replace(/\b0?(\d{1,2})\/0?(\d{1,2})\/(\d{4})\b/g, '$1 tháng $2 năm $3').replace(/\b0?(\d{1,2})\/0?(\d{1,2})\b/g, '$1 tháng $2').replace(/(\d)–(\d)/g, '$1 đến $2')
  .split(/\n+/).map(x => x.trim()).filter(Boolean).map(x => (/[.!?,;:…]$/.test(x) ? x : x + '.')).join(' ').replace(/\s+/g, ' ').replace(/\s+([.,!?;:])/g, '$1').trim();
const YES = new Set('co u uh um vang da duoc ok oke dong y luu dung chuan phai xoa di nhe a roi em ban het ca tat giup dum toi can chuoi day chu'.split(' ')), NO = /^(khong|thoi|bo|huy|khoan|chua)\b/;
/** Trả lời có/không bằng lời: true, false, hoặc null nếu là câu khác. */
export function yesNo(t) {
  const w = fold(t).replace(/[.,!?]/g, ' ').trim().split(/\s+/); if (!w[0] || w.length > 7) return null;
  if (/^đừng/i.test(t.normalize('NFC').trim()) || NO.test(w.join(' ')) && w.length <= 5) return false;
  return w.every(x => YES.has(x)) ? true : null;
}
/** "số hai", "cái đầu tiên", "3" → vị trí từ 0; không rõ thì -1. */
export function pickNo(t, n) {
  const f = fold(t); if (/\b(dau|dau tien|nhat|mot|1)\b/.test(f)) return 0; if (/\bcuoi\b/.test(f)) return n - 1;
  const i = [/\b(hai|nhi|2)\b/, /\b(ba|3)\b/, /\b(bon|tu|4)\b/, /\b(nam|5)\b/, /\b(sau|6)\b/].findIndex(r => r.test(f)); return i >= 0 && i + 1 < n ? i + 1 : -1;
}
/** Micrô nghe nhầm tiếng loa: phần lớn từ nghe được nằm trong câu app vừa đọc. */
export function isEcho(heard, said) { const a = fold(heard).match(/[a-z0-9]+/g) || [], b = new Set(fold(said).match(/[a-z0-9]+/g) || []); return a.length >= 3 && a.filter(x => b.has(x)).length / a.length > 0.85; }

/** Mục đọc từ ảnh → danh sách xem trước: xếp theo ngày, đánh dấu trùng, đã qua, thiếu ngày. */
export function photoRows(items, existing, today) {
  const seen = new Set(existing.map(keyOf));
  return items.filter(x => x.title).sort((a, b) => (a.date || '9').localeCompare(b.date || '9') || (a.time || '').localeCompare(b.time || '')).map(item => {
    if (!item.date && item.kind !== 'note' && item.kind !== 'task') return { title: item.title, error: 'Không rõ ngày trong ảnh' };
    const k = keyOf(item), dup = seen.has(k); seen.add(k);
    return { item, photo: true, dup, past: item.kind !== 'note' && item.repeat === 'none' && !!item.date && (item.endDate || item.date) < today };
  });
}
/** Đoạn chat gửi Gemini: lời người dùng, lời Gemini và lời xác nhận của app (ctx).
 *  Câu trả lời đọc từ lịch, email thì không có ctx nên không gửi; tên mục trùng giờ cũng bị cắt. */
export function history(chat) {
  const l = chat.slice(-9).filter(m => m.me || m.ai || m.ctx).map(m => ({ role: m.me ? 'user' : 'model', parts: [{ text: m.ctx ? m.text.replace(/\n⚠️ Trùng giờ[^]*$/, '') : m.text }] }));
  while (l[0]?.role === 'model') l.shift();
  return l;
}
