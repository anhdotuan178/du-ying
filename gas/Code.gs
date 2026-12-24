/**
 * Du Ying: phần chạy trong tài khoản Google của bạn.
 * Đọc lịch, ghi lịch "Du Ying", đọc email (chỉ đọc), canh thư gấp mỗi 10 phút.
 * Cài: chạy hàm caiDat một lần, rồi Triển khai dạng Ứng dụng web.
 */
var CAL_NAME = 'Du Ying', TZ = 'Asia/Ho_Chi_Minh', VERSION = 1;
var P = PropertiesService.getScriptProperties();
var DEFAULT_CFG = { alert: true, senders: [], keywords: ['gấp', 'khẩn', 'urgent', 'asap', 'hạn chót', 'deadline', 'quan trọng', 'khẩn trương'], quietFrom: 22, quietTo: 6 };

/** CHẠY HÀM NÀY MỘT LẦN khi cài. */
function caiDat() {
  if (!P.getProperty('token')) P.setProperties({ token: newToken_(), usageToken: newToken_() });
  calId_();
  Gmail.Users.Labels.get('me', 'INBOX');
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('canhEmail').timeBased().everyMinutes(10).create();
  console.log('XONG. Mã bí mật của bạn (giữ như mật khẩu):\n\n' + P.getProperty('token') + '\n');
}
/** Lộ mã thì chạy hàm này: mã cũ hết tác dụng ngay. */
function doiMa() { P.deleteProperty('token'); P.deleteProperty('usageToken'); caiDat(); }

function newToken_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }

function doGet() { return out_({ ok: true, app: 'Du Ying' }); }
function doPost(e) {
  try {
    var q = JSON.parse(e.postData.contents), full = P.getProperty('token'), use = P.getProperty('usageToken');
    if (!q.token || !full) return out_({ ok: false, error: 'auth' });
    if (q.action === 'setUsage' && q.token === use) return out_({ ok: true, data: setUsage_(q) });
    if (q.token !== full) return out_({ ok: false, error: 'auth' });
    var f = { ping: ping_, events: events_, push: push_, mail: mail_, mailBody: mailBody_, config: config_ }[q.action];
    return out_(f ? { ok: true, data: f(q) } : { ok: false, error: 'action' });
  } catch (err) { return out_({ ok: false, error: String(err && err.message || err) }); }
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function ping_() { return { version: VERSION, usageToken: P.getProperty('usageToken'), config: cfg_(), calendars: cals_() }; }

// ---------- Lịch ----------
function calId_() {
  var id = P.getProperty('calId');
  if (id) { try { Calendar.Calendars.get(id); return id; } catch (e) { if (!/not found|404/i.test(e.message)) throw e; } }
  var mine = (Calendar.CalendarList.list({ minAccessRole: 'owner' }).items || []).filter(function (c) { return c.summary === CAL_NAME; })[0];
  id = mine ? mine.id : Calendar.Calendars.insert({ summary: CAL_NAME, timeZone: TZ }).id;
  P.setProperty('calId', id); return id;
}
function cals_() {
  var own = calId_();
  return (Calendar.CalendarList.list({ maxResults: 100 }).items || []).map(function (c) {
    return { id: c.id, name: c.summaryOverride || c.summary, color: c.backgroundColor, own: c.id === own };
  });
}
function events_(q) {
  var skip = q.skip || [], items = [], errors = [];
  cals_().forEach(function (c) {
    if (skip.indexOf(c.id) >= 0) return;
    var page;
    try {
      do {
        var r = Calendar.Events.list(c.id, { timeMin: q.from + 'T00:00:00+07:00', timeMax: q.to + 'T23:59:59+07:00', singleEvents: true, orderBy: 'startTime', maxResults: 250, pageToken: page });
        (r.items || []).forEach(function (v) {
          if (v.status === 'cancelled') return;
          items.push({ id: v.recurringEventId || v.id, title: v.summary || '(Không tên)', start: v.start.dateTime || v.start.date, end: v.end.dateTime || v.end.date, allDay: !v.start.dateTime, place: v.location || '', cal: c.name, color: c.color, own: c.own, link: v.htmlLink });
        });
        page = r.nextPageToken;
      } while (page);
    } catch (err) { errors.push(c.name + ': ' + err.message); }
  });
  return { items: items, errors: errors };
}
/** Ghi/xóa trong lịch "Du Ying". Mỗi mục báo kết quả riêng, một mục hỏng không chặn mục khác. */
function push_(q) {
  var cal = calId_(), res = {};
  (q.removes || []).forEach(function (id) {
    try { Calendar.Events.remove(cal, id); res[id] = 'ok'; }
    catch (e) { res[id] = /not found|deleted|404|410/i.test(e.message) ? 'ok' : e.message; }
  });
  (q.upserts || []).forEach(function (v) {
    v.status = 'confirmed';
    try {
      try { Calendar.Events.update(v, cal, v.id); }
      catch (e) { if (!/not found|404/i.test(e.message)) throw e; Calendar.Events.insert(v, cal); }
      res[v.id] = 'ok';
    } catch (e) { res[v.id] = e.message; }
  });
  return res;
}

// ---------- Email (chỉ đọc) ----------
function cfg_() { var c = JSON.parse(P.getProperty('cfg') || '{}'), o = {}; for (var k in DEFAULT_CFG) o[k] = k in c ? c[k] : DEFAULT_CFG[k]; return o; }
function config_(q) { P.setProperty('cfg', JSON.stringify(q.config)); return cfg_(); }

function isUrgent_(m, c) {
  var from = m.from.toLowerCase(), sub = m.subject.toLowerCase().normalize('NFC'), snip = m.snippet.toLowerCase().normalize('NFC');
  if (c.senders.some(function (s) { return s && from.indexOf(s.toLowerCase()) >= 0; })) return 'người gửi ưu tiên';
  var clean = function (t) { return t.replace(/gấp\s+(đôi|ba|bốn|năm|mười|\d+|rưỡi|nhiều)/g, ''); };
  sub = clean(sub); snip = clean(snip);
  var hit = function (t, w) { w = w.toLowerCase().normalize('NFC').trim(); if (!w) return false; var i = t.indexOf(w);
    while (i >= 0) { if (!/[\p{L}\p{N}]/u.test(t.charAt(i - 1)) && !/[\p{L}\p{N}]/u.test(t.charAt(i + w.length))) return true; i = t.indexOf(w, i + 1); } return false; };
  var k = c.keywords.filter(function (w) { return hit(sub, w); })[0]
    || ['gấp', 'khẩn', 'urgent', 'asap'].filter(function (w) { return c.keywords.indexOf(w) >= 0 && hit(snip, w); })[0];
  return k ? 'có chữ "' + k + '"' : '';
}
function readMail_(id, c) {
  var m = Gmail.Users.Messages.get('me', id, { format: 'metadata', metadataHeaders: ['From', 'Subject'] }), h = {};
  (m.payload.headers || []).forEach(function (x) { h[x.name.toLowerCase()] = x.value; });
  var r = { id: id, from: h.from || '', subject: h.subject || '(Không tiêu đề)', snippet: unesc_(m.snippet || ''), at: Number(m.internalDate) };
  r.urgent = isUrgent_(r, c); return r;
}
function unesc_(s) { return s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'); }
function unread_(days, max) {
  return (Gmail.Users.Messages.list('me', { q: 'in:inbox is:unread newer_than:' + days + 'd -category:promotions -category:social', maxResults: max }).messages || []).map(function (m) { return m.id; });
}
function mail_() {
  var c = cfg_();
  return { unread: Gmail.Users.Labels.get('me', 'INBOX').messagesUnread, list: unread_(7, 25).map(function (id) { return readMail_(id, c); }), usage: JSON.parse(P.getProperty('usage') || 'null') };
}
function mailBody_(q) {
  var found = { plain: '', html: '' };
  (function walk(p) {
    if (p.body && p.body.data && /^text\/(plain|html)/.test(p.mimeType)) {
      var t = typeof p.body.data === 'string' ? Utilities.base64DecodeWebSafe(p.body.data) : p.body.data;
      found[p.mimeType.slice(5)] += Utilities.newBlob(t).getDataAsString('UTF-8');
    }
    (p.parts || []).forEach(walk);
  })(Gmail.Users.Messages.get('me', q.id, { format: 'full' }).payload);
  var s = found.plain || found.html.replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ');
  return { text: unesc_(s).replace(/[ \t]+/g, ' ').slice(0, 6000) };
}
/** Chạy tự động mỗi 10 phút: thư gấp mới thì đặt một mục nhắc ngay trên lịch "Du Ying". */
function canhEmail() {
  var c = cfg_(); if (!c.alert) return;
  var hr = Number(Utilities.formatDate(new Date(), TZ, 'H'));
  if (c.quietFrom > c.quietTo ? hr >= c.quietFrom || hr < c.quietTo : hr >= c.quietFrom && hr < c.quietTo) return; // giờ yên tĩnh: để dành đến sáng
  var seen = JSON.parse(P.getProperty('seen') || '[]'), fresh = unread_(2, 30).filter(function (id) { return seen.indexOf(id) < 0; });
  if (!fresh.length) return;
  var mails = fresh.map(function (id) { return readMail_(id, c); }).filter(function (m) { return m.urgent; });
  if (mails.length) {
    var t = new Date(Date.now() + 3 * 60000), who = function (m) { return m.from.replace(/<.*>/, '').replace(/"/g, '').trim() || m.from; };
    Calendar.Events.insert({
      summary: mails.length === 1 ? '✉️ Thư gấp: ' + mails[0].subject + ' (' + who(mails[0]) + ')' : '✉️ ' + mails.length + ' thư gấp chưa đọc',
      description: mails.map(function (m) { return who(m) + ': ' + m.subject + '\nhttps://mail.google.com/mail/u/0/#inbox/' + m.id; }).join('\n\n'),
      start: { dateTime: t.toISOString(), timeZone: TZ }, end: { dateTime: new Date(t.getTime() + 300000).toISOString(), timeZone: TZ },
      transparency: 'transparent', reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: 0 }] }
    }, calId_());
  }
  P.setProperty('seen', JSON.stringify(fresh.concat(seen).slice(0, 200)));
}

// ---------- Mức dùng Claude (máy tính gửi lên) ----------
function setUsage_(q) {
  var w = function (x) { return x && isFinite(x.used_percentage) ? { pct: Number(x.used_percentage), reset: Number(x.resets_at) || null } : null; };
  P.setProperty('usage', JSON.stringify({ h5: w(q.five_hour), d7: w(q.seven_day), at: Date.now() })); return true;
}
