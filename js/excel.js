// Đọc .xlsx/.csv ngay trên máy, không gửi file đi đâu.
import { fold, extract } from './parse.js';
import { pad, valid, iso, nextLunar, occurrences, addDays } from './dates.js';

const dec = new TextDecoder();
async function unzip(buf) {
  const v = new DataView(buf), u8 = new Uint8Array(buf);
  let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('File không phải .xlsx. File .xls đời cũ: mở bằng Excel rồi lưu lại dạng .xlsx.');
  const files = {}; let p = v.getUint32(e + 16, true);
  for (let i = v.getUint16(e + 10, true); i > 0; i--) {
    const nl = v.getUint16(p + 28, true), name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
    files[name] = { method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true) };
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return async name => {
    const f = files[name]; if (!f) return null;
    const s = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), raw = u8.slice(s, s + f.size);
    if (f.method === 0) return dec.decode(raw);
    return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  };
}
const ent = s => s.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (m, c) =>
  c[0] === '#' ? String.fromCodePoint(c[1].toLowerCase() === 'x' ? parseInt(c.slice(2), 16) : +c.slice(1)) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[c.toLowerCase()]);
const texts = x => [...x.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, '').matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map(m => ent(m[1])).join('');

export async function readXlsx(buf) {
  const get = await unzip(buf), wb = await get('xl/workbook.xml'), rels = await get('xl/_rels/workbook.xml.rels');
  if (!wb) throw new Error('Không đọc được file này.');
  const rid = /<(?:\w+:)?sheet\b[^>]*?r:id="([^"]+)"/.exec(wb)?.[1];
  const rel = [...(rels || '').matchAll(/<Relationship\b[^>]*>/g)].map(m => m[0]).find(r => r.includes(`Id="${rid}"`));
  const target = /Target="([^"]+)"/.exec(rel || '')?.[1] || 'worksheets/sheet1.xml';
  const sheet = await get(target[0] === '/' ? target.slice(1) : 'xl/' + target);
  const ss = [...((await get('xl/sharedStrings.xml')) || '').matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map(m => texts(m[1]));
  const off = /date1904="(1|true)"/.test(wb) ? 1462 : 0, rows = [];
  for (const r of sheet.matchAll(/<(?:\w+:)?row\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?row>/g)) {
    const n = +(/\br="(\d+)"/.exec(r[1])?.[1] || rows.length + 1), row = [];
    for (const c of r[2].matchAll(/<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
      const col = [...(/\br="([A-Z]+)/.exec(c[1])?.[1] || '')].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0) - 1;
      const t = /\bt="(\w+)"/.exec(c[1])?.[1], val = /<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/.exec(c[2] || '')?.[1];
      let x = t === 's' ? ss[+val] : t === 'inlineStr' ? texts(c[2] || '') : t === 'str' || t === 'b' ? ent(val || '') : t === 'e' || val == null ? '' : +val + (+val > 60 ? off : 0);
      row[col < 0 ? row.length : col] = x;
    }
    rows[n - 1] = row;
  }
  return Array.from(rows, r => Array.from(r || [], c => c ?? ''));
}
export function readCsv(text) {
  text = text.replace(/^\ufeff/, '');
  const head = text.split('\n')[0], sep = [';', '\t', ','].sort((a, b) => head.split(b).length - head.split(a).length)[0];
  const rows = [[]]; let cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === sep) { rows.at(-1).push(cur); cur = ''; }
    else if (c === '\n') { rows.at(-1).push(cur.replace(/\r$/, '')); cur = ''; rows.push([]); }
    else cur += c;
  }
  rows.at(-1).push(cur); return rows;
}

const COLS = {
  kind: /^(loai|phan loai|kieu)/, title: /^(ten|noi dung|tieu de|su kien|cong viec|ho ten|ho va ten|viec)/, date: /^(ngay bat dau|ngay sinh|ngay thang|ngay$|ngay \(|ngay duong|han|thoi gian)/,
  endDate: /^(den ngay|ngay ket thuc)/, time: /^(gio bat dau|gio$|gio \(|tu gio|bat dau)/, endTime: /^(gio ket thuc|den gio|ket thuc)/,
  lunar: /^(am lich|lich am|ngay am|am\/duong)/, repeat: /^(lap)/, remind: /^(nhac)/, place: /^(dia diem|noi|phong)/, note: /^(ghi chu|mo ta|chi tiet)/,
};
const serial = n => new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 864e5);
function cellDate(v) { // → {y|null, m, d}
  if (typeof v === 'number') { if (v < 367 || v > 80000) return null; const t = serial(Math.floor(v)); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; }
  const s = String(v).trim(); let m;
  if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s))) return { y: +m[1], m: +m[2], d: +m[3] };
  if ((m = /^(\d{1,2})\s*[\/\-.]\s*(\d{1,2})(?:\s*[\/\-.]\s*(\d{4}|\d{2}))?$/.exec(s))) { let y = m[3] ? +m[3] : null; if (y != null && y < 100) y += y > 40 ? 1900 : 2000; return { y, m: +m[2], d: +m[1] }; }
  return null;
}
function cellTime(v) {
  if (v === '' || v == null) return null;
  if (typeof v === 'number') { const f = v < 1 ? Math.round(v * 1440) : v <= 24 && Number.isInteger(v) ? v * 60 : Math.round((v % 1) * 1440); return `${pad(Math.floor(f / 60) % 24)}:${pad(f % 60)}`; }
  const m = /^(\d{1,2})[:.](\d{2})(?::\d{2})?$/.exec(String(v).trim());
  if (m) return +m[1] < 24 && +m[2] < 60 ? `${pad(+m[1])}:${m[2]}` : undefined;
  return extract(String(v)).time || undefined;
}
function cellRemind(v) {
  if (v === '' || v == null) return null;
  const out = String(v).split(/[,;]/).map(p => { const m = /(\d+)\s*(phut|p|gio|tieng|h|ngay|tuan)?/.exec(fold(p.trim())); return m ? m[1] * ({ gio: 60, tieng: 60, h: 60, ngay: 1440, tuan: 10080 }[m[2]] || 1) : null; });
  return out.some(x => x == null) ? undefined : out;
}
export const keyOf = it => [it.kind, fold(it.title).trim(), it.lunar ? `am${it.lunar.d}/${it.lunar.m}` : it.repeat === 'yearly' ? it.date?.slice(5) : it.date, it.time || ''].join('|');

/** rows → [{row, item, error, dup}] */
export function rowsToItems(rows, existing = [], now = new Date()) {
  const today = iso(now); let hi = -1, map = {};
  for (let i = 0; i < Math.min(rows.length, 15) && hi < 0; i++) {
    const mp = {};
    (rows[i] || []).forEach((c, j) => { const f = fold(String(c)).trim(); for (const k in COLS) if (mp[k] == null && COLS[k].test(f)) { mp[k] = j; break; } });
    if (mp.title != null && mp.date != null) { hi = i; map = mp; }
  }
  if (hi < 0) throw new Error('Không thấy dòng tiêu đề. File cần ít nhất hai cột "Tên" và "Ngày". Bạn tải file mẫu để xem.');
  const seen = new Set(existing.map(keyOf)), out = [];
  rows.slice(hi + 1).forEach((r, i) => {
    if (!r || r.every(c => String(c).trim() === '')) return;
    const g = k => (map[k] == null ? '' : r[map[k]] ?? ''), row = hi + i + 2, err = e => out.push({ row, error: e, title: String(g('title')) });
    const title = String(g('title')).trim(), kt = fold(String(g('kind'))), klow = String(g('kind')).toLowerCase().normalize('NFC');
    const kind = /sinh/.test(kt) ? 'birthday' : /giỗ/.test(klow) || kt === 'gio' ? 'gio' : /viec|nhac/.test(kt) ? 'task' : /ghi chu/.test(kt) ? 'note' : !kt && /sinh nhat/.test(fold(title)) ? 'birthday' : !kt && map.date != null && /ngay sinh/.test(fold(String(rows[hi][map.date]))) ? 'birthday' : 'event';
    if (!title) return err('Thiếu tên');
    if (kind === 'note') { out.push({ row, item: { kind, title, note: String(g('note')) } }); return; }
    const d = cellDate(g('date')); if (!d) return err(`Ngày không hiểu: "${g('date')}"`);
    const lunar = /^(x|co|am|yes|true|1|v)/.test(fold(String(g('lunar'))).trim()) || kind === 'gio' && !/^(khong|duong|no|0)/.test(fold(String(g('lunar'))));
    if (lunar ? d.d > 30 || d.m > 12 || d.d < 1 || d.m < 1 : !valid(d.y || 2024, d.m, d.d)) return err(`Ngày không có thật: "${g('date')}"`);
    const rp = fold(String(g('repeat'))); let repeat = kind === 'birthday' || kind === 'gio' || /nam/.test(rp) ? 'yearly' : /thang/.test(rp) ? 'monthly' : /tuan/.test(rp) ? 'weekly' : /ngay/.test(rp) ? 'daily' : 'none';
    const time = cellTime(g('time')), endTime = cellTime(g('endTime')), remind = cellRemind(g('remind'));
    if (time === undefined || endTime === undefined) return err('Giờ không hiểu, hãy ghi dạng 14:30');
    if (remind === undefined) return err(`Nhắc trước không hiểu: "${g('remind')}"`);
    const it = { kind, title, time, repeat, place: String(g('place')).trim(), note: String(g('note')).trim() };
    if (endTime && time) it.endTime = endTime; if (remind) it.remind = remind;
    if (kind === 'birthday' || kind === 'gio') { it.time = null; delete it.endTime; if (d.y && d.y < now.getFullYear()) it.year = d.y; }
    if (lunar) {
      const mark = { d: d.d, m: repeat === 'monthly' ? null : d.m };
      if (repeat === 'yearly' || repeat === 'monthly') { it.lunar = mark; it.date = nextLunar(mark, today); }
      else it.date = nextLunar(mark, d.y ? `${d.y}-01-15` : today);
    } else {
      it.date = d.y ? `${d.y}-${pad(d.m)}-${pad(d.d)}` : null;
      if (!it.date || repeat !== 'none' && it.date < today) it.date = occurrences({ date: `2024-${pad(d.m)}-${pad(d.d)}`, repeat: repeat === 'none' ? 'yearly' : repeat }, today, addDays(today, 1500))[0];
    }
    const e = g('endDate') === '' ? null : cellDate(g('endDate'));
    if (e && !lunar) { const s = `${e.y || it.date.slice(0, 4)}-${pad(e.m)}-${pad(e.d)}`; if (s < it.date) return err('Đến ngày nhỏ hơn ngày bắt đầu'); if (s > it.date) it.endDate = s; }
    const k = keyOf(it), dup = seen.has(k); seen.add(k);
    out.push({ row, item: it, dup, past: repeat === 'none' && it.date < today });
  });
  return out;
}
export async function readFile(file) {
  if (/\.csv$/i.test(file.name)) return readCsv(await file.text());
  return readXlsx(await file.arrayBuffer());
}
