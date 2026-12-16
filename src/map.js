/* مَرفَق — الخريطة: تتبع المريض والإسعاف ومصارف الدم من موقع واحد.
   يعتمد على Leaflet (محلي في vendor/leaflet) وعلى window.MARFAQ من app.js.
   وحدات الإسعاف والمحاكاة وطلبات الدم هنا تجريبية وليست بيانات تشغيلية حقيقية. */
(() => {
  'use strict';

  const M = window.MARFAQ;
  if (!M) return;

  const BAGHDAD_CENTER = [33.3152, 44.3661];
  const AMB_SPEED_MPS = 11;      // ~40 km/h لحساب الوقت التقديري
  const SIM_TICK_MS = 1000;      // كل ثانية تتحرك الوحدة
  const SIM_STEP_M = 80;         // مسافة الخطوة الواحدة بالمتر (محاكاة مُسرَّعة)

  const UNITS_DEMO = [
    { id: 'AMB-01', name: 'وحدة الكرخ', pos: [33.3120, 44.3700] },
    { id: 'AMB-02', name: 'وحدة الرصافة', pos: [33.3400, 44.4300] },
    { id: 'AMB-03', name: 'وحدة الأعظمية', pos: [33.3750, 44.3650] }
  ];

  const S = {
    map: null,
    layers: {},
    markers: {},
    route: null,
    mode: 'view',
    visible: { hospitals: true, blood: true, amb: true, patient: true },
    patient: { lat: BAGHDAD_CENTER[0], lng: BAGHDAD_CENTER[1], source: 'افتراضي' },
    units: UNITS_DEMO.map(u => ({ ...u, pos: u.pos.slice(), status: 'متاح' })),
    sim: { active: false, unitId: null, phase: null, dest: null, timer: null },
    bloodLog: []
  };

  const esc = (v) => M.escapeHtml(v == null ? '' : String(v));
  const km = (a, b) => M.calculateDistance(a[0], a[1], b[0], b[1]) || 0;
  const fmtKm = (d) => (d < 1 ? `${Math.max(0.1, Math.round(d * 10) / 10)} كم` : `${Math.round(d * 10) / 10} كم`);
  const fmtEta = (d) => { const min = Math.max(1, Math.round((d * 1000) / AMB_SPEED_MPS / 60)); return `${min} دقيقة تقريبًا`; };
  const nearest = (list, p) => [...list].sort((a, b) => km(a.pos, [p.lat, p.lng]) - km(b.pos, [p.lat, p.lng]));

  function hospitalsOnMap() {
    const db = M.getDb();
    return db ? db.hospitals.filter(M.hasCoordinates) : [];
  }
  function totalHospitals() { return M.getDb()?.hospitals.length || 0; }
  function emergencyDestinations() {
    const withCoords = hospitalsOnMap();
    const er = withCoords.filter(h => h['Emergency Department'] === 'YES');
    return (er.length ? er : withCoords).map(h => ({ id: h['Hospital ID'], name: M.displayName(h), pos: [h.Latitude, h.Longitude] }));
  }
  function bloodSources() {
    const db = M.getDb(); if (!db) return [];
    const hosp = db.hospitals.filter(h => M.hasCoordinates(h) && h['Blood Transfusion/Blood Bank'] === 'YES')
      .map(h => ({ id: h['Hospital ID'], name: M.displayName(h), kind: 'مستشفى لديه مصرف دم', pos: [h.Latitude, h.Longitude] }));
    const fac = db.facilities.filter(f => M.hasCoordinates(f) && /مصرف/.test(f.Type || ''))
      .map(f => ({ id: f['Facility ID'], name: f['Facility Name'], kind: 'مصرف دم', pos: [f.Latitude, f.Longitude] }));
    return [...fac, ...hosp];
  }
  const patientPos = () => [S.patient.lat, S.patient.lng];

  /* ---------- الصفحة ---------- */
  function page() {
    return `<section class="page map-page">
      <div class="map-head">
        <div><h1>الخريطة والتتبع</h1><p class="source-note">تتبع المريض والإسعاف ومصارف الدم من نفس الخريطة. الوحدات وطلبات الدم هنا <strong>محاكاة</strong> للعرض فقط.</p></div>
      </div>
      <div class="map-toolbar">
        <button class="btn btn-primary" id="mapLocate">${'📍'} موقعي (GPS)</button>
        <button class="btn btn-secondary" id="mapPlace" aria-pressed="false">تحديد المريض بالنقر</button>
        <button class="btn btn-danger" id="mapDispatch">إرسال أقرب إسعاف</button>
        <button class="btn btn-ghost" id="mapReset">إعادة الضبط</button>
      </div>
      <div class="map-layers" role="group" aria-label="طبقات الخريطة">
        ${[['hospitals', 'المستشفيات'], ['blood', 'مصارف الدم'], ['amb', 'الإسعاف'], ['patient', 'المريض']].map(([k, l]) =>
          `<button class="chip ${S.visible[k] ? 'active' : ''}" data-layer="${k}" aria-pressed="${S.visible[k]}">${l}</button>`).join('')}
      </div>
      <div class="map-wrap">
        <div id="mapEl" class="map-el" role="region" aria-label="خريطة بغداد"></div>
        <div class="map-status" id="mapStatus" aria-live="polite"></div>
      </div>
      <div class="map-grid">
        <article class="panel"><h3>تتبع المريض</h3><div id="panelPatient"></div></article>
        <article class="panel"><h3>تتبع الإسعاف <span class="badge demo">محاكاة</span></h3><div id="panelAmb"></div></article>
        <article class="panel"><h3>مصرف الدم القريب</h3><div id="panelBlood"></div></article>
      </div>
      <section class="panel map-coverage" id="mapCoverage"></section>
    </section>`;
  }

  /* ---------- الرسم ---------- */
  function icon(cls, text) {
    return L.divIcon({ className: '', html: `<div class="mk ${cls}">${esc(text)}</div>`, iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -14] });
  }

  function drawHospitals() {
    S.layers.hospitals.clearLayers();
    hospitalsOnMap().forEach(h => {
      const id = h['Hospital ID'];
      const m = L.marker([h.Latitude, h.Longitude], { icon: icon('mk-hosp', 'H'), title: M.displayName(h) });
      m.bindPopup(`<div class="pop"><strong>${esc(M.displayName(h))}</strong><div>${esc(h.Area || '')}</div>
        <div>الطوارئ: ${h['Emergency Department'] === 'YES' ? 'متوفرة (حسب البيانات)' : 'غير محددة'}</div>
        <a href="#hospital/${encodeURIComponent(id)}">فتح صفحة المستشفى</a></div>`);
      m.addTo(S.layers.hospitals);
    });
  }

  function drawBlood() {
    S.layers.blood.clearLayers();
    bloodSources().forEach(b => {
      L.marker(b.pos, { icon: icon('mk-blood', 'B'), title: b.name })
        .bindPopup(`<div class="pop"><strong>${esc(b.name)}</strong><div>${esc(b.kind)}</div><div>المخزون غير متوفر في المصدر</div></div>`)
        .addTo(S.layers.blood);
    });
  }

  function drawUnits() {
    S.layers.amb.clearLayers();
    S.units.forEach(u => {
      L.marker(u.pos, { icon: icon('mk-amb', 'A'), title: u.name })
        .bindPopup(`<div class="pop"><strong>${esc(u.name)} (تجريبي)</strong><div>${esc(u.status)}</div></div>`)
        .addTo(S.layers.amb);
    });
  }

  function drawPatient() {
    if (S.markers.patient) S.markers.patient.remove();
    const m = L.marker(patientPos(), { icon: icon('mk-pat', 'P'), draggable: true, title: 'موقع المريض' });
    m.bindPopup(`<div class="pop"><strong>موقع المريض</strong><div>المصدر: ${esc(S.patient.source)}</div><div>اسحب العلامة لتغيير الموقع</div></div>`);
    m.on('dragend', () => {
      const ll = m.getLatLng();
      S.patient = { lat: ll.lat, lng: ll.lng, source: 'يدوي' };
      refresh();
    });
    S.markers.patient = m;
    m.addTo(S.layers.patient);
  }

  function drawRoute() {
    if (S.route) { S.route.remove(); S.route = null; }
    if (!S.sim.active) return;
    const u = S.units.find(x => x.id === S.sim.unitId);
    if (!u) return;
    const pts = S.sim.phase === 'to_patient' ? [u.pos, patientPos(), S.sim.dest.pos] : [u.pos, S.sim.dest.pos];
    S.route = L.polyline(pts, { color: '#0B1B3B', weight: 4, dashArray: '8 8', opacity: 0.8 }).addTo(S.map);
  }

  function applyLayerVisibility() {
    Object.keys(S.visible).forEach(k => {
      const group = S.layers[k];
      if (!group) return;
      if (S.visible[k]) { if (!S.map.hasLayer(group)) group.addTo(S.map); }
      else if (S.map.hasLayer(group)) S.map.removeLayer(group);
    });
    if (S.markers.patient) {
      if (S.visible.patient) { if (!S.layers.patient.hasLayer(S.markers.patient)) S.markers.patient.addTo(S.layers.patient); }
      else S.layers.patient.removeLayer(S.markers.patient);
    }
  }

  /* ---------- اللوحات ---------- */
  function updatePanels() {
    const p = patientPos();
    const ems = emergencyDestinations();
    const bl = bloodSources();
    const nearestEm = nearest(ems, S.patient)[0];
    const nearestBl = nearest(bl, S.patient).slice(0, 4);

    document.getElementById('panelPatient').innerHTML = `
      <div class="kv"><span>المصدر</span><b>${esc(S.patient.source)}</b></div>
      <div class="kv"><span>الإحداثيات</span><b dir="ltr">${p[0].toFixed(5)}, ${p[1].toFixed(5)}</b></div>
      <div class="kv"><span>أقرب مستشفى للطوارئ</span><b>${nearestEm ? `${esc(nearestEm.name)} — ${fmtKm(km(nearestEm.pos, p))}` : 'لا توجد إحداثيات بعد'}</b></div>
      <div class="kv"><span>أقرب مصرف دم</span><b>${nearestBl[0] ? `${esc(nearestBl[0].name)} — ${fmtKm(km(nearestBl[0].pos, p))}` : 'لا توجد بيانات'}</b></div>
      <p class="source-note">حدّد موقعك بالـ GPS، أو اضغط «تحديد المريض بالنقر»، أو اسحب علامة المريض.</p>`;

    document.getElementById('panelAmb').innerHTML = `
      <div class="unit-list">${S.units.map(u => {
        const isActive = S.sim.active && S.sim.unitId === u.id;
        const target = isActive && S.sim.phase === 'to_hospital' ? S.sim.dest.pos : p;
        const d = km(u.pos, target);
        const meta = u.status.startsWith('وصلت') ? '' : `<div class="unit-meta">${fmtKm(d)}<small>${fmtEta(d)}</small></div>`;
        return `<div class="unit-row"><div><b>${esc(u.name)}</b><small>${esc(u.id)} · ${esc(u.status)}</small></div>
          ${meta || '<div class="unit-meta"><small>تم التسليم</small></div>'}
          ${u.status === 'متاح' && !S.sim.active ? `<button class="btn btn-secondary small" data-dispatch="${esc(u.id)}">إرسال</button>` : ''}</div>`;
      }).join('')}</div>
      ${S.sim.active ? `<div class="notice">الوجهة: ${esc(S.sim.dest.name)}</div>` : ''}`;

    document.getElementById('panelBlood').innerHTML = nearestBl.length ? `
      <div class="unit-list">${nearestBl.map(b => `<div class="unit-row"><div><b>${esc(b.name)}</b><small>${esc(b.kind)} · المخزون غير متوفر في المصدر</small></div>
        <div class="unit-meta">${fmtKm(km(b.pos, p))}</div>
        <button class="btn btn-secondary small" data-blood-req="${esc(b.id)}">طلب دم (محاكاة)</button></div>`).join('')}</div>
      <div class="blood-log">${S.bloodLog.slice(-3).reverse().map(l => `<div>${esc(l)}</div>`).join('') || '<small>لا توجد طلبات محاكاة بعد.</small>'}</div>`
      : '<div class="empty">لا توجد مصادر دم بإحداثيات بعد.</div>';

    const total = totalHospitals();
    document.getElementById('mapStatus').textContent = `المستشفيات على الخريطة: ${hospitalsOnMap().length} من ${total}`;
    document.getElementById('mapCoverage').innerHTML = `<h3>تغطية البيانات</h3>
      <p class="source-note">${hospitalsOnMap().length} من ${total} سجل لها إحداثيات. السجلات التي لا تملك إحداثيات لا تظهر على الخريطة. شغّل سكربت <code>scripts/resolve-coords.mjs</code> لملء الإحداثيات من روابط Google Maps.</p>`;
  }

  /* ---------- المحاكاة ---------- */
  function dispatch(unitId) {
    if (S.sim.active) { M.toast('هناك وحدة في الطريق بالفعل (محاكاة).'); return; }
    const free = S.units.filter(u => u.status === 'متاح');
    const unit = unitId ? free.find(u => u.id === unitId) : nearest(free, S.patient)[0];
    if (!unit) { M.toast('لا توجد وحدة متاحة (محاكاة).'); return; }
    const dest = nearest(emergencyDestinations(), S.patient)[0];
    if (!dest) { M.toast('لا توجد مستشفيات بإحداثيات لتحديد الوجهة.'); return; }
    unit.status = 'في الطريق إلى المريض';
    S.sim = { active: true, unitId: unit.id, phase: 'to_patient', dest, timer: null };
    startTimer();
    M.toast(`أُرسلت ${unit.name} (محاكاة).`);
    refresh();
  }

  function startTimer() {
    stopTimer();
    S.sim.timer = setInterval(tick, SIM_TICK_MS);
  }
  function stopTimer() {
    if (S.sim.timer) { clearInterval(S.sim.timer); S.sim.timer = null; }
  }

  function tick() {
    const u = S.units.find(x => x.id === S.sim.unitId);
    if (!u) { S.sim.active = false; stopTimer(); return; }
    const target = S.sim.phase === 'to_patient' ? patientPos() : S.sim.dest.pos;
    const d = km(u.pos, target) * 1000;
    if (d <= SIM_STEP_M) {
      u.pos = target.slice();
      if (S.sim.phase === 'to_patient') {
        S.sim.phase = 'to_hospital';
        u.status = `ينقل المريض إلى ${S.sim.dest.name}`;
        M.toast('وصلت الوحدة إلى المريض (محاكاة).');
      } else {
        u.status = 'وصلت إلى المستشفى';
        S.sim.active = false;
        stopTimer();
        M.toast('وصلت الوحدة إلى المستشفى (محاكاة).');
      }
    } else {
      const f = SIM_STEP_M / d;
      u.pos = [u.pos[0] + (target[0] - u.pos[0]) * f, u.pos[1] + (target[1] - u.pos[1]) * f];
    }
    drawUnits(); drawRoute(); updatePanels();
  }

  function requestBlood(id) {
    const src = bloodSources().find(b => b.id === id);
    if (!src) return;
    const t = new Date().toLocaleTimeString('ar-IQ', { hour: '2-digit', minute: '2-digit' });
    S.bloodLog.push(`${t} — طلب محاكاة إلى: ${src.name}`);
    M.toast('سُجّل طلب الدم التجريبي.');
    updatePanels();
  }

  /* ---------- دورة الحياة ---------- */
  function refresh() {
    if (!S.map) return;
    drawPatient(); drawUnits(); drawRoute(); applyLayerVisibility(); updatePanels();
  }

  function bindPage() {
    document.getElementById('mapLocate')?.addEventListener('click', () => M.requestLocation());
    document.getElementById('mapPlace')?.addEventListener('click', e => {
      S.mode = S.mode === 'place' ? 'view' : 'place';
      e.currentTarget.setAttribute('aria-pressed', String(S.mode === 'place'));
      e.currentTarget.classList.toggle('active', S.mode === 'place');
      document.getElementById('mapEl').classList.toggle('placing', S.mode === 'place');
      M.toast(S.mode === 'place' ? 'اضغط على الخريطة لتحديد موقع المريض.' : 'تم إيقاف تحديد الموقع.');
    });
    document.getElementById('mapDispatch')?.addEventListener('click', () => dispatch(null));
    document.getElementById('mapReset')?.addEventListener('click', () => {
      stopTimer();
      S.sim = { active: false, unitId: null, phase: null, dest: null, timer: null };
      S.units.forEach(u => { u.status = 'متاح'; u.pos = UNITS_DEMO.find(d => d.id === u.id).pos.slice(); });
      S.bloodLog = [];
      refresh(); M.toast('أُعيد ضبط المحاكاة.');
    });
    document.querySelectorAll('[data-layer]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.layer;
      S.visible[k] = !S.visible[k];
      b.classList.toggle('active', S.visible[k]);
      b.setAttribute('aria-pressed', String(S.visible[k]));
      applyLayerVisibility();
    }));
    document.getElementById('panelAmb')?.addEventListener('click', e => {
      const id = e.target.closest('[data-dispatch]')?.dataset.dispatch;
      if (id) dispatch(id);
    });
    document.getElementById('panelBlood')?.addEventListener('click', e => {
      const id = e.target.closest('[data-blood-req]')?.dataset.bloodReq;
      if (id) requestBlood(id);
    });
  }

  function teardown() {
    stopTimer();
    if (S.map) { S.map.remove(); S.map = null; }
    S.layers = {}; S.markers = {}; S.route = null;
  }

  function mount(active) {
    if (!active) { teardown(); return; }
    teardown();
    bindPage();
    const el = document.getElementById('mapEl');
    if (!el) return;
    if (typeof window.L === 'undefined') {
      el.innerHTML = '<div class="empty"><strong>تعذر تحميل مكتبة الخريطة (Leaflet).</strong>تأكد من وجود مجلد vendor/leaflet بجانب index.html.</div>';
      return;
    }
    // موقع GPS يتغلب على الافتراضي فقط إن لم يحدد المستخدم موقعًا يدويًا
    const loc = M.getLocation();
    if (loc && S.patient.source !== 'يدوي') S.patient = { lat: loc.lat, lng: loc.lng, source: 'GPS' };

    S.map = L.map(el, { zoomControl: true, attributionControl: true }).setView(patientPos(), 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
      referrerPolicy: 'strict-origin-when-cross-origin'
    }).addTo(S.map);
    ['hospitals', 'blood', 'amb', 'patient'].forEach(k => { S.layers[k] = L.layerGroup(); });
    drawHospitals(); drawBlood(); drawUnits(); drawPatient(); drawRoute();
    applyLayerVisibility();
    S.map.on('click', e => {
      if (S.mode !== 'place') return;
      S.patient = { lat: e.latlng.lat, lng: e.latlng.lng, source: 'يدوي' };
      S.mode = 'view';
      document.getElementById('mapPlace')?.setAttribute('aria-pressed', 'false');
      document.getElementById('mapPlace')?.classList.remove('active');
      el.classList.remove('placing');
      refresh();
    });
    if (S.sim.active) startTimer();
    updatePanels();
    setTimeout(() => S.map && S.map.invalidateSize(), 50);
  }

  window.MARFAQMap = { page, mount };
})();
