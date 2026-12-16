import fs from 'node:fs';
const db = JSON.parse(fs.readFileSync(new URL('./data/database.json', import.meta.url), 'utf8'));
const required = ['Hospital ID','Hospital Name','Type','Governorate','City','Area','Address','Phone','Maps Link','Latitude','Longitude','Verification Status','Last Updated','Emergency Department','ICU','Operating Rooms','Anesthesia Services','Internal Medicine','General Surgery','Obstetrics & Gynecology','Pediatrics','Cardiology','Laboratory','Blood Transfusion/Blood Bank','Pharmacy'];
const allowedService = new Set(['YES','NO','']);
const errors=[];
if (!Array.isArray(db.hospitals)) errors.push('hospitals must be an array');
if (!Array.isArray(db.facilities)) errors.push('facilities must be an array');
const ids = new Set();
for (const [i,h] of (db.hospitals||[]).entries()) {
  for (const key of required) if (!(key in h)) errors.push(`Hospital ${i+1}: missing ${key}`);
  if (ids.has(h['Hospital ID'])) errors.push(`Duplicate Hospital ID: ${h['Hospital ID']}`);
  ids.add(h['Hospital ID']);
  for (const key of required.filter(k=>['Emergency Department','ICU','Operating Rooms','Anesthesia Services','Internal Medicine','General Surgery','Obstetrics & Gynecology','Pediatrics','Cardiology','Laboratory','Blood Transfusion/Blood Bank','Pharmacy'].includes(k))) {
    if (!allowedService.has(h[key])) errors.push(`${h['Hospital ID']}: invalid ${key}`);
  }
  if (h.Latitude !== null && (typeof h.Latitude !== 'number' || h.Latitude < -90 || h.Latitude > 90)) errors.push(`${h['Hospital ID']}: invalid Latitude`);
  if (h.Longitude !== null && (typeof h.Longitude !== 'number' || h.Longitude < -180 || h.Longitude > 180)) errors.push(`${h['Hospital ID']}: invalid Longitude`);
}
for (const [i,f] of (db.facilities||[]).entries()) {
  if (!f['Facility ID']) errors.push(`Facility ${i+1}: missing Facility ID`);
  if (f.Latitude !== null && (typeof f.Latitude !== 'number' || f.Latitude < -90 || f.Latitude > 90)) errors.push(`Facility ${f['Facility ID']}: invalid Latitude`);
  if (f.Longitude !== null && (typeof f.Longitude !== 'number' || f.Longitude < -180 || f.Longitude > 180)) errors.push(`Facility ${f['Facility ID']}: invalid Longitude`);
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`OK: ${db.hospitals.length} hospitals, ${db.facilities.length} facilities.`);
console.log('Governorates:', [...new Set(db.hospitals.map(h=>h.Governorate).filter(Boolean))].join(', '));
