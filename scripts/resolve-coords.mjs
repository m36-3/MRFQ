// يملأ Latitude / Longitude في data/database.json من روابط Google Maps المختصرة.
// التشغيل (Node 18+ ويحتاج اتصالًا بالإنترنت على جهازك):
//   node scripts/resolve-coords.mjs
// لا يخترع أي إحداثيات: إذا تعذر قراءة الرابط يبقى الحقل فارغًا ويُذكر في التقرير.
import fs from 'node:fs';
const file = new URL('../data/database.json', import.meta.url);
const db = JSON.parse(fs.readFileSync(file, 'utf8'));
const BAGHDAD = { latMin: 32.9, latMax: 33.6, lngMin: 44.1, lngMax: 44.8 };

function parseCoords(url) {
  const at = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if (at) return [parseFloat(at[1]), parseFloat(at[2])];
  const bang = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (bang) return [parseFloat(bang[1]), parseFloat(bang[2])];
  return null;
}

const report = { ok: [], failed: [], outOfBaghdad: [] };
for (const h of db.hospitals) {
  if (h.Latitude != null && h.Longitude != null) continue;
  if (!h['Maps Link']) { report.failed.push([h['Hospital ID'], 'no link']); continue; }
  try {
    const res = await fetch(h['Maps Link'], { redirect: 'follow' });
    const coords = parseCoords(res.url) || parseCoords(await res.text());
    if (!coords) { report.failed.push([h['Hospital ID'], 'no coordinates in response']); continue; }
    const [lat, lng] = coords;
    const inside = lat >= BAGHDAD.latMin && lat <= BAGHDAD.latMax && lng >= BAGHDAD.lngMin && lng <= BAGHDAD.lngMax;
    if (!inside) { report.outOfBaghdad.push([h['Hospital ID'], lat, lng]); continue; }
    h.Latitude = Number(lat.toFixed(6)); h.Longitude = Number(lng.toFixed(6));
    report.ok.push(h['Hospital ID']);
  } catch (e) {
    report.failed.push([h['Hospital ID'], e.message]);
  }
  await new Promise(r => setTimeout(r, 400)); // تهدئة الطلبات
}
fs.writeFileSync(file, JSON.stringify(db, null, 2), 'utf8');
console.log(`تم: ${report.ok.length} | فشل: ${report.failed.length} | خارج بغداد: ${report.outOfBaghdad.length}`);
fs.writeFileSync(new URL('../data/coords-report.json', import.meta.url), JSON.stringify(report, null, 2), 'utf8');
