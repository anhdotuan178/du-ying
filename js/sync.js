// Nối với Apps Script của người dùng và đổi mục trong app thành sự kiện Google Calendar.
import { addDays, occurrences, iso, parseISO, pad, perDay } from './dates.js';

const b64 = s => btoa(String.fromCharCode(...new TextEncoder().encode(s))), unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(s), c => c.charCodeAt(0)));
export const makeCode = (url, token, kind = 'DUYING') => `${kind}.${b64(JSON.stringify([url, token]))}`;
export function readCode(code) {
  const m = /^DUYING\.([\w+/=]+)$/.exec(code.replace(/\s+/g, '')); if (!m) return null;
  try { const [url, token] = JSON.parse(unb64(m[1])); return checkUrl(url) && token ? { url, token } : null; } catch { return null; }
}
export const checkUrl = u => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u);

export async function call(conn, action, data = {}) {
  let r;
  try { r = await fetch(conn.url, { method: 'POST', body: JSON.stringify({ ...data, action, token: conn.token }), signal: AbortSignal.timeout(60000) }); }
  catch (e) { throw new Error(navigator.onLine === false ? 'Máy đang mất mạng.' : 'Không gọi được Google. Kiểm tra địa chỉ và mục "Ai có quyền truy cập: Bất kỳ ai".'); }
  let j; try { j = await r.json(); } catch { throw new Error('Google không trả về dữ liệu. Hãy triển khai lại ứng dụng web, chọn "Bất kỳ ai".'); }
  if (!j.ok) throw new Error(j.error === 'auth' ? 'Mã bí mật không đúng.' : 'Google báo: ' + j.error);
  return j.data;
}

const addMin = (date, time, n) => { const d = parseISO(date), [h, m] = time.split(':').map(Number); d.setHours(h, m + n); return `${iso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`; };
const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
function rrule(it) {
  const [, m, d] = it.date.split('-').map(Number), last = d > 28 ? `BYMONTHDAY=${[28, 29, 30, 31].filter(x => x <= d).join(',')};BYSETPOS=-1` : `BYMONTHDAY=${d}`;
  return { daily: 'FREQ=DAILY', weekly: `FREQ=WEEKLY;BYDAY=${DAYS[parseISO(it.date).getDay()]}`, monthly: `FREQ=MONTHLY;${last}`, yearly: m === 2 && d === 29 ? `FREQ=YEARLY;BYMONTH=2;${last}` : 'FREQ=YEARLY' }[it.repeat];
}
/** Một mục → các sự kiện Google. Lặp theo âm lịch thì trải ra từng ngày. */
export function toEntries(it, set, today) {
  if (!it.date || it.kind === 'note' || (it.done && (it.repeat || 'none') === 'none')) return [];
  const TZ = 'Asia/Ho_Chi_Minh', allDay = !it.time && it.kind !== 'task', time = it.time || (it.kind === 'task' ? '08:00' : null);
  const def = it.kind === 'task' ? [set.remindTask] : allDay ? [1440] : [set.remindEvent];
  let mins = it.remind?.length ? it.remind : def;
  if (allDay) mins = mins.map(x => (Math.max(1, Math.round(x / 1440)) - 1) * 1440 + 240); // 20:00 tối hôm trước
  const reminders = { useDefault: false, overrides: [...new Set(mins)].filter(x => x >= 0 && x <= 40320).slice(0, 5).map(minutes => ({ method: 'popup', minutes })) };
  const icon = { birthday: '🎂 ', gio: '🕯️ ', task: '☑️ ' }[it.kind] || '';
  if (perDay(it)) { const { endDate, ...x } = it, out = []; for (let d = it.date, i = 0; d <= endDate; d = addDays(d, 1), i++) out.push(...toEntries({ ...x, date: d }, set, today).map(v => (i ? { ...v, id: `${v.id}d${i}` } : v))); return out; }
  const span = it.endDate ? Math.round((parseISO(it.endDate) - parseISO(it.date)) / 864e5) : 0;
  const lunar = it.lunar && ['yearly', 'monthly'].includes(it.repeat);
  const dates = lunar ? occurrences(it, it.date > today ? it.date : today, addDays(today, it.repeat === 'yearly' ? 1110 : 400)) : [it.date];
  return dates.map(d => {
    const v = { id: 'duv' + it.id + (lunar ? 'l' + d.replace(/-/g, '').slice(0, 6) : ''), summary: icon + it.title, location: it.place || '', description: [it.note, it.year ? `Sinh năm ${it.year}` : '', it.lunar?.m ? `Ngày âm: ${it.lunar.d}/${it.lunar.m}` : ''].filter(Boolean).join('\n'), reminders };
    if (allDay) { v.start = { date: d }; v.end = { date: addDays(d, span + 1) }; v.transparency = 'transparent'; }
    else {
      v.start = { dateTime: addMin(d, time, 0), timeZone: TZ };
      v.end = { dateTime: it.endTime ? addMin(addDays(d, span), it.endTime, 0) : addMin(d, time, it.kind === 'task' ? 15 : 60), timeZone: TZ };
    }
    if (!lunar && it.repeat && it.repeat !== 'none') v.recurrence = ['RRULE:' + rrule(it)];
    return v;
  });
}
/** Đẩy mọi mục còn "dirty" và các mục đã xóa. Sửa trực tiếp `items`, `trash`; trả về danh sách lỗi. */
export async function pushAll(conn, items, trash, set, save) {
  const today = iso(new Date()), errors = [];
  for (const it of items) if (it.lunar && it.pushedTo && it.pushedTo < addDays(today, it.repeat === 'yearly' ? 740 : 200)) it.dirty = true;
  for (const it of items) if (perDay(it) && it.endDate >= today && it.pushed?.length && it.pushed.length < toEntries(it, set, today).length) it.dirty = true; // đẩy từ bản cũ, chưa tách ngày
  const send = async (upserts, removes) => { const r = await call(conn, 'push', { upserts, removes }); for (const k in r) if (r[k] !== 'ok') errors.push(r[k]); return r; };
  while (trash.length) { const part = trash.slice(0, 40), r = await send([], part); const left = part.filter(id => r[id] !== 'ok'); trash.splice(0, part.length); save(); if (left.length) { trash.push(...left); break; } }
  let batch = [], n = 0;
  const flush = async () => {
    if (!batch.length) return;
    const r = await send(batch.flatMap(b => b.ups), batch.flatMap(b => b.rem));
    for (const b of batch) {
      const ids = b.ups.map(u => u.id), ok = [...ids, ...b.rem].every(id => r[id] === 'ok');
      const cur = items.find(x => x.id === b.id);
      if (!cur) { trash.push(...ids); continue; } // bị xóa trong lúc đang gửi
      cur.pushed = [...new Set([...ids, ...b.rem.filter(id => r[id] !== 'ok')])];
      if (ok && cur.updatedAt === b.stamp) { cur.dirty = false; if (cur.lunar) cur.pushedTo = b.ups.at(-1)?.start.date || b.ups.at(-1)?.start.dateTime?.slice(0, 10); }
    }
    save(); batch = []; n = 0;
  };
  for (const it of items.filter(x => x.dirty)) {
    const ups = toEntries(it, set, today), rem = (it.pushed || []).filter(id => !ups.some(u => u.id === id));
    batch.push({ id: it.id, ups, rem, stamp: it.updatedAt }); n += ups.length + rem.length;
    if (n >= 25) await flush();
  }
  await flush();
  return errors;
}
