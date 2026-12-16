
(() => {
  'use strict';

  const SERVICE_FIELDS = [
    ['Emergency Department','قسم الطوارئ'],['ICU','العناية المركزة'],['Operating Rooms','غرف العمليات'],
    ['Anesthesia Services','خدمات التخدير'],['Internal Medicine','الباطنية'],['General Surgery','الجراحة العامة'],
    ['Obstetrics & Gynecology','النسائية والتوليد'],['Pediatrics','الأطفال'],['Cardiology','القلب'],
    ['Laboratory','المختبر'],['Blood Transfusion/Blood Bank','نقل الدم / مصرف الدم'],['Pharmacy','الصيدلية']
  ];

  const state = {
    db: null,
    route: 'home',
    userLatitude: null,
    userLongitude: null,
    locationStatus: 'unknown',
    search: '',
    filters: { governorate:'', city:'', type:'', emergency:'' },
    favorites: loadFavorites(),
    lastError: ''
  };

  const $ = (sel, root=document) => root.querySelector(sel);
  const $$ = (sel, root=document) => [...root.querySelectorAll(sel)];

  const icons = {
    home:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="m3 10 9-7 9 7"/><path d="M5 9v11h14V9"/><path d="M9 20v-6h6v6"/></svg>',
    search:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>',
    location:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 21s7-6.1 7-12A7 7 0 0 0 5 9c0 5.9 7 12 7 12Z"/><circle cx="12" cy="9" r="2.2"/></svg>',
    emergency:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3v18M3 12h18"/></svg>',
    more:'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>',
    arrow:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m15 18-6-6 6-6"/></svg>',
    phone:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M22 16.9v3a2 2 0 0 1-2.2 2A19.7 19.7 0 0 1 3.1 5.2 2 2 0 0 1 5 3h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.8 2.8a2 2 0 0 1-.4 2.1L9.1 10.9a16 16 0 0 0 4 4l1.3-1.3a2 2 0 0 1 2.1-.4c.9.4 1.8.7 2.8.8A2 2 0 0 1 22 16.9Z"/></svg>',
    directions:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M12 3 3 12l9 9 9-9-9-9Z"/><path d="M8.5 12h7"/><path d="m13 9 3 3-3 3"/></svg>',
    heart:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M20.8 8.8c0 5-8.8 10.2-8.8 10.2S3.2 13.8 3.2 8.8A4.8 4.8 0 0 1 12 6a4.8 4.8 0 0 1 8.8 2.8Z"/></svg>',
    check:'<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m5 12 4 4L19 6"/></svg>',
    close:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    share:'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.7 13.5 6.6 4M15.3 6.5 8.7 10.5"/></svg>',
    info:'<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 8h.01"/></svg>'
  };

  function loadFavorites(){
    try { return new Set(JSON.parse(localStorage.getItem('marfaq_favorites') || '[]')); }
    catch { return new Set(); }
  }
  function saveFavorites(){
    try { localStorage.setItem('marfaq_favorites', JSON.stringify([...state.favorites])); } catch {}
  }
  function escapeHtml(value=''){
    return String(value).replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
  }
  function isValidCoordinate(v){ return typeof v === 'number' && Number.isFinite(v); }
  function hasCoordinates(item){
    return isValidCoordinate(item?.Latitude) && isValidCoordinate(item?.Longitude)
      && item.Latitude >= -90 && item.Latitude <= 90 && item.Longitude >= -180 && item.Longitude <= 180;
  }
  function toRadians(n){ return n * Math.PI / 180; }
  function calculateDistance(lat1,lon1,lat2,lon2){
    if (![lat1,lon1,lat2,lon2].every(Number.isFinite)) return null;
    const R=6371, dLat=toRadians(lat2-lat1), dLon=toRadians(lon2-lon1);
    const a=Math.sin(dLat/2)**2 + Math.cos(toRadians(lat1))*Math.cos(toRadians(lat2))*Math.sin(dLon/2)**2;
    return R * 2 * Math.atan2(Math.sqrt(a),Math.sqrt(1-a));
  }
  function itemDistance(item){
    if (state.locationStatus !== 'granted' || !hasCoordinates(item)) return null;
    return calculateDistance(state.userLatitude,state.userLongitude,item.Latitude,item.Longitude);
  }
  function fmtDistance(d){
    if (d == null) return 'الموقع الجغرافي غير متوفر';
    if (d < 1) return `${Math.max(.1,Math.round(d*10)/10)} كم`;
    return `${Math.round(d*10)/10} كم`;
  }
  function typeLabel(type){
    return type || 'نوع غير محدد';
  }
  function verificationBadge(status){
    const s=status||'';
    if (s==='Verified') return '<span class="badge verified">متحقق</span>';
    if (s==='Pending Verification') return '<span class="badge pending">قيد التحقق</span>';
    if (s==='Needs Review') return '<span class="badge review">يحتاج مراجعة</span>';
    if (s==='Not Verified') return '<span class="badge missing">غير متحقق</span>';
    return '<span class="badge missing">حالة التحقق غير محددة</span>';
  }
  function emergencyBadge(h){
    if (h['Emergency Department']==='YES') return '<span class="badge emergency">طوارئ متوفرة حسب البيانات</span>';
    if (h['Emergency Department']==='NO') return '<span class="badge">لا توجد بيانات طوارئ</span>';
    return '';
  }
  function demoBadge(h){ return h && h['Is Demo'] ? '<span class="badge demo" title="سجل وهمي لأغراض العرض">بيانات تجريبية</span>' : ''; }
  function displayName(h){ return h['Hospital Name'] || h['Hospital Name (English)'] || 'اسم المستشفى غير متوفر'; }
  function displayEnglish(h){
    const ar=h['Hospital Name']; const en=h['Hospital Name (English)'];
    if (!en || en===ar) return '';
    return en;
  }

  async function loadDatabase(){
    showLoading();
    try{
      const response = await fetch('./data/database.json', {cache:'no-store'});
      if(!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      validateDatabase(data);
      state.db=data;
      state.lastError='';
    }catch(err){
      console.error('MARFAQ database load failed:', err);
      state.lastError='تعذر تحميل بيانات المستشفيات.';
      state.db=null;
    }
    render();
  }

  function validateDatabase(data){
    if (!data || !Array.isArray(data.hospitals) || !Array.isArray(data.facilities)) throw new Error('Invalid database shape');
  }

  function showLoading(){
    document.getElementById('app').innerHTML = `
      <header class="topbar"><div class="topbar-inner"><div class="brand"><div class="brand-mark">م</div><div class="brand-text"><div class="brand-ar">مَرفَق</div><div class="brand-en">MARFAQ</div></div></div></div></header>
      <main class="container"><section class="hero"><div class="skeleton" style="height:14px;width:120px"></div><div class="skeleton" style="height:56px;width:72%;margin-top:16px"></div><div class="skeleton" style="height:18px;width:86%;margin-top:14px"></div></section></main>`;
  }

  function routeFromHash(){
    const raw=(location.hash||'#home').replace(/^#/,'');
    if(raw.startsWith('hospital/')) return {name:'hospital',id:decodeURIComponent(raw.slice(9))};
    const allowed=['home','search','nearest','map','emergency','more','favorites'];
    return {name: allowed.includes(raw) ? raw : 'home'};
  }
  function navigate(route){ location.hash=route.startsWith('#')?route:`#${route}`; }
  window.addEventListener('hashchange',render);

  function render(){
    const app=document.getElementById('app');
    const r=routeFromHash(); state.route=r.name;
    if(!state.db){
      app.innerHTML = layout(`<div class="error-card"><strong>${escapeHtml(state.lastError||'تعذر تحميل بيانات مَرفَق.')}</strong><div>يمكنك إعادة المحاولة، أو فتح المشروع عبر خادم محلي/صفحة GitHub Pages بدل فتحه مباشرة من <code>file://</code>.</div><button class="btn btn-primary" id="retryData">إعادة المحاولة</button></div>`,'home');
      $('#retryData')?.addEventListener('click',loadDatabase); return;
    }
    let content='';
    if(r.name==='home') content=homePage();
    else if(r.name==='search') content=searchPage();
    else if(r.name==='nearest') content=nearestPage();
    else if(r.name==='map') content=window.MARFAQMap?.page() || '';
    else if(r.name==='emergency') content=emergencyPage();
    else if(r.name==='favorites') content=favoritesPage();
    else if(r.name==='more') content=morePage();
    else if(r.name==='hospital') content=hospitalPage(r.id);
    app.innerHTML=layout(content,r.name);
    bindEvents();
    window.MARFAQMap?.mount(r.name==='map');
  }

  function layout(content,active){
    return `
      <header class="topbar"><div class="topbar-inner">
        <button class="brand" data-route="home" aria-label="العودة إلى الصفحة الرئيسية"><div class="brand-mark">م</div><div class="brand-text"><div class="brand-ar">مَرفَق</div><div class="brand-en">MARFAQ</div></div></button>
        <nav class="desktop-nav" aria-label="التنقل الرئيسي">${[['home','الرئيسية'],['search','البحث'],['map','الخريطة'],['emergency','الطوارئ'],['more','المزيد']].map(([id,l])=>`<button class="${active===id?'active':''}" data-route="${id}">${l}</button>`).join('')}</nav>
        <div class="top-actions">
          <button class="icon-btn" data-route="search" aria-label="البحث">${icons.search}</button>
          <button class="icon-btn" id="topLocation" aria-label="تحديد موقعي">${icons.location}</button>
        </div>
      </div></header>
      <main class="container">${content}</main>
      <div class="footer">مَرفَق — نموذج واجهة أمامية. ${escapeHtml(state.db?.meta?.dataStatusArabic||'بيانات تجريبية')}</div>
      ${bottomNav(active)}
      <div id="modalRoot"></div><div id="toastRoot"></div>
    `;
  }

  function bottomNav(active){
    const items=[['home','الرئيسية','home'],['search','البحث','search'],['map','الخريطة','location'],['emergency','الطوارئ','emergency'],['more','المزيد','more']];
    return `<nav class="bottom-nav" aria-label="التنقل الرئيسي">${items.map(([id,label,icon])=>`<button class="nav-item ${active===id?'active':''}" data-route="${id}" aria-label="${label}">${icons[icon]}<span>${label}</span></button>`).join('')}</nav>`;
  }

  function homePage(){
    const hospitals = sortedHospitals(state.db.hospitals).slice(0,6);
    const hasLocation=state.locationStatus==='granted';
    return `
      <section class="page">
        <section class="hero">
          <div class="eyebrow">مَرفَق <span>•</span> Iraq Hospital & Healthcare Facilities</div>
          <h1>اعثر على المستشفى المناسب بالقرب منك.</h1>
          <p>مَرفَق يساعدك على اكتشاف المستشفيات والمرافق الصحية المرتبطة بها، ومعرفة معلوماتها الأساسية والوصول إليها، دون عرض خريطة داخل المنصة.</p>
          <div class="hero-actions">
            <button class="btn btn-primary" id="locateHero">${icons.location} ${hasLocation?'تحديث موقعي':'تحديد موقعي'}</button>
            <button class="btn btn-danger" data-route="emergency">${icons.emergency} طوارئ</button>
            <button class="btn btn-secondary" data-route="search">${icons.search} البحث عن مستشفى</button>
          </div>
          <div class="status-strip"><span class="pill"><span class="pill-dot ${hasLocation?'good':''}"></span>${hasLocation?'تم تحديد موقعك':'الموقع غير محدد'}</span><span class="pill">${icons.info} بيانات مجمعة — غير موثقة من مَرفَق</span></div>
          <div class="data-summary">
            <div class="summary-box"><strong>${state.db.hospitals.length}</strong><span>سجلات مستشفيات</span></div>
            <div class="summary-box"><strong>${new Set(state.db.hospitals.map(h=>h.Governorate).filter(Boolean)).size}</strong><span>محافظات في الملف</span></div>
            <div class="summary-box"><strong>${state.db.facilities.length}</strong><span>مرافق مرتبطة مدخلة</span></div>
          </div>
        </section>

        <section class="section"><div class="section-head"><div><h2>${hasLocation?'الأقرب إليك':'المستشفيات القريبة منك'}</h2><p>${hasLocation?'مرتبة حسب المسافة الجغرافية التقريبية.':'فعّل تحديد الموقع لفرز السجلات ذات الإحداثيات حسب قربها منك.'}</p></div><button class="link" data-route="nearest">عرض الكل ${icons.arrow}</button></div>
          ${hospitals.length?`<div class="grid">${hospitals.map(hospitalCard).join('')}</div>`:emptyState('لا توجد سجلات مستشفيات لعرضها.','إعادة المحاولة',null)}</section>

        <section class="section"><div class="location-card"><div class="location-copy"><div class="location-icon">${icons.location}</div><div><strong>${hasLocation?'موقعك الجغرافي مفعّل':'استخدم موقعك لاكتشاف الأقرب'}</strong><span>${hasLocation?'المسافات تقريبية وبخط مستقيم وليست مسافات قيادة.':'لا نعرض خريطة؛ نستخدم الإحداثيات فقط لحساب المسافة.'}</span></div></div><button class="btn ${hasLocation?'btn-secondary':'btn-primary'}" id="locateBottom">${hasLocation?'تحديث الموقع':'تحديد موقعي'}</button></div></section>

        <section class="section"><div class="notice"><strong>تنبيه البيانات:</strong> ${escapeHtml(state.db.meta.disclaimer||'بيانات هذه النسخة تجريبية ولا تمثل معلومات تشغيلية أو توفرًا فعليًا للخدمات.')}</div></section>
      </section>`;
  }

  function searchPage(){
    const results=applyFilters(state.db.hospitals);
    const govs=[...new Set(state.db.hospitals.map(h=>h.Governorate).filter(Boolean))].sort();
    const cities=[...new Set(state.db.hospitals.map(h=>h.City).filter(Boolean))].sort();
    const types=[...new Set(state.db.hospitals.map(h=>h.Type).filter(Boolean))].sort();
    return `<section class="page">
      <div class="back-row"><div><h1 style="margin:0;color:var(--navy);font-size:28px">البحث</h1><div class="source-note">ابحث في أسماء المستشفيات، المناطق، المدن والمحافظات والأنواع.</div></div><button class="btn btn-secondary" data-route="home">الرئيسية</button></div>
      <div class="search-shell"><span style="padding-inline:7px;color:#81909d">${icons.search}</span><input id="searchInput" aria-label="ابحث عن مستشفى أو منطقة" placeholder="ابحث عن مستشفى أو مرفق صحي" value="${escapeHtml(state.search)}"><button class="btn btn-secondary" id="clearSearch">مسح</button></div>
      <div class="filters">
        <div class="field"><label for="govFilter">المحافظة</label><select id="govFilter"><option value="">كل المحافظات</option>${govs.map(v=>`<option ${state.filters.governorate===v?'selected':''}>${escapeHtml(v)}</option>`).join('')}</select></div>
        <div class="field"><label for="cityFilter">المدينة</label><select id="cityFilter"><option value="">كل المدن</option>${cities.map(v=>`<option ${state.filters.city===v?'selected':''}>${escapeHtml(v)}</option>`).join('')}</select></div>
        <div class="field"><label for="typeFilter">النوع</label><select id="typeFilter"><option value="">كل الأنواع</option>${types.map(v=>`<option ${state.filters.type===v?'selected':''}>${escapeHtml(v)}</option>`).join('')}</select></div>
        <div class="field"><label for="emergencyFilter">الطوارئ</label><select id="emergencyFilter"><option value="">كل الحالات</option><option value="YES" ${state.filters.emergency==='YES'?'selected':''}>يوجد طوارئ حسب البيانات</option><option value="NO" ${state.filters.emergency==='NO'?'selected':''}>لا</option><option value="UNKNOWN" ${state.filters.emergency==='UNKNOWN'?'selected':''}>غير محدد</option></select></div>
      </div>
      <section class="section"><div class="section-head"><div><h2>النتائج</h2><p>${results.length} سجل</p></div><button class="btn btn-secondary" id="searchLocation">${icons.location} ${state.locationStatus==='granted'?'تحديث الموقع':'تحديد موقعي'}</button></div>${results.length?`<div class="grid">${sortedHospitals(results).map(hospitalCard).join('')}</div>`:emptyState('لم نجد مستشفيات مطابقة للبحث أو الفلاتر.','مسح الفلاتر','clearFilters')}</section>
    </section>`;
  }

  function nearestPage(){
    const valid=state.db.hospitals.filter(hasCoordinates);
    if(state.locationStatus!=='granted') return `<section class="page"><div class="back-row"><div><h1 style="margin:0;color:var(--navy);font-size:28px">الأقرب إليك</h1><div class="source-note">يعتمد الترتيب على إحداثيات المستشفى وموقع جهازك.</div></div></div><div class="location-card"><div class="location-copy"><div class="location-icon">${icons.location}</div><div><strong>تفعيل الموقع</strong><span>حتى نحسب المسافات التقريبية للمستشفيات التي لديها إحداثيات.</span></div></div><button class="btn btn-primary" id="nearestLocation">تحديد موقعي</button></div><section class="section">${emptyState(valid.length?'تم العثور على سجلات بإحداثيات، لكن موقعك غير محدد بعد.':'لا توجد إحداثيات مسجلة للمستشفيات في ملف الجمع الحالي.','تحديد موقعي','nearestLocation')}</section></section>`;
    const nearby=state.db.hospitals.filter(h=>itemDistance(h)!=null).sort((a,b)=>itemDistance(a)-itemDistance(b));
    return `<section class="page"><div class="back-row"><div><h1 style="margin:0;color:var(--navy);font-size:28px">الأقرب إليك</h1><div class="source-note">المسافة تقريبية بخط مستقيم وليست مسافة قيادة.</div></div><button class="btn btn-secondary" id="nearestLocation">تحديث الموقع</button></div>${nearby.length?`<div class="grid">${nearby.map(hospitalCard).join('')}</div>`:emptyState('لا توجد مستشفيات بإحداثيات صالحة لحساب المسافة.','تحديث الموقع','nearestLocation')}</section>`;
  }

  function emergencyPage(){
    let emergency=state.db.hospitals.filter(h=>h['Emergency Department']==='YES');
    if(state.locationStatus==='granted') emergency=emergency.filter(h=>itemDistance(h)!=null).sort((a,b)=>itemDistance(a)-itemDistance(b));
    return `<section class="page"><div class="emergency-shell"><div class="eyebrow" style="color:var(--red)">${icons.emergency} Emergency</div><h2>الوصول السريع للطوارئ</h2><p>${escapeHtml(state.db.meta.emergencyDisclaimer||'المعلومات لأغراض الإرشاد والوصول فقط ولا تضمن القبول أو توفر السعة أو الخدمات الفعلية.')}</p></div><section class="section"><div class="section-head"><div><h2>المستشفيات ذات قسم الطوارئ</h2><p>حسب الحقول التي تحتوي على YES في قاعدة البيانات الحالية.</p></div><button class="btn btn-secondary" id="emergencyLocation">${icons.location} ${state.locationStatus==='granted'?'تحديث الموقع':'تحديد موقعي'}</button></div>${emergency.length?`<div class="grid">${emergency.map((h,i)=>hospitalCard(h,{rank:i+1})).join('')}</div>`:emptyState('لا توجد سجلات حالتها الطوارئ = YES في البيانات الحالية.','فتح البحث','search')}</section></section>`;
  }

  function favoritesPage(){
    const fav=state.db.hospitals.filter(h=>state.favorites.has(h['Hospital ID']));
    return `<section class="page"><div class="back-row"><div><h1 style="margin:0;color:var(--navy);font-size:28px">المفضلة</h1><div class="source-note">محفوظة محليًا على هذا الجهاز فقط.</div></div><button class="btn btn-secondary" data-route="search">إضافة مستشفى</button></div>${fav.length?`<div class="grid">${sortedHospitals(fav).map(hospitalCard).join('')}</div>`:emptyState('لم تضف أي مستشفى إلى المفضلة بعد.','الانتقال إلى البحث','search')}</section>`;
  }

  function morePage(){
    return `<section class="page"><div class="back-row"><div><h1 style="margin:0;color:var(--navy);font-size:28px">المزيد</h1><div class="source-note">معلومات المنتج والثقة واستخدام البيانات.</div></div></div><div class="more-grid">
      <article class="panel more-card"><h3>عن مَرفَق</h3><p>مَرفَق منصة تركز على الوصول إلى معلومات المستشفيات والمرافق الصحية في العراق بطريقة منظمة وسهلة.</p><div class="notice">هذه النسخة نموذج أولي وتستخدم بيانات مجمعة من ملف البحث الحالي.</div></article>
      <article class="panel more-card"><h3>الثقة والتحقق</h3><p>حالة التحقق توضّح حالة مراجعة المعلومات في قاعدة بيانات مَرفَق، ولا تعني ضمان توفر الخدمة أو القبول. الحقول غير المذكورة في المصدر تظل فارغة.</p></article>
      <article class="panel more-card"><h3>المفضلة</h3><p>يمكنك حفظ المستشفيات محليًا دون إنشاء حساب.</p><button class="btn btn-secondary" data-route="favorites">فتح المفضلة</button></article>
      <article class="panel more-card"><h3>منصة مصرف الدم (نموذج تجريبي)</h3><p>نموذج تجريبي لتنسيق طلبات الدم بين المواطن والكادر الصحي والمصرف. جميع البيانات فيه وهمية ولا تُستخدم لاتخاذ قرار طبي.</p><a class="btn btn-secondary" href="./blood/index.html">فتح نموذج مصرف الدم</a></article>
    </div><section class="section"><div class="panel"><h3>بيانات الملف الحالي</h3><p class="source-note">${escapeHtml(state.db.meta.sourceNote||'')}</p><div class="data-summary"><div class="summary-box"><strong>${state.db.hospitals.length}</strong><span>مستشفى</span></div><div class="summary-box"><strong>${state.db.facilities.length}</strong><span>مرفق مرتبط</span></div><div class="summary-box"><strong>${new Set(state.db.hospitals.map(h=>h.Governorate).filter(Boolean)).size}</strong><span>محافظات</span></div></div></div></section></section>`;
  }

  function hospitalPage(id){
    const h=state.db.hospitals.find(x=>x['Hospital ID']===id);
    if(!h) return `<section class="page">${emptyState('لم يتم العثور على سجل المستشفى.','العودة إلى البحث','search')}</section>`;
    const related=state.db.facilities.filter(f=>sameRegion(f,h)).sort((a,b)=>distanceBetweenFacilities(a,h)-distanceBetweenFacilities(b,h));
    return `<section class="page"><div class="back-row"><button class="btn btn-secondary" data-back>${icons.arrow} رجوع</button><button class="fav-btn ${state.favorites.has(h['Hospital ID'])?'active':''}" data-favorite="${escapeHtml(h['Hospital ID'])}" aria-label="إضافة إلى المفضلة">${icons.heart}</button></div>
      <section class="panel"><div class="profile-hero"><div><h1 class="profile-title">${escapeHtml(displayName(h))}</h1>${displayEnglish(h)?`<div class="profile-en">${escapeHtml(displayEnglish(h))}</div>`:''}<div class="badge-row"><span class="badge">${escapeHtml(typeLabel(h.Type))}</span><span class="badge">${escapeHtml(h.Governorate||'محافظة غير محددة')}</span>${emergencyBadge(h)}${demoBadge(h)}${verificationBadge(h['Verification Status'])}</div></div><div class="profile-actions"><button class="btn btn-primary" data-directions="${escapeHtml(h['Hospital ID'])}">${icons.directions} الاتجاهات</button><button class="btn btn-secondary" data-share="${escapeHtml(h['Hospital ID'])}">${icons.share} مشاركة</button><button class="btn btn-secondary" ${h.Phone?'data-call="'+escapeHtml(h['Hospital ID'])+'"':'disabled'}>${icons.phone} ${h.Phone?'اتصال':'رقم الهاتف غير متوفر'}</button></div></div><div class="meta-list" style="margin-top:20px">${profileMeta('المدينة',h.City)}${profileMeta('المنطقة',h.Area)}${profileMeta('العنوان',h.Address||'غير متوفر في البيانات')} ${profileMeta('رقم الهاتف',h.Phone||'غير متوفر في البيانات')} ${profileMeta('المسافة التقريبية',fmtDistance(itemDistance(h)))}</div></section>
      <section class="section"><div class="panel"><div class="section-head"><h3>الأقسام والخدمات</h3><span class="source-note">${SERVICE_FIELDS.filter(([k])=>h[k]==='YES').length} من ${SERVICE_FIELDS.length} متوفرة · ${SERVICE_FIELDS.filter(([k])=>!h[k]).length} غير محددة</span></div><div class="service-grid">${SERVICE_FIELDS.map(([key,label])=>serviceItem(h,key,label)).join('')}</div></div></section>
      <section class="section two-col"><div class="panel"><h3>الطوارئ</h3><div class="notice" style="margin-top:14px"><strong>${h['Emergency Department']==='YES'?'YES':h['Emergency Department']==='NO'?'NO':'غير محدد'}</strong><br>الحالة مبنية فقط على القيمة الموجودة في قاعدة البيانات الحالية.</div></div><div class="panel"><h3>الثقة والمعلومات</h3><div class="meta-list">${profileMeta('حالة التحقق',h['Verification Status']||'غير محددة')} ${profileMeta('آخر تحديث',h['Last Updated']||'غير متوفر')} </div></div></section>
      <section class="section"><div class="panel"><div class="section-head"><div><h3>المرافق الصحية القريبة</h3><p>تظهر هنا المرافق المرتبطة بهذا المستشفى عند توفرها في قاعدة البيانات.</p></div></div>${related.length?`<div class="facility-list">${related.map(facilityCard).join('')}</div>`:emptyState('لا توجد مرافق مرتبطة بهذا السجل في قاعدة البيانات الحالية.',null,null)}</div></section>
      <section class="section"><div class="panel"><h3>الإبلاغ عن معلومات غير صحيحة</h3><p class="source-note">لأن هذه النسخة Frontend-only ولا تحتوي نظام إرسال، سيفتح الزر نموذجًا محليًا يوضح معرّف السجل لتقديمه لاحقًا للجهة المشرفة على البيانات.</p><button class="btn btn-secondary" data-report="${escapeHtml(h['Hospital ID'])}">الإبلاغ عن هذا السجل</button></div></section>
    </section>`;
  }

  function profileMeta(label,value){ return `<div class="meta-line"><strong style="min-width:92px;color:var(--navy)">${escapeHtml(label)}</strong><span>${escapeHtml(value)}</span></div>`; }
  function serviceItem(h,key,label){
    const value=h[key] || '';
    const cls=value==='YES'?'yes':value==='NO'?'no':'unknown';
    const stateText=value==='YES'?'نعم':value==='NO'?'لا':'غير محدد';
    return `<div class="service ${cls}"><strong>${escapeHtml(label)}</strong><span class="service-state">${stateText}</span></div>`;
  }
  function hospitalCard(h,options={}){
    const fav=state.favorites.has(h['Hospital ID']);
    const d=itemDistance(h);
    const name=displayName(h), en=displayEnglish(h);
    return `<article class="hospital-card card-relative"><div class="card-top"><div style="min-width:0"><div class="ranking-row">${options.rank?`<span class="rank">${options.rank}</span>`:''}<div><div class="hospital-name">${escapeHtml(name)}</div>${en?`<div class="hospital-en">${escapeHtml(en)}</div>`:''}</div></div><div class="badge-row"><span class="badge">${escapeHtml(typeLabel(h.Type))}</span>${emergencyBadge(h)}${demoBadge(h)}${verificationBadge(h['Verification Status'])}</div></div><button class="fav-btn ${fav?'active':''}" data-favorite="${escapeHtml(h['Hospital ID'])}" aria-label="${fav?'إزالة من المفضلة':'إضافة إلى المفضلة'}">${icons.heart}</button></div><div class="meta-list"><div class="meta-line">${icons.location}<span>${escapeHtml(h.Governorate||'')} ${h.City?`• ${escapeHtml(h.City)}`:''}</span></div><div class="meta-line">${icons.info}<span>${escapeHtml(h.Area||'المنطقة غير متوفرة')}</span></div><div class="meta-line">${icons.location}<span>${fmtDistance(d)}</span></div></div><div class="spacer"></div><div class="card-actions"><button class="btn btn-secondary" data-hospital="${escapeHtml(h['Hospital ID'])}">عرض المعلومات</button><button class="btn btn-primary" data-directions="${escapeHtml(h['Hospital ID'])}">${icons.directions} الاتجاهات</button></div></article>`;
  }
  function facilityCard(f){ return `<div class="facility-card"><div><strong>${escapeHtml(f['Facility Name']||'مرفق غير مسمى')}</strong> ${demoBadge(f)}<div class="small">${escapeHtml(f.Type||'نوع غير محدد')} • ${escapeHtml(f.Area||'منطقة غير محددة')}</div><div class="small">${fmtDistanceFromFacility(f)}</div></div><button class="btn btn-secondary" data-facility-directions="${escapeHtml(f['Facility ID'])}">${icons.directions} الاتجاهات</button></div>`; }
  function fmtDistanceFromFacility(f){ return hasCoordinates(f)?'إحداثيات متوفرة':'الموقع الجغرافي غير متوفر'; }
  function emptyState(title,action,id){ const routes=['home','search','nearest','emergency','more','favorites']; const attr=id ? (routes.includes(id)?`data-route="${escapeHtml(id)}"`:`id="${escapeHtml(id)}"`) : ''; return `<div class="empty"><strong>${escapeHtml(title)}</strong>${action?`<button class="btn btn-secondary" ${attr}>${escapeHtml(action)}</button>`:''}</div>`; }

  function sortedHospitals(list){
    const copy=[...list];
    if(state.locationStatus==='granted'){
      return copy.sort((a,b)=>{
        const da=itemDistance(a), db=itemDistance(b);
        if(da==null && db==null) return 0;
        if(da==null) return 1;
        if(db==null) return -1;
        return da-db;
      });
    }
    return copy;
  }
  function applyFilters(list){
    const q=state.search.trim().toLowerCase();
    return list.filter(h=>{
      const hay=[h['Hospital Name'],h['Hospital Name (English)'],h.Area,h.City,h.Governorate,h.Type].filter(Boolean).join(' ').toLowerCase();
      const qok=!q||hay.includes(q);
      const gok=!state.filters.governorate||h.Governorate===state.filters.governorate;
      const cok=!state.filters.city||h.City===state.filters.city;
      const tok=!state.filters.type||h.Type===state.filters.type;
      const e=state.filters.emergency;
      const eok=!e||(e==='UNKNOWN'?!['YES','NO'].includes(h['Emergency Department']):h['Emergency Department']===e);
      return qok&&gok&&cok&&tok&&eok;
    });
  }
  function sameRegion(a,h){
    return a.Governorate===h.Governorate && (!h.City || !a.City || a.City===h.City);
  }
  function distanceBetweenFacilities(a,b){
    if(hasCoordinates(a)&&hasCoordinates(b)) return calculateDistance(a.Latitude,a.Longitude,b.Latitude,b.Longitude)||Infinity;
    return Infinity;
  }

  function bindEvents(){
    $$('[data-route]').forEach(el=>el.addEventListener('click',()=>navigate(el.dataset.route)));
    $$('[data-hospital]').forEach(el=>el.addEventListener('click',()=>navigate(`hospital/${encodeURIComponent(el.dataset.hospital)}`)));
    $$('[data-favorite]').forEach(el=>el.addEventListener('click',()=>toggleFavorite(el.dataset.favorite)));
    $$('[data-directions]').forEach(el=>el.addEventListener('click',()=>openDirections(el.dataset.directions)));
    $$('[data-share]').forEach(el=>el.addEventListener('click',()=>shareHospital(el.dataset.share)));
    $$('[data-call]').forEach(el=>el.addEventListener('click',()=>callHospital(el.dataset.call)));
    $$('[data-report]').forEach(el=>el.addEventListener('click',()=>reportHospital(el.dataset.report)));
    $$('[data-facility-directions]').forEach(el=>el.addEventListener('click',()=>openFacilityDirections(el.dataset.facilityDirections)));
    $('[data-back]')?.addEventListener('click',()=>history.back());
    $('#locateHero')?.addEventListener('click',requestLocation);
    $('#locateBottom')?.addEventListener('click',requestLocation);
    $('#searchLocation')?.addEventListener('click',requestLocation);
    $('#nearestLocation')?.addEventListener('click',requestLocation);
    $('#emergencyLocation')?.addEventListener('click',requestLocation);
    $('#topLocation')?.addEventListener('click',requestLocation);
    $('#clearSearch')?.addEventListener('click',()=>{ state.search=''; render(); });
    $('#clearFilters')?.addEventListener('click',()=>{ state.search=''; state.filters={governorate:'',city:'',type:'',emergency:''}; render(); });
    $('#searchInput')?.addEventListener('input',e=>{ state.search=e.target.value; renderSearchKeepFocus(); });
    $('#govFilter')?.addEventListener('change',e=>{state.filters.governorate=e.target.value;render();});
    $('#cityFilter')?.addEventListener('change',e=>{state.filters.city=e.target.value;render();});
    $('#typeFilter')?.addEventListener('change',e=>{state.filters.type=e.target.value;render();});
    $('#emergencyFilter')?.addEventListener('change',e=>{state.filters.emergency=e.target.value;render();});
  }

  function renderSearchKeepFocus(){
    const pos=$('#searchInput')?.selectionStart; render(); const input=$('#searchInput');
    if(input){input.focus(); input.setSelectionRange(pos ?? input.value.length,pos ?? input.value.length);}
  }
  function toggleFavorite(id){
    if(state.favorites.has(id)) state.favorites.delete(id); else state.favorites.add(id);
    saveFavorites(); toast(state.favorites.has(id)?'تمت إضافة المستشفى إلى المفضلة':'تمت إزالة المستشفى من المفضلة'); render();
  }
  function getHospital(id){ return state.db.hospitals.find(h=>h['Hospital ID']===id); }
  function openDirections(id){
    const h=getHospital(id); if(!h) return;
    if(h['Maps Link']){ window.open(h['Maps Link'],'_blank','noopener,noreferrer'); return; }
    if(hasCoordinates(h)){
      const url=`https://www.google.com/maps/dir/?api=1&destination=${h.Latitude},${h.Longitude}`;
      window.open(url,'_blank','noopener,noreferrer'); return;
    }
    modal('الاتجاهات',`لا يوجد رابط Google Maps ولا إحداثيات لهذا السجل في قاعدة البيانات الحالية.`);
  }
  function openFacilityDirections(id){
    const f=state.db.facilities.find(x=>x['Facility ID']===id); if(!f) return;
    if(f['Maps Link']) window.open(f['Maps Link'],'_blank','noopener,noreferrer');
    else if(hasCoordinates(f)) window.open(`https://www.google.com/maps/dir/?api=1&destination=${f.Latitude},${f.Longitude}`,'_blank','noopener,noreferrer');
    else modal('الاتجاهات','لا توجد معلومات موقع كافية لهذا المرفق.');
  }
  function callHospital(id){
    const h=getHospital(id); if(h?.Phone) window.location.href=`tel:${h.Phone.split(',')[0].trim().replace(/[^0-9+]/g,'')}`;
    else modal('رقم الهاتف','رقم الهاتف غير متوفر في البيانات.');
  }
  async function shareHospital(id){
    const h=getHospital(id); if(!h) return;
    const url=location.href;
    const text=`${displayName(h)} — مَرفَق`;
    try{
      if(navigator.share){ await navigator.share({title:text,text, url}); }
      else { await navigator.clipboard.writeText(url); toast('تم نسخ الرابط'); }
    }catch(err){
      if(err?.name!=='AbortError'){
        try{ await navigator.clipboard.writeText(url); toast('تم نسخ الرابط'); }
        catch{ modal('مشاركة الرابط','تعذر استخدام المشاركة أو الحافظة في هذا المتصفح. يمكنك نسخ رابط الصفحة من شريط العنوان.'); }
      }
    }
  }
  function reportHospital(id){
    const h=getHospital(id); if(!h) return;
    modal('الإبلاغ عن معلومات غير صحيحة',`معرّف السجل: <strong>${escapeHtml(id)}</strong><p>هذه النسخة لا تحتوي backend أو نظام إرسال. استخدم هذا المعرّف عند مراجعة البيانات أو إرسال التصحيح إلى الجهة المشرفة على قاعدة بيانات MARFAQ.</p>`);
  }
  function requestLocation(){
    if(!('geolocation' in navigator)){
      state.locationStatus='unsupported'; toast('تعذر تحديد موقعك حاليًا.'); render(); return;
    }
    state.locationStatus='loading'; render();
    navigator.geolocation.getCurrentPosition(
      pos=>{ state.userLatitude=pos.coords.latitude; state.userLongitude=pos.coords.longitude; state.locationStatus='granted'; toast('تم تحديد موقعك'); render(); },
      err=>{ state.userLatitude=null; state.userLongitude=null; state.locationStatus=err?.code===1?'denied':err?.code===3?'timeout':'error'; toast(err?.code===1?'لم يتم السماح بالوصول إلى موقعك.':'تعذر تحديد موقعك حاليًا.'); render(); },
      {enableHighAccuracy:false,timeout:10000,maximumAge:300000}
    );
  }
  function modal(title,body){
    const root=document.getElementById('modalRoot'); if(!root) return;
    root.innerHTML=`<div class="modal-backdrop" id="modalBackdrop"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle"><div class="modal-head"><h3 id="modalTitle">${escapeHtml(title)}</h3><button class="icon-btn" id="closeModal" aria-label="إغلاق">${icons.close}</button></div><div>${body}</div><div style="display:flex;justify-content:flex-start;margin-top:14px"><button class="btn btn-secondary" id="closeModal2">إغلاق</button></div></div></div>`;
    $('#closeModal')?.addEventListener('click',closeModal); $('#closeModal2')?.addEventListener('click',closeModal); $('#modalBackdrop')?.addEventListener('click',e=>{if(e.target.id==='modalBackdrop')closeModal();});
  }
  function closeModal(){ const r=document.getElementById('modalRoot'); if(r) r.innerHTML=''; }
  function toast(message){
    const root=document.getElementById('toastRoot'); if(!root) return;
    root.innerHTML=`<div class="toast">${escapeHtml(message)}</div>`; setTimeout(()=>{root.innerHTML='';},2400);
  }

  window.MARFAQ = {
    getDb: () => state.db,
    getLocation: () => state.locationStatus==='granted' ? {lat:state.userLatitude,lng:state.userLongitude} : null,
    hasCoordinates, calculateDistance, displayName, displayEnglish, escapeHtml, navigate, toast,
    requestLocation, typeLabel, render
  };
  loadDatabase();
})();
