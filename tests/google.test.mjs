import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import vm from 'node:vm';
import { execFileSync } from 'node:child_process'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { toEntries, makeCode, readCode, pushAll } from '../js/sync.js';
const set = { remindEvent: 30, remindTask: 0 }, T = '2026-12-24';

function gas({ mails = {}, hour = 10 } = {}) { // giả lập Google để chạy đúng file Code.gs
  const props = { token: 'T', usageToken: 'U', calId: 'own' }, store = new Map(), alerts = [];
  const ctx = {
    console, Date, JSON,
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null, setProperty: (k, v) => { props[k] = v; }, setProperties: o => Object.assign(props, o), deleteProperty: k => delete props[k] }) },
    ContentService: { MimeType: { JSON: 1 }, createTextOutput: s => ({ s, setMimeType() { return this; } }) },
    Utilities: { formatDate: () => String(hour) },
    Calendar: {
      Calendars: { get: () => ({}) }, CalendarList: { list: () => ({ items: [{ id: 'own', summary: 'Du Ying' }, { id: 'a', summary: 'Riêng' }, { id: 'hong', summary: 'Hỏng' }] }) },
      Events: {
        list: id => { if (id === 'hong') throw new Error('Forbidden'); return { items: id === 'a' ? [{ id: 'x', summary: 'Khám răng', start: { dateTime: T + 'T09:00:00+07:00' }, end: { dateTime: T + 'T10:00:00+07:00' } }] : [...store.values()] }; },
        update: (v, c, id) => { if (!store.has(id)) throw new Error('Not Found'); store.set(id, v); },
        insert: v => { if (v.summary === 'HỎNG') throw new Error('Bad Request'); if (v.id) store.set(v.id, v); else alerts.push(v); }, remove: (c, id) => { if (!store.delete(id)) throw new Error('Resource has been deleted'); },
      },
    },
    Gmail: { Users: { Labels: { get: () => ({ messagesUnread: 7 }) }, Messages: {
      list: () => ({ messages: Object.keys(mails).map(id => ({ id })) }),
      get: (_, id) => ({ internalDate: '1', snippet: mails[id][2] || '', payload: { headers: [{ name: 'From', value: mails[id][0] }, { name: 'Subject', value: mails[id][1] }] } }) } } },
  };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(new URL('../gas/Code.gs', import.meta.url), 'utf8'), ctx);
  return { ctx, props, store, alerts, post: q => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(q) } }).s) };
}
test('mã bí mật: sai thì chặn, mã máy tính chỉ ghi được mức Claude', () => {
  const g = gas();
  assert.equal(g.post({ action: 'ping', token: 'sai' }).error, 'auth'); assert.equal(g.post({ action: 'ping' }).error, 'auth');
  assert.equal(g.post({ action: 'mail', token: 'U' }).error, 'auth'); assert.equal(g.post({ action: 'ping', token: 'T' }).ok, true);
  assert.equal(g.post({ action: 'setUsage', token: 'U', five_hour: { used_percentage: 42.4, resets_at: 9 } }).ok, true);
  assert.equal(g.post({ action: 'mail', token: 'T' }).data.usage.h5.pct, 42.4);
});
test('một lịch hỏng không chặn lịch khác', () => { const r = gas().post({ action: 'events', token: 'T', from: T, to: T }).data; assert.equal(r.items[0].title, 'Khám răng'); assert.equal(r.errors.length, 1); });
test('thư gấp: đúng thư, báo một lần, giờ yên tĩnh thì để dành', () => {
  const mails = { 1: ['Sếp <a@x.vn>', 'GẤP: ký hồ sơ trước 15h'], 2: ['Shop <b@x.vn>', 'Quà tặng gấp đôi hôm nay'], 3: ['Lan <c@x.vn>', 'Bản tin', 'Chị cần gấp số liệu'], 4: ['D <d@x.vn>', 'Khẩn'], 5: ['E <e@x.vn>', 'Chào bạn'], 6: ['F <f@x.vn>', 'Mời dùng khẩnh'] };
  let g = gas({ mails }); assert.deepEqual(g.post({ action: 'mail', token: 'T' }).data.list.filter(m => m.urgent).map(m => m.id), ['1', '3', '4']);
  g.ctx.canhEmail(); g.ctx.canhEmail(); assert.equal(g.alerts.length, 1); assert.match(g.alerts[0].summary, /3 thư gấp/);
  g = gas({ mails, hour: 23 }); g.ctx.canhEmail(); assert.equal(g.alerts.length, 0); assert.equal(g.props.seen, undefined);
});
test('mục trong app → sự kiện Google', () => {
  const e = (it) => toEntries({ id: 'ab12', repeat: 'none', title: 'X', ...it }, set, T);
  let [v] = e({ kind: 'event', date: T, time: '23:30' }); assert.deepEqual([v.start.dateTime, v.end.dateTime, v.reminders.overrides[0].minutes], [T + 'T23:30:00', '2026-12-25T00:30:00', 30]);
  [v] = e({ kind: 'event', date: '2026-12-28', endDate: '2026-12-30' }); assert.deepEqual([v.start.date, v.end.date, v.reminders.overrides[0].minutes], ['2026-12-28', '2026-12-31', 240]);
  [v] = e({ kind: 'task', date: T }); assert.deepEqual([v.start.dateTime, v.reminders.overrides[0].minutes], [T + 'T08:00:00', 0]);
  assert.equal(e({ kind: 'task', date: '2027-01-31', repeat: 'monthly' })[0].recurrence[0], 'RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1');
  const l = e({ kind: 'gio', date: '2027-04-16', repeat: 'yearly', lunar: { d: 10, m: 3 }, remind: [4320] }); assert.equal(l.length, 3); assert.equal(l[0].reminders.overrides[0].minutes, 3120);
  assert.ok(l.every(x => /^[a-v0-9]{5,}$/.test(x.id)) && new Set(l.map(x => x.id)).size === 3);
  assert.deepEqual(e({ kind: 'task', date: T, done: true }), []);
});
test('lịch nhiều ngày có giờ: tách từng ngày', async () => {
  const it = { id: 'ab12', kind: 'event', title: 'Tập huấn', repeat: 'none', date: '2027-03-12', endDate: '2027-03-14', time: '09:00' }, e = o => toEntries({ ...it, ...o }, set, T);
  const l = e({ endTime: '11:00' }); assert.deepEqual(l.map(v => [v.start.dateTime, v.end.dateTime]), ['12', '13', '14'].map(d => [`2027-03-${d}T09:00:00`, `2027-03-${d}T11:00:00`]));
  assert.ok(l.every(v => /^[a-v0-9]{5,}$/.test(v.id) && v.reminders.overrides[0].minutes === 30) && new Set(l.map(v => v.id)).size === 3); assert.equal(l[0].id, 'duvab12');
  assert.deepEqual(e({ time: '22:00', endTime: '05:00' }).map(v => v.end.dateTime), ['2027-03-14T05:00:00']); // qua đêm: một mạch
  assert.equal(e({ time: null }).length, 1); assert.equal(e({ endDate: '2027-06-30' }).length, 1);
  // mục đã đẩy bằng bản cũ được tách lại; rút ngắn thì ngày thừa bị xóa
  const g = gas(); globalThis.fetch = async (u, o) => ({ json: async () => g.post(JSON.parse(o.body)) });
  const x = { ...it, dirty: false, updatedAt: 1, pushed: ['duvab12'] }, go = () => pushAll({ url: 'x', token: 'T' }, [x], [], set, () => {});
  await go(); assert.equal(g.store.size, 3); assert.equal(x.dirty, false);
  Object.assign(x, { endDate: '2027-03-13', dirty: true }); await go(); assert.deepEqual([...g.store.keys()], ['duvab12', 'duvab12d1']); assert.deepEqual(x.pushed, ['duvab12', 'duvab12d1']);
});
test('đẩy, sửa, xóa, mục lỗi giữ lại', async () => {
  const g = gas(); globalThis.fetch = async (u, o) => ({ json: async () => g.post(JSON.parse(o.body)) });
  const conn = { url: 'x', token: 'T' }, items = [{ id: 'a1', kind: 'gio', title: 'Giỗ', date: '2027-04-16', repeat: 'yearly', lunar: { d: 10, m: 3 }, dirty: true, updatedAt: 1 }, { id: 'a2', kind: 'event', title: 'HỎNG', date: T, time: '09:00', repeat: 'none', dirty: true, updatedAt: 1 }], trash = [];
  const err = await pushAll(conn, items, trash, set, () => {}); assert.equal(err.length, 1); assert.equal(g.store.size, 3); assert.equal(items[0].dirty, false); assert.equal(items[1].dirty, true);
  Object.assign(items[0], { lunar: null, repeat: 'none', dirty: true }); items[1].title = 'Ổn'; await pushAll(conn, items, trash, set, () => {}); assert.deepEqual([...g.store.keys()].sort(), ['duva1', 'duva2']);
  trash.push(...items.pop().pushed, 'khongco'); await pushAll(conn, items, trash, set, () => {}); assert.deepEqual([...g.store.keys()], ['duva1']); assert.equal(trash.length, 0);
});
test('mã kết nối', () => { const u = 'https://script.google.com/macros/s/AK-f_1/exec'; assert.deepEqual(readCode(makeCode(u, 'abc') + '\n'), { url: u, token: 'abc' }); assert.equal(readCode(makeCode('https://evil.com/exec', 'a')), null); assert.equal(readCode('linh tinh'), null); });
test('statusline: cài, chạy, gỡ trong thư mục tạm', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dy-')), env = { ...process.env, HOME: home, USERPROFILE: home }, f = fileURLToPath(new URL('../tools/claude-usage.mjs', import.meta.url));
  fs.mkdirSync(home + '/.claude'); fs.writeFileSync(home + '/.claude/settings.json', '{"theme":"dark"}');
  execFileSync('node', [f, '--install'], { env, input: makeCode('http://127.0.0.1:9/exec', 'U', 'DUYINGPC') + '\n' });
  const s = JSON.parse(fs.readFileSync(home + '/.claude/settings.json')); assert.equal(s.theme, 'dark'); assert.match(s.statusLine.command, /duying-usage/);
  const o = execFileSync('node', [home + '/.claude/duying-usage.mjs'], { env, input: JSON.stringify({ model: { display_name: 'Opus' }, rate_limits: { five_hour: { used_percentage: 23.5, resets_at: 1 } } }) }).toString();
  assert.equal(o, 'Opus | 5 giờ 24% | 7 ngày --');
  execFileSync('node', [f, '--remove'], { env }); assert.equal(JSON.parse(fs.readFileSync(home + '/.claude/settings.json')).statusLine, undefined);
  fs.rmSync(home, { recursive: true, force: true });
});
