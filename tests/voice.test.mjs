import test from 'node:test'; import assert from 'node:assert/strict';
import { spoken, yesNo, pickNo, isEcho, history } from '../js/extra.js'; import { order, checkCit } from '../js/voice.js';
test('lời đọc tự nhiên', () => {
  assert.equal(spoken('Đã lưu lịch: Họp\nNgày mai, 09:00'), 'Đã lưu lịch: Họp. Ngày mai, 9 giờ.');
  assert.equal(spoken('Thứ sáu 25/12/2026, âm 17/11. Mưa, 13–19°C, mưa 35%.'), 'Thứ sáu 25 tháng 12 năm 2026, âm 17 tháng 11. Mưa, 13 đến 19 độ, mưa 35 phần trăm.');
  assert.equal(spoken('Việc hôm nay (2):\n• Gọi khách 13:30\n⚠️ 20.671 thư https://a.vn/x'), 'Việc hôm nay: Gọi khách 13 giờ 30. 20671 thư.');
});
test('có hay không', () => {
  for (const t of ['Có', 'Ừ', 'Vâng, lưu đi', 'Đúng rồi', 'ok em', 'Được']) assert.equal(yesNo(t), true, t);
  for (const t of ['Không', 'Thôi', 'Đừng lưu', 'không cần', 'Hủy đi']) assert.equal(yesNo(t), false, t);
  for (const t of ['có lịch gì mai', 'mai 9h họp', 'dạ mai tôi có lịch gì', '']) assert.equal(yesNo(t), null, t);
});
test('chọn số', () => { assert.equal(pickNo('số hai', 3), 1); assert.equal(pickNo('cái đầu tiên', 3), 0); assert.equal(pickNo('cái cuối', 3), 2); assert.equal(pickNo('số 5', 3), -1); assert.equal(pickNo('không biết', 3), -1); });
test('nhận ra tiếng loa dội', () => { assert.ok(isEcho('hôm nay bạn có hai lịch', 'Hôm nay bạn có hai lịch. Chín giờ họp')); assert.ok(!isEcho('mai 9 giờ họp với Lan', 'Hôm nay bạn có hai lịch')); });
test('chọn CIT thì không tự gửi sang Gemini', () => { const o = { citUrl: 'x', key: 'k' }; assert.deepEqual(order('cit', o), ['cit', 'device']); assert.deepEqual(order('auto', o), ['cit', 'gemini', 'device']); assert.deepEqual(order('auto', {}), ['device']); });
test('địa chỉ CIT', () => { assert.ok(checkCit('http://127.0.0.1:8001')); assert.ok(checkCit('https://may-tinh.tail1234.ts.net')); for (const u of ['http://192.168.1.5:8001', 'https://evil.com', 'https://x.ts.net.evil.com', 'https://evil.com/.ts.net']) assert.ok(!checkCit(u), u); });
test('gửi Gemini: có lời xác nhận của app, không có lịch, email và mục trùng giờ', () => {
  const h = history([{ text: 'Đã lưu việc: A', ctx: 1 }, { me: 1, text: 'có email gấp không' }, { text: 'Thư gấp: Lan gửi hợp đồng' }, { me: 1, text: 'mai có lịch gì' }, { text: 'Ngày mai: 09:00 Khám răng' },
    { me: 1, text: 'mai 9h họp với Hoa' }, { text: 'Đã lưu lịch: Họp với Hoa\nNgày mai, 09:00\n⚠️ Trùng giờ với: Khám răng (09:00)', ctx: 1 }, { me: 1, text: 'nên chuẩn bị gì' }]);
  assert.deepEqual(h.map(m => m.role), ['user', 'user', 'user', 'model', 'user']);
  assert.equal(h[3].parts[0].text, 'Đã lưu lịch: Họp với Hoa\nNgày mai, 09:00');
  assert.ok(!/Khám răng|hợp đồng/.test(JSON.stringify(h)));
  assert.equal(history([{ me: 1, text: 'a' }, { ai: 1, text: 'b' }, { me: 1, text: 'c' }]).length, 3);
});
