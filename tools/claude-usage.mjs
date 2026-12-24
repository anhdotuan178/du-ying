// Gửi mức dùng Claude (5 giờ, 7 ngày) từ Claude Code trên máy tính lên Du Ying.
// Cài: node tools/claude-usage.mjs --install    Gỡ: node tools/claude-usage.mjs --remove
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import readline from 'node:readline/promises';
const dir = path.join(os.homedir(), '.claude'), conf = path.join(dir, 'duying-usage.json'), me = path.join(dir, 'duying-usage.mjs'), setf = path.join(dir, 'settings.json');
const read = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\ufeff/, '')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
const send = async c => {
  const r = await fetch(c.url, { method: 'POST', body: JSON.stringify({ action: 'setUsage', token: c.token, ...c.last }), signal: AbortSignal.timeout(20000) });
  return r.json();
};
const arg = process.argv[2];
if (arg === '--install') {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const code = (await rl.question('Dán mã máy tính (Du Ying > Hôm nay > ô Claude > Chép mã máy tính): ')).replace(/\s+/g, ''); rl.close();
  let url, token; try { [url, token] = JSON.parse(Buffer.from(/^DUYINGPC\.(.+)$/.exec(code)[1], 'base64').toString()); } catch { console.error('Mã không đúng. Mã bắt đầu bằng DUYINGPC.'); process.exit(1); }
  const s = read(setf) || {};
  if (s.statusLine && !String(s.statusLine.command).includes('duying-usage')) { console.error('Claude Code đang có statusLine khác, tôi không ghi đè:\n' + JSON.stringify(s.statusLine)); process.exit(1); }
  fs.mkdirSync(dir, { recursive: true });
  if (fs.existsSync(setf)) fs.copyFileSync(setf, setf + '.duying-backup');
  fs.copyFileSync(fileURLToPath(import.meta.url), me); fs.writeFileSync(conf, JSON.stringify({ url, token }));
  s.statusLine = { type: 'command', command: `node "${me.replace(/\\/g, '/')}"` };
  fs.writeFileSync(setf, JSON.stringify(s, null, 2));
  console.log('Xong. Mở Claude Code trong terminal và gửi một câu, mức dùng sẽ hiện trên Du Ying.');
} else if (arg === '--remove') {
  const s = read(setf); if (s?.statusLine?.command?.includes('duying-usage')) { delete s.statusLine; fs.writeFileSync(setf, JSON.stringify(s, null, 2)); }
  for (const f of [conf, me]) fs.rmSync(f, { force: true }); console.log('Đã gỡ.');
} else if (arg === '--send') { await send(read(conf)).catch(() => {}); }
else {
  let j = {}; try { j = JSON.parse(fs.readFileSync(0, 'utf8')); } catch { /* không có dữ liệu */ }
  const { five_hour: a, seven_day: b } = j.rate_limits || {}, p = x => (x ? Math.round(x.used_percentage) + '%' : '--');
  process.stdout.write(`${j.model?.display_name || 'Claude'} | 5 giờ ${p(a)} | 7 ngày ${p(b)}`);
  const c = read(conf);
  if (c && (a || b)) {
    const changed = p(a) + p(b) !== c.shown, age = Date.now() - (c.sentAt || 0);
    if (changed && age > 6e4 || age > 6e5) {
      fs.writeFileSync(conf, JSON.stringify({ ...c, last: { five_hour: a, seven_day: b }, shown: p(a) + p(b), sentAt: Date.now() }));
      spawn(process.execPath, [fileURLToPath(import.meta.url), '--send'], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    }
  }
}
