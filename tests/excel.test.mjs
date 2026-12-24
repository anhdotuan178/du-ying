import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { readXlsx, readCsv, rowsToItems } from '../js/excel.js';
const now = new Date(2026, 11, 24, 10, 0);
const buf = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
test('đọc file mẫu', async () => {
  const r = rowsToItems(await readXlsx(buf(fs.readFileSync(new URL('../mau-nhap-lich.xlsx', import.meta.url)))), [], now);
  assert.equal(r.length, 6); assert.ok(r.every(x => !x.error), JSON.stringify(r));
  const [hop, ct, bc, minh, ba, ong] = r.map(x => x.item);
  assert.deepEqual([hop.date, hop.time, hop.endTime, hop.repeat, hop.remind[0]], ['2027-01-04', '08:30', '09:30', 'weekly', 15]);
  assert.equal(ct.endDate, '2027-01-14'); assert.deepEqual(bc.remind, [120]);
  assert.deepEqual([minh.kind, minh.date, minh.year, minh.repeat], ['birthday', '2027-08-15', 1990, 'yearly']); assert.deepEqual(minh.remind, [1440, 4320]);
  assert.deepEqual(ba.lunar, { d: 12, m: 3 }); assert.deepEqual([ong.kind, ong.date], ['gio', '2027-04-16']);
});
test('ngày giờ dạng số của Excel, dòng lỗi, dòng trùng', () => {
  const rows = [['DANH SÁCH'], [], ['STT', 'Tên', 'Ngày', 'Giờ'], [1, 'Họp', 46388, 0.375], [2, 'Họp', 46388, 0.375], [3, '', 46388, ''], [4, 'Sai', '31/02/2027', ''], [5, 'Sai giờ', '1/2/2027', 'abc'], [6, 'Cũ', '1/2/2020', '']];
  const r = rowsToItems(rows, [], now);
  assert.deepEqual([r[0].item.date, r[0].item.time, r[0].dup, r[1].dup], ['2027-01-01', '09:00', false, true]);
  assert.deepEqual(r.slice(2, 5).map(x => !!x.error), [true, true, true]); assert.equal(r[2].row, 6); assert.equal(r[5].past, true);
});
test('danh sách sinh nhật chỉ có họ tên và ngày sinh', () => {
  const r = rowsToItems(readCsv('\ufeffHọ và tên;Ngày sinh\r\nLan;5/3/1992\r\n"Hùng; Anh";29/02/2000'), [], now);
  assert.deepEqual(r.map(x => [x.item.kind, x.item.title, x.item.date]), [['birthday', 'Lan', '2027-03-05'], ['birthday', 'Hùng; Anh', '2027-02-28']]);
});
test('thiếu tiêu đề thì báo', () => assert.throws(() => rowsToItems([['a', 'b']], [], now), /tiêu đề/));
