const WMO = { 0: ['☀️', 'Trời quang'], 1: ['🌤️', 'Ít mây'], 2: ['⛅', 'Mây rải rác'], 3: ['☁️', 'Nhiều mây'], 45: ['🌫️', 'Sương mù'], 48: ['🌫️', 'Sương mù'], 51: ['🌦️', 'Mưa phùn nhẹ'], 53: ['🌦️', 'Mưa phùn'], 55: ['🌧️', 'Mưa phùn dày'], 61: ['🌦️', 'Mưa nhỏ'], 63: ['🌧️', 'Mưa vừa'], 65: ['🌧️', 'Mưa to'], 80: ['🌦️', 'Mưa rào nhẹ'], 81: ['🌧️', 'Mưa rào'], 82: ['⛈️', 'Mưa rào rất to'], 95: ['⛈️', 'Dông'], 96: ['⛈️', 'Dông, mưa đá'], 99: ['⛈️', 'Dông, mưa đá'] };
export const sky = c => WMO[c] || ['🌡️', 'Không rõ'];
const get = async u => { const r = await fetch(u, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error('Không lấy được thời tiết.'); return r.json(); };
export async function findPlace(name) {
  const j = await get(`https://geocoding-api.open-meteo.com/v1/search?count=10&language=vi&name=${encodeURIComponent(name)}`), l = j.results || [];
  const p = l.find(x => x.country_code === 'VN') || l[0]; if (!p) throw new Error(`Không tìm thấy nơi tên "${name}".`);
  return { name: p.name, lat: p.latitude, lon: p.longitude };
}
export async function forecast(p) {
  const j = await get(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&timezone=auto&forecast_days=14&current=temperature_2m,apparent_temperature,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max`);
  return { place: p.name, at: Date.now(), now: { t: Math.round(j.current.temperature_2m), feel: Math.round(j.current.apparent_temperature), code: j.current.weather_code },
    days: j.daily.time.map((date, i) => ({ date, code: j.daily.weather_code[i], max: Math.round(j.daily.temperature_2m_max[i]), min: Math.round(j.daily.temperature_2m_min[i]), rain: j.daily.precipitation_probability_max[i] })) };
}
