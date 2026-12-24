// Có mạng: luôn lấy bản mới. Mất mạng hoặc mạng chậm quá 4 giây: dùng bản đã lưu.
const C = 'duying-2', F = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icons/icon-192.png', 'mau-nhap-lich.xlsx', 'gas/Code.gs', 'gas/appsscript.json', ...['app', 'ai', 'dates', 'excel', 'extra', 'lunar', 'mic-worklet', 'parse', 'sync', 'version', 'voice', 'weather'].map(x => `js/${x}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F)).then(() => skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('duying-') && x !== C).map(x => caches.delete(x)))).then(() => clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(C), old = () => c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    net.catch(() => {});
    try { return await Promise.race([net, new Promise((_, no) => setTimeout(no, 4000))]); } catch { return (await old()) || net; }
  })());
});
