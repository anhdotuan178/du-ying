// Âm lịch Việt Nam (múi giờ +7), theo thuật toán của Hồ Ngọc Đức.
const PI = Math.PI, TZ = 7, INT = Math.floor;

export function jdn(d, m, y) {
  const a = INT((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
  return d + INT((153 * mm + 2) / 5) + 365 * yy + INT(yy / 4) - INT(yy / 100) + INT(yy / 400) - 32045;
}
export function fromJdn(jd) {
  const a = jd + 32044, b = INT((4 * a + 3) / 146097), c = a - INT((b * 146097) / 4);
  const d = INT((4 * c + 3) / 1461), e = c - INT((1461 * d) / 4), m = INT((5 * e + 2) / 153);
  return { d: e - INT((153 * m + 2) / 5) + 1, m: m + 3 - 12 * INT(m / 10), y: b * 100 + d - 4800 + INT(m / 10) };
}
function newMoon(k) {
  const T = k / 1236.85, T2 = T * T, T3 = T2 * T, dr = PI / 180;
  let jd = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  jd += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mp = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let c = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  c += -0.4068 * Math.sin(Mp * dr) + 0.0161 * Math.sin(dr * 2 * Mp) - 0.0004 * Math.sin(dr * 3 * Mp);
  c += 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mp));
  c += -0.0074 * Math.sin(dr * (M - Mp)) + 0.0004 * Math.sin(dr * (2 * F + M));
  c += -0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mp));
  c += 0.0010 * Math.sin(dr * (2 * F - Mp)) + 0.0005 * Math.sin(dr * (2 * Mp + M));
  const dt = T < -11 ? 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3
    : -0.000278 + 0.000265 * T + 0.000262 * T2;
  return jd + c - dt;
}
const nmDay = k => INT(newMoon(k) + 0.5 + TZ / 24);
function sunLong(jd) { // cung hoàng đạo 0..11 lúc 0 giờ VN
  const T = (jd - 0.5 - TZ / 24 - 2451545) / 36525, T2 = T * T, dr = PI / 180;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let L = L0 + (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M)
    + (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
  L = L * dr; L -= PI * 2 * INT(L / (PI * 2));
  return INT(L / PI * 6);
}
function month11(y) {
  const k = INT((jdn(31, 12, y) - 2415021) / 29.530588853), nm = nmDay(k);
  return sunLong(nm) >= 9 ? nmDay(k - 1) : nm;
}
function leapOffset(a11) {
  const k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let i = 1, arc = sunLong(nmDay(k + i)), last;
  do { last = arc; i++; arc = sunLong(nmDay(k + i)); } while (arc !== last && i < 14);
  return i - 1;
}
const cache = new Map();
/** Dương → âm: {d, m, y, leap, len} (len: số ngày của tháng âm) */
export function toLunar(d, m, y) {
  const dn = jdn(d, m, y);
  if (cache.has(dn)) return cache.get(dn);
  const k = INT((dn - 2415021.076998695) / 29.530588853);
  let kk = k + 1, start = nmDay(kk);
  while (start > dn) start = nmDay(--kk);
  while (nmDay(kk + 1) <= dn) start = nmDay(++kk); // ước lượng k có thể lệch một tháng
  let a11 = month11(y), b11 = a11, ly;
  if (a11 >= start) { ly = y; a11 = month11(y - 1); } else { ly = y + 1; b11 = month11(y + 1); }
  const diff = INT((start - a11) / 29);
  let leap = false, lm = diff + 11;
  if (b11 - a11 > 365) {
    const off = leapOffset(a11);
    if (diff >= off) { lm = diff + 10; if (diff === off) leap = true; }
  }
  if (lm > 12) lm -= 12;
  if (lm >= 11 && diff < 4) ly -= 1;
  const r = { d: dn - start + 1, m: lm, y: ly, leap, len: nmDay(kk + 1) - start };
  cache.set(dn, r);
  return r;
}
/** Ngày âm `l` có ứng với mốc {d, m|null} không. Ngày 30 rơi vào tháng thiếu thì tính ngày 29; bỏ tháng nhuận với mốc hằng năm. */
export function lunarMatch(l, mark) {
  if (mark.m != null && (l.m !== mark.m || l.leap)) return false;
  return l.d === Math.min(mark.d, l.len);
}
const CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'];
const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];
export const yearName = y => `${CAN[(y + 6) % 10]} ${CHI[(y + 8) % 12]}`;
export const dayName = (d, m, y) => { const j = jdn(d, m, y); return `${CAN[(j + 9) % 10]} ${CHI[(j + 1) % 12]}`; };
export const lunarMonthName = (m, leap) => (m === 1 ? 'Giêng' : m === 12 ? 'Chạp' : String(m)) + (leap ? ' nhuận' : '');
