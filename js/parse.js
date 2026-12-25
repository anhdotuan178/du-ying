// Hiểu câu tiếng Việt ngay trên máy. Trả về {type: 'add'|'ask'|'done'|'delete'|'move'|'undo'|'unknown', ...}
import { iso, hm, pad, addDays, parseISO, valid, nextLunar, occurrences, lunarOf } from './dates.js';

/** Bỏ dấu nhưng giữ nguyên độ dài, để vị trí khớp với câu gốc. */
export const fold = s => s.normalize('NFC').replace(/[^\x00-\x7f]/g, c => {
  const r = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace('đ', 'd').replace('Đ', 'D');
  return r.length === c.length ? r : c;
}).toLowerCase();

const NUM = { một: 1, hai: 2, ba: 3, bốn: 4, năm: 5, sáu: 6, bảy: 7, tám: 8, chín: 9, mười: 10, 'mười một': 11, 'mười hai': 12 };
const words2num = s => s.replace(/(?<![\p{L}])(mười một|mười hai|mười|một|hai|ba|bốn|năm|sáu|bảy|tám|chín)(?=\s+(giờ|phút|tiếng|ngày nữa|tuần nữa|tháng nữa))/giu,
  (m, w, u, i, all) => /thứ\s*$/i.test(all.slice(0, i)) ? m : NUM[w.toLowerCase()]);

const B = '\x01';
class Scan {
  constructor(t) { this.o = t; this.f = fold(t); this.plain = !/[^\x00-\x7f]/.test(t); }
  take(re, ok) {
    const g = new RegExp(re.source, 'g'); let m;
    while ((m = g.exec(this.f))) {
      const raw = this.o.slice(m.index, m.index + m[0].length).toLowerCase();
      if (!ok || ok(raw, m)) {
        const cut = s => s.slice(0, m.index) + B.repeat(m[0].length) + s.slice(m.index + m[0].length);
        this.o = cut(this.o); this.f = cut(this.f);
        m.raw = raw; return m;
      }
      g.lastIndex = m.index + 1;
    }
    return null;
  }
}
const PER = '(sang|trua|chieu|toi|dem|khuya)';
const perOK = (s, raw) => s.plain || /sáng|trưa|chiều|tối|đêm|khuya/.test(raw);
const TIME = String.raw`(\d{1,2})(?:\s*(?:gio|h|g)(?![a-z])(?:\s*(\d{2})(?!\d|\s*nguoi|\s*\/|\s*thang))?|:(\d{2}))(?:\s*phut)?(\s*ruoi)?(?:\s*kem\s*(\d{1,2}))?`;

function hour24(h, per, hasZero) {
  if (/chieu|toi/.test(per || '') && h < 12) return h + 12;
  if (/dem|khuya/.test(per || '')) return h === 12 ? 24 : h >= 8 && h < 12 ? h + 12 : h;
  if (per === 'trua' && h < 5) return h + 12;
  if (!per && !hasZero && h >= 1 && h <= 6) return h + 12; // "3 giờ họp" gần như luôn là 3 giờ chiều
  return h;
}
const DEF = { sang: '08:00', trua: '11:30', chieu: '14:00', toi: '20:00', dem: '21:00', khuya: '22:00' };

/** Rút ngày, giờ, lặp, nhắc trước khỏi câu; phần còn lại là tên. */
export function extract(text, now = new Date()) {
  const s = new Scan(words2num(text.normalize('NFC'))), today = iso(now), r = { date: null, time: null, repeat: 'none' };
  let m, per = null, dayShift = 0;
  const unit = u => (u === 'phut' ? 1 : u === 'ngay' ? 1440 : 60);
  if ((m = s.take(/(?:\b(?:nhac|bao)\s+(?:toi\s+|minh\s+|em\s+|anh\s+|chi\s+)?)?\btruoc\s*(\d+)\s*(phut|tieng|gio|ngay)\b/))) r.remind = [m[1] * unit(m[2])];

  // Tương đối: "20 phút nữa", "sau 2 tiếng"
  m = s.take(/\b(\d+)\s*(phut|tieng|gio)\s*(ruoi\s*)?nua\b/) || s.take(/\bsau\s+(\d+)\s*(phut|tieng|gio)(\s*ruoi)?\b/);
  if (!m && s.take(/\bnua\s*(tieng|gio)\s*nua\b/)) m = [0, 30, 'phut'];
  if (m) {
    const t = new Date(now.getTime() + (m[1] * unit(m[2]) + (m[3] ? 30 : 0)) * 6e4);
    r.date = iso(t); r.time = hm(t);
  }
  // Lặp
  if (s.take(/\b(?:hang|moi)\s*ngay\b/)) r.repeat = 'daily';
  if ((m = s.take(new RegExp(String.raw`\bmoi\s*(?:buoi\s*)?${PER}\b`), raw => perOK(s, raw)))) { per = m[1]; r.repeat = /\b(thu\s*(hai|ba|tu|nam|sau|bay|[2-7])|chu\s*nhat|t[2-7]|cn)\b/.test(s.f) ? 'weekly' : 'daily'; }
  if (s.take(/\bmoi\s*(?=thu\b|chu\s*nhat|t[2-7]\b|cn\b)/) || s.take(/\b(?:hang|moi)\s*tuan\b/)) r.repeat = 'weekly';
  if (s.take(/\b(?:hang|moi)\s*thang\b/)) r.repeat = 'monthly';
  if (s.take(/\b(?:hang|moi)\s*nam\b/)) r.repeat = 'yearly';
  if (s.take(/\bca\s*ngay\b/)) r.allDay = true;

  // Giờ
  const setT = (h, min, half, less, p, zero) => {
    h = +h; min = min ? +min : half ? 30 : 0;
    if (h > 24 || min > 59) return null;
    let t = hour24(h, p, zero) * 60 + min - (less ? +less : 0);
    if (t >= 1440) { t -= 1440; dayShift = 1; }
    return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
  };
  if (!r.time) {
    const p2 = m => (perOK(s, s.o.slice(m.index, m.index + m[0].length).toLowerCase()));
    const P = String.raw`(?:\s*(?:buoi\s*)?${PER}\b)?`;
    // buổi đứng riêng ("chiều thứ sáu", "tối nay") tìm trước khi biết giờ
    const lone = () => {
      const q = s.take(new RegExp(String.raw`\b(?:buoi\s*)?${PER}\b(?=\s*(?:nay|mai|mot|ngay|thu|chu nhat|hom|cn\b|t[2-7]\b|\d|\x01|$))`),
        (raw, m) => perOK(s, raw) && !/\b(an|com)\s*$/.test(s.f.slice(0, m.index)));
      return q ? q[1] : null;
    };
    let q;
    if ((q = s.take(new RegExp(String.raw`(?:\btu\s*)?\b${TIME}${P}\s*(?:-|–|den|toi)\s*${TIME}${P}`)))) {
      const ok = p2(q) || true, pa = q[6] && ok ? q[6] : null, pb = q[12] || null, lo = pa || pb || per || lone();
      r.time = setT(q[1], q[2] || q[3], q[4], q[5], pb && !pa && +q[1] > +q[7] ? null : lo, /^\D*0/.test(q[0]));
      r.endTime = setT(q[7], q[8] || q[9], q[10], q[11], pb || lo, false);
    } else if ((q = s.take(new RegExp(String.raw`(?:\btu\s*)?\b(\d{1,2})\s*(?:-|–|den)\s*${TIME}${P}`), (raw, m) => +m[1] < 24))) {
      const lo = q[7] || per || lone();
      r.time = setT(q[1], null, null, null, q[7] && +q[1] > +q[2] ? null : lo, false);
      r.endTime = setT(q[2], q[3] || q[4], q[5], q[6], lo, false);
    } else if ((q = s.take(new RegExp(String.raw`\b${TIME}${P}`)))) {
      const own = q[6] && perOK(s, q.raw) ? q[6] : null, lo = own || per || lone();
      r.time = setT(q[1], q[2] || q[3], q[4], q[5], lo, q[1].length === 2 && q[1][0] === '0');
      per = lo || per;
    } else per = per || lone();
    if (r.time && r.endTime && r.endTime < r.time) { const [h, mi] = r.endTime.split(':'); if (+h < 12) r.endTime = `${pad(+h + 12)}:${mi}`; if (r.endTime < r.time) delete r.endTime; }
    if (per && !r.time) { r.period = per; r.periodTime = DEF[per]; }
  }

  // Ngày
  const lunarFlag = !!s.take(/\b(?:ngay\s*)?am\s*lich\b/) || !!s.take(/\(?\bam\b\)?/, raw => /âm/.test(raw));
  const mon = x => (x === 'gieng' ? 1 : x === 'chap' ? 12 : +x);
  const [ty, tm, td] = today.split('-').map(Number);
  const solar = (d, mo, y) => {
    if (y && y < 100) y += 2000;
    if (y) return valid(y, mo, d) ? `${y}-${pad(mo)}-${pad(d)}` : null;
    for (let yy = ty; yy < ty + 5; yy++) if (valid(yy, mo, d) && `${yy}-${pad(mo)}-${pad(d)}` >= today) return `${yy}-${pad(mo)}-${pad(d)}`;
    return null;
  };
  const dayOnly = (d, from = today) => { // ngày d gần nhất từ `from`
    for (let i = 0, t = from; i < 62; i++, t = addDays(t, 1)) if (+t.slice(8) === d) return t;
    return null;
  };
  const setLunar = (d, mo) => { if (d < 1 || d > 30 || (mo && mo > 12)) return; r.lunar = { d, m: mo || null }; r.date = nextLunar(r.lunar, today); };
  const put = (d, mo, y) => { if (lunarFlag) setLunar(d, mo); else r.date = solar(d, mo, y); if (y) r.year = y < 100 ? y + 2000 : y; };
  // Nhiều ngày có tháng: "12+13/3", "12 và 13/3", "12-13/3", "12/3 đến 13/3/2027"
  const span = m => {
    const mo2 = mon(m[7]), mo1 = m[3] ? +m[3] : mo2, y2 = +m[8] || null;
    if (lunarFlag) { if (mo1 > 12 || mo2 > 12) return null; const a = nextLunar({ d: +m[2], m: mo1 }, today), b = a && nextLunar({ d: +m[6], m: mo2 }, a); return b > a && [a, b]; }
    const a = solar(+m[2], mo1, +m[4] || y2), y = a && +a.slice(0, 4); if (!a) return null;
    let b = solar(+m[6], mo2, y2 || y); if (!y2 && b && b < a) b = solar(+m[6], mo2, y + 1);
    return b > a && [a, b];
  };
  if (!r.date && (m = s.take(/(\btu\s*)?(?<![\d\/.:-])(?:\b(?:ngay|mung|mong)\s*)?(\d{1,2})(?:\s*\/\s*(\d{1,2})(?:\s*\/\s*(\d{4}))?)?\s*(\+|&|,|-|–|va\b|den\b|toi\b)\s*(?:het\s*)?(?:(?:ngay|mung|mong)\s*)?(\d{1,2})\s*(?:\/|thang)\s*(\d{1,2}|gieng|chap)\b(?:\s*(?:\/|nam)\s*(\d{4}))?(?!\s*[\/\d])/, (raw, m) => {
    const x = span(m); if (!x) return false;
    if (/[+&,]|va/.test(m[5]) && addDays(x[0], 1) !== x[1]) return false; // "12 và 15/3" không liền nhau
    return !/,|den|toi/.test(m[5]) || m[1] || m[3] || /^\D/.test(m[0]) || !s.f.slice(0, m.index).trim(); // "tổ 3, 4/1" không phải hai ngày
  }))) { [r.date, r.endDate] = span(m); if (!r.time) r.allDay = true; }
  if (!r.date) {
    if ((m = s.take(/\bmung\s*(\d{1,2})\s*tet\b/))) setLunar(+m[1], 1);
    else if ((m = s.take(/\bram(?:\s*thang\s*(\d{1,2}|gieng|chap))?\b/, raw => s.plain || /^rằm/.test(raw)))) setLunar(15, m[1] ? mon(m[1]) : null);
    else if ((m = s.take(/\btu\s*(?:ngay\s*)?(\d{1,2})(?:\s*\/\s*(\d{1,2}))?\s*(?:den|-)\s*(?:het\s*)?(?:ngay\s*)?(\d{1,2})(?:\s*(?:\/|thang)\s*(\d{1,2}))?\b/))) {
      const mo = m[2] || m[4]; r.date = mo ? solar(+m[1], +mo) : dayOnly(+m[1]);
      if (r.date) r.endDate = m[4] ? solar(+m[3], +m[4]) : dayOnly(+m[3], r.date);
      if (!r.time) r.allDay = true;
    }
    else if ((m = s.take(/\b(?:ngay\s*)?(\d{1,2})\s*[\/-]\s*(\d{1,2})(?:\s*[\/-]\s*(\d{4}|\d{2}))?\b/))) put(+m[1], +m[2], +m[3] || null);
    else if ((m = s.take(/\b(?:(?:ngay|mung|mong)\s*)?(\d{1,2})\s*thang\s*(\d{1,2}|gieng|chap)\b(?:\s*nam\s*(\d{4}))?/))) put(+m[1], mon(m[2]), +m[3] || null);
    else if ((m = s.take(/\b(?:ngay|mung|mong)\s*(\d{1,2})\b/))) {
      if (lunarFlag) setLunar(+m[1], null);
      else r.date = dayOnly(+m[1], s.take(/\bthang\s*(?:sau|toi)\b/) ? iso(new Date(ty, tm, 1)) : today);
    }
    else if ((m = s.take(/\b(\d+)\s*(ngay|tuan|thang)\s*nua\b/))) r.date = m[2] === 'thang' ? iso(new Date(ty, tm - 1 + +m[1], td)) : addDays(today, m[1] * (m[2] === 'tuan' ? 7 : 1));
    else if (s.take(/\b(?:hom\s*nay|bua\s*nay|nay)\b/, raw => s.plain || /nay$/.test(raw))) r.date = today;
    else if (s.take(/\b(?:ngay\s*)?mai\b/, (raw, m) => !(s.o[m.index] === 'M' && /\b(voi|chi|co|em|ban|anh|goi|gap|cho|ba)\s*$/.test(s.f.slice(0, m.index))))) r.date = addDays(today, 1);
    else if (s.take(/\b(?:ngay\s*)?(?:kia|mot)\b/, raw => /kia|mốt/.test(raw) || raw === 'ngay mot')) r.date = addDays(today, 2);
    else if ((m = s.take(/\b(?:thu\s*(hai|ba|tu|nam|sau|bay|[2-7])|t([2-7])|(chu\s*nhat|cn))\b(?:\s*tuan\s*(nay|sau|toi))?/, raw => s.plain || /^(thứ|t\d|chủ|cn)/.test(raw)))) {
      const idx = m[3] ? 6 : { hai: 0, ba: 1, tu: 2, nam: 3, sau: 4, bay: 5 }[m[1]] ?? (m[1] || m[2]) - 2;
      const wk = m[4] || (s.take(/\btuan\s*(?:sau|toi)\b/) ? 'sau' : null), cur = (parseISO(today).getDay() + 6) % 7;
      if (wk) r.date = addDays(today, idx - cur + (wk === 'nay' ? 0 : 7));
      else { let n = (idx - cur + 7) % 7; if (n === 0 && r.time && r.time <= hm(now)) n = 7; r.date = addDays(today, n); }
    }
    else if (s.take(/\bcuoi\s*tuan\b/)) r.date = addDays(today, (6 - parseISO(today).getDay() + 7) % 7);
    else if (s.take(/\bcuoi\s*thang\b/)) r.date = iso(new Date(ty, tm, 0));
    else if (s.take(/\btuan\s*(?:sau|toi)\b/)) r.date = addDays(today, 7);
  }
  // "Đà Nẵng 3 ngày từ thứ hai"
  if (r.date && !r.endDate && !r.time && (m = s.take(/\b(\d{1,2})\s*ngay\b(?:\s*(?:tu|lien)\b)?/)) && +m[1] > 1) { r.endDate = addDays(r.date, m[1] - 1); r.allDay = true; }
  if (r.repeat === 'daily' && !r.date) r.date = r.time && r.time <= hm(now) ? addDays(today, 1) : today;
  if (r.time && !r.date) r.date = r.time <= hm(now) && !dayShift ? addDays(today, 1) : today;
  if (dayShift && r.date) r.date = addDays(r.date, 1);
  r.rest = s.o;
  return r;
}

const LEAD = [/^(du ying|duying)( oi)?\b/, /^(em|tro ly) oi\b/, /^(hay|giup|lam on|vui long)( (toi|minh|anh|chi|em))?\b/, /^(dat|len|them|tao|ghi|luu)( (lich|hen|viec|su kien|cho (toi|minh|anh|chi)))+\b/,
  /^(co )?(lich|viec)( la)?\b/, /^nhac( (toi|minh|anh|chi|em))?( (la|ve|viec|nho|lich))*\b/, /^nho( (la|viec))?\b/, /^(toi|minh) (can|phai|co)\b/];
export function cleanTitle(o) {
  let t = o, f = fold(o), m;
  const re = /(?:\b(?:vao luc|vao ngay|bat dau luc|luc|vao|ngay|hom|tu|den|han|truoc|sang|buoi)\s*)?\x01[\x01\s]*/g, cut = [];
  while ((m = re.exec(f))) cut.push([m.index, m.index + m[0].length]);
  for (const [a, b] of cut.reverse()) t = t.slice(0, a) + ' ' + t.slice(b);
  t = t.replace(/\s+/g, ' ').replace(/^[\s,.;:–-]+|[\s,.;:–-]+$/g, '');
  t = t.replace(/^là\s+/i, '');
  for (let again = true; again;) {
    again = false; f = fold(t);
    for (const re of LEAD) if ((m = re.exec(f)) && !/^nhờ/i.test(t)) { t = t.slice(m[0].length).replace(/^[\s,:.-]+/, ''); again = true; break; }
  }
  t = t.replace(/\s+(nhé|nha|ạ|giúp tôi|giùm tôi|nhe)$/i, '').replace(/\s+(lúc|vào|từ|đến|là)$/i, '').trim();
  return t ? t[0].toUpperCase() + t.slice(1) : '';
}

const EVENT = /\b(hop|hen|gap|lich|hoi nghi|hoi thao|phong van|cong tac|tiec|dam cuoi|kham|bay|tiep doan|tiep khach|nghi phep|su kien|gio hoc|hoc|di|an (sang|trua|toi)|ca phe|cafe)\b/;
const TASK = /^(viec|nop|gui|goi|mua|tra|thanh toan|can|phai|hoan thanh|uong|lam|soan|viet|dong|tat|nho)\b|\bnhac\b/;

export function kindOf(text) {
  const t = text.normalize('NFC').toLowerCase(), f = fold(text);
  if (/sinh nhat/.test(f)) return 'birthday';
  if (/giỗ/.test(t) || /\b(dam gio|ngay gio|gio (ong|ba|cu|bo|me))\b/.test(f) && !/giờ/.test(t)) return 'gio';
  if (/^(du ying\W+)?(nhac|nho|viec|them viec|ghi viec)\b/.test(f) && !/^nhờ/.test(t)) return 'task';
  if (/^(dat|len|them|tao)?\s*lich\b/.test(f)) return 'event';
  if (TASK.test(f)) return 'task';
  if (EVENT.test(f)) return 'event';
  return null;
}

/** Khoảng ngày của câu hỏi "mai", "tuần sau", "tháng này"... */
function askRange(text, now) {
  const f = fold(text), today = iso(now), mon = addDays(today, -((now.getDay() + 6) % 7));
  if (/tuan (sau|toi)/.test(f) && !/\bthu\b|chu nhat/.test(f)) return [addDays(mon, 7), addDays(mon, 13)];
  if (/tuan nay|trong tuan/.test(f) && !/\bthu\b|chu nhat/.test(f)) return [today, addDays(mon, 6)];
  if (/thang (sau|toi)/.test(f)) return [iso(new Date(now.getFullYear(), now.getMonth() + 1, 1)), iso(new Date(now.getFullYear(), now.getMonth() + 2, 0))];
  if (/thang nay/.test(f)) return [today, iso(new Date(now.getFullYear(), now.getMonth() + 1, 0))];
  const x = extract(text, now); return [x.date || today, x.endDate || x.date || today];
}

export function parse(input, now = new Date()) {
  const text = input.trim().normalize('NFC').replace(/^(du ying|duying)( ơi| oi)?[\s,.:]*/i, ''), low = text.toLowerCase(), f = fold(text).replace(/[?!.]+$/, '').trim();
  let m;
  if (/^(hoan tac|undo|lay lai)$/.test(f)) return { type: 'undo' };
  if ((m = /^(?:ghi chu|note|ghi lai|luu y)\b[\s:,-]*/.exec(f)) && text.length > m[0].length) return { type: 'add', item: { kind: 'note', title: text.slice(m[0].length).trim() } };
  if ((m = /^(?:tim|xem|mo)\s+(?:ghi chu|note)\b(?:\s+ve)?[\s:]*(.*)$/.exec(f))) return { type: 'ask', what: 'note', q: m[1] };

  const command = /^(nhac|nho|dat|them|tao|len lich)\b/.test(f) && !/^nhờ/.test(low);
  if (!command) {
    if (/\bclaude\b/.test(f) && /(dung|muc|con|het|usage|han muc|bao nhieu)/.test(f)) return { type: 'ask', what: 'claude' };
    if ((/\b(e?mail|gmail|mail)\b/.test(f) || /(^|\s)thư(\s|$)/.test(low)) && /(chua doc|gap|khan|moi|kiem tra|co|doc|xem)/.test(f) && !/^(gui|soan|viet|tra loi)/.test(f)) return { type: 'ask', what: 'email' };
    if (/thoi tiet|co mua|mua khong|nhiet do|du bao/.test(f)) {
      const x = extract(text, now); m = /(?:\bở|\btại|thời tiết|thoi tiet|\bo\b|\btai\b)\s+([^\x01?]+)/i.exec(x.rest);
      const place = m ? m[1].replace(/\s+(thế nào|the nao|ra sao|sao|có mưa|co mua|không|khong|như thế nào).*$/i, '').replace(/^(ở|tại|o|tai)\s+/i, '').trim() : '';
      return { type: 'ask', what: 'weather', date: x.date || iso(now), place: /^(thế|the|như|có|co|ra|sao)\b/i.test(place) ? '' : place };
    }
    const q = /\b(may|nao|bao nhieu|la ngay|hom nay|gi)\b/.test(f);
    if (/am lich|duong lich|ngay am|\bam la\b/.test(f) && q || /\b(ram|tet|mung)\b.*\b(ngay nao|ngay may|la ngay|bao gio|khi nao)\b/.test(f)) {
      const x = extract(/tết/i.test(text) && !/mùng|\d/.test(low) ? 'mùng 1 tết' : text, now);
      return { type: 'ask', what: 'lunar', date: x.date || iso(now), lunar: x.lunar || null };
    }
    if (/sinh nhat|giỗ/.test(f + low) && /\b(ai|sap toi|thang nay|thang sau|nao|gan nhat|khi nao)\b/.test(f)) return { type: 'ask', what: 'birthday', range: /thang/.test(f) ? askRange(text, now) : [iso(now), addDays(iso(now), 60)] };
    if (/\b(ranh|trong)\s*(luc|khi|gio)?\s*nao\b|\bco ranh\b/.test(f)) return { type: 'ask', what: 'free', range: askRange(text, now) };
    if (/\bban\b.*\bkhong$/.test(f) && /bận/.test(low + (/[^\x00-\x7f]/.test(low) ? '' : 'bận'))) { const x = extract(text, now); return { type: 'ask', what: 'busy', date: x.date || iso(now), time: x.time }; }
    if (/^(xem |doc |cho xem )?(lich|viec|agenda)\b.*(hom nay|\bmai\b|tuan|thang|thu |ngay|chu nhat)?.*$/.test(f) && !/\d\s*(h|g|gio|:)/.test(f) && f.split(' ').length <= 6 && !/^(viec) (?!hom nay|mai|tuan|can)/.test(f)
      || /\b(lich|viec|hen|hop|su kien|ke hoach)\s*(gi|nao|khong)\b/.test(f) || /\bco gi\b/.test(f) || /\blam gi\b/.test(f)) return { type: 'ask', what: 'agenda', range: askRange(text, now), only: /viec/.test(f) && !/lich/.test(f) ? 'task' : null };
  }
  if ((m = /^(?:da xong|xong|hoan thanh|da lam)(?:\s+roi)?(?:\s+viec)?\s+(.+)$/.exec(f))) return { type: 'done', q: m[1] };
  if ((m = /^(?:huy|xoa|bo)(?:\s+(?:lich|viec|ghi chu|cuoc|hen))?\s+(.+)$/.exec(f))) { const x = extract(text.slice(m[0].length - m[1].length), now); return { type: 'delete', q: fold(cleanTitle(x.rest)) || m[1], date: x.date }; }
  if ((m = /^(?:doi|chuyen|lui|day|hoan)(?:\s+(?:lich|viec|cuoc|gio))?\s+(.+?)\s+(?:sang|den|toi|qua|lai|vao)\s+(.+)$/.exec(f)) && /^(dời|đổi|doi|chuyển|chuyen|lùi|lui|đẩy|day|hoãn|hoan)/.test(low)) {
    const x = extract(text.slice(m[0].length - m[2].length), now);
    const timeOnly = x.time && !/\b(hom nay|mai|mot|thu|chu nhat|ngay|tuan|thang|nua)\b|\d\s*\/\s*\d/.test(m[2]);
    if (x.date || x.time || x.period) return { type: 'move', q: m[1], date: timeOnly ? null : x.date, time: x.time || x.periodTime || null, endTime: x.endTime };
  }

  // Thêm mục mới
  const kind0 = kindOf(text), x = extract(text, now);
  if ((/\?$/.test(text) || /^(tu van|goi y|giai thich|ke|phan tich|so sanh|dich|tai sao|vi sao|lam sao|lam the nao|nen)\b/.test(f)) && !command) return { type: 'unknown', text };
  if ((!kind0 || /^(viet|soan|lam) /.test(f)) && !x.date) return { type: 'unknown', text };
  const kind = kind0 || (x.time ? 'event' : 'task');
  const it = { kind, title: cleanTitle(x.rest), date: x.date, time: x.time, repeat: x.repeat };
  for (const k of ['endDate', 'endTime', 'remind', 'lunar']) if (x[k]) it[k] = x[k];
  if (kind === 'birthday' || kind === 'gio') {
    it.repeat = 'yearly'; it.time = null; delete it.endTime; delete it.endDate;
    if (x.year) it.year = x.year;
    if (x.year && x.date && x.date < iso(now)) it.date = extract(`${+x.date.slice(8)}/${+x.date.slice(5, 7)}`, now).date;
    if (kind === 'gio' && !it.lunar && it.date) { const [, mo, d] = it.date.split('-').map(Number); it.lunar = { d, m: mo }; it.date = nextLunar(it.lunar, iso(now)); }
    if (!it.date) return { type: 'need', need: 'date', item: it };
  } else if (it.lunar && it.repeat === 'none') delete it.lunar; // ngày âm một lần đã đổi sang dương
  else if (it.lunar && it.repeat === 'monthly') it.lunar.m = null;
  if (it.repeat !== 'none' && it.date) it.date = occurrences(it, it.date, addDays(it.date, 400))[0] || it.date;
  if (!it.title) return { type: 'unknown', text };
  if (kind === 'event') {
    if (!it.date) return { type: 'need', need: 'date', item: it };
    if (!it.time && !x.allDay && !/nghi phep|cong tac/.test(f)) return { type: 'need', need: 'time', item: it, period: x.period };
  }
  if (kind === 'task' && !it.time && x.period) it.time = x.periodTime;
  return { type: 'add', item: it };
}

/** Câu nói tiếp về mục vừa nhắc: "sự kiện này 2 ngày", "lịch đó lúc 9h".
 *  Trả về phần cần sửa; {} nếu chưa biết sửa mục nào hoặc mục chưa có ngày; null nếu không phải câu nói tiếp. */
export function follow(text, it, now = new Date()) {
  const x = extract(text, now), REF = /\b(?:su kien|lich|viec|cuoc hen|cuoc hop|muc)\s+(?:nay|do|ay|vua roi)\b/g;
  const m = /(?<!\p{L})(\d{1,2}|hai|ba|bốn|năm|sáu|bảy)\s+ngày(?!\p{L})/iu.exec(x.rest), n = m ? NUM[m[1].toLowerCase()] || +m[1] : 0, f = fold(x.rest), ref = f.search(REF) >= 0;
  const left = f.replace(REF, ' ').replace(/\b(?:\d{1,2}|hai|ba|bon|nam|sau|bay)\s+ngay\b/g, ' ').replace(/\b(?:luu|sua|dat|ca|vao|luc|ngay|la|keo dai|dien ra|trong|lien|lai|thanh|cho|giup|toi|minh|em|nhe|nha|a)\b/g, ' ').replace(/[\x01\s.,;:!-]/g, '');
  if (left || !(n > 1 || ref && (x.date || x.time || x.allDay))) return null;
  if (!it || !it.date && !x.date) return {};
  const o = {}, date = x.date && !(x.time && !/\d\s*\/\s*\d|\b(?:ngay|mai|thu|chu nhat|hom nay|tuan|thang)\b/.test(fold(text))) ? x.date : null;
  if (date) { o.date = date; o.endDate = x.endDate || null; }
  if (n > 1) o.endDate = addDays(date || it.date, n - 1);
  if (x.time) { o.time = x.time; o.endTime = x.endTime || null; } else if (n > 1 || x.allDay) { o.time = null; o.endTime = null; }
  return o;
}
export { lunarOf };
