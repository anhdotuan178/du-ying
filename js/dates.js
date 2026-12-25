import { toLunar, lunarMatch } from './lunar.js';
export const pad = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); };
export const diffDays = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 864e5);
export const lunarOf = s => { const [y, m, d] = s.split('-').map(Number); return toLunar(d, m, y); };
export const valid = (y, m, d) => { const t = new Date(y, m - 1, d); return t.getFullYear() === y && t.getMonth() === m - 1 && t.getDate() === d; };
const DOW = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
export const dowName = s => DOW[parseISO(s).getDay()];
export const dmy = s => { const [y, m, d] = s.split('-'); return `${+d}/${+m}/${y}`; };
export function nice(s, today = iso(new Date())) {
  const n = diffDays(today, s);
  if (n === 0) return 'Hôm nay'; if (n === 1) return 'Ngày mai'; if (n === -1) return 'Hôm qua';
  const [y, m, d] = s.split('-');
  return `${dowName(s)}, ${+d}/${+m}${y !== today.slice(0, 4) ? '/' + y : ''}`;
}
/** Ngày dương gần nhất từ `from` ứng với mốc âm. */
export function nextLunar(mark, from) {
  for (let i = 0, s = from; i < 800; i++, s = addDays(s, 1)) if (lunarMatch(lunarOf(s), mark)) return s;
  return null;
}
const lastDay = (y, m) => new Date(y, m, 0).getDate();
/** Các ngày bắt đầu của mục trong [from, to]. */
export function occurrences(it, from, to) {
  if (!it.date) return [];
  const out = [], rep = it.repeat || 'none';
  if (rep === 'none') {
    return it.date <= to && (it.endDate || it.date) >= from ? [it.date] : [];
  }
  const span = it.endDate ? diffDays(it.date, it.endDate) : 0;
  let s = addDays(from, -span); if (s < it.date) s = it.date;
  const [, bm, bd] = it.date.split('-').map(Number), dow = parseISO(it.date).getDay();
  for (; s <= to; s = addDays(s, 1)) {
    const [y, m, d] = s.split('-').map(Number);
    const hit = it.lunar && (rep === 'yearly' || rep === 'monthly')
      ? lunarMatch(lunarOf(s), { d: it.lunar.d, m: rep === 'yearly' ? it.lunar.m : null })
      : rep === 'daily' || (rep === 'weekly' && parseISO(s).getDay() === dow)
        || (rep === 'monthly' && d === Math.min(bd, lastDay(y, m)))
        || (rep === 'yearly' && m === bm && d === Math.min(bd, lastDay(y, m)));
    if (hit) out.push(s);
  }
  return out;
}
/** Lịch nhiều ngày có giờ: diễn ra vào giờ đó mỗi ngày. Giờ kết thúc sớm hơn giờ bắt đầu là đi qua đêm, giữ một mạch. */
export const perDay = it => !!(it.kind === 'event' && it.time && it.endDate && (it.repeat || 'none') === 'none' && !(it.endTime && it.endTime <= it.time) && diffDays(it.date, it.endDate) <= 31);
/** Hạn kế tiếp chưa xong của một việc. */
export function nextDue(it, today) {
  if (!it.date) return null;
  if ((it.repeat || 'none') === 'none') return it.date;
  const from = it.doneThrough ? addDays(it.doneThrough, 1) : it.date;
  return occurrences(it, from, addDays(from > today ? from : today, 400))[0] || null;
}
