import test from 'node:test'; import assert from 'node:assert/strict';
import { toLunar, yearName, dayName } from '../js/lunar.js';
import { nextLunar, occurrences, nextDue } from '../js/dates.js';
const L = (d, m, y) => { const l = toLunar(d, m, y); return `${l.d}/${l.m}${l.leap ? 'n' : ''}/${l.y}`; };
test('Tết và các mốc đã biết', () => {
  for (const [d, m, y] of [[10,2,2024],[29,1,2025],[17,2,2026],[6,2,2027],[26,1,2028],[17,2,2007],[21,1,1985]]) assert.equal(L(d, m, y), `1/1/${y}`);
  assert.equal(L(25, 9, 2026), '15/8/2026');
  assert.equal(L(25, 7, 2025), '1/6n/2025');
  assert.equal(L(22, 3, 2023), '1/2n/2023');
});
test('can chi', () => { assert.equal(yearName(2026), 'Bính Ngọ'); assert.equal(yearName(2024), 'Giáp Thìn'); assert.equal(dayName(1, 1, 2000), 'Mậu Ngọ'); });
test('mỗi ngày âm nối tiếp nhau 1950-2060', () => {
  let p = toLunar(31, 12, 1949);
  for (let t = new Date(1950, 0, 1); t.getFullYear() < 2061; t.setDate(t.getDate() + 1)) {
    const l = toLunar(t.getDate(), t.getMonth() + 1, t.getFullYear());
    assert.ok(l.d === p.d + 1 ? l.m === p.m && l.y === p.y : l.d === 1 && p.d === p.len && (l.leap ? l.m === p.m : l.m === p.m % 12 + 1), `${t}`);
    p = l;
  }
});
test('giỗ âm lặp đúng, ngày 30 tháng thiếu', () => {
  assert.equal(nextLunar({ d: 1, m: 1 }, '2026-12-24'), '2027-02-06');
  const it = { date: '2026-01-01', repeat: 'yearly', lunar: { d: 30, m: 12 } };
  assert.deepEqual(occurrences(it, '2026-01-01', '2028-12-31'), ['2026-02-16', '2027-02-05', '2028-01-25']);
});
test('lặp dương: ngày 31, 29/2, việc đã xong', () => {
  assert.deepEqual(occurrences({ date: '2027-01-31', repeat: 'monthly' }, '2027-01-01', '2027-04-30'), ['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
  assert.deepEqual(occurrences({ date: '2024-02-29', repeat: 'yearly' }, '2027-01-01', '2028-12-31'), ['2027-02-28', '2028-02-29']);
  assert.equal(nextDue({ date: '2026-12-21', repeat: 'weekly', doneThrough: '2026-12-21' }, '2026-12-24'), '2026-12-28');
});
