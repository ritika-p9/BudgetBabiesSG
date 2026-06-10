/* ============================================================
   BudgetBabies SG — Explore page logic
   Renders window.ACTIVITIES (from activities-data.js) with
   live filtering, sorting, and a detail modal.
   ============================================================ */
(function(){
  // Data source: if window.BB_API_URL is set (see Explore HTML), fetch live from
  // your backend (Option C). Otherwise fall back to the bundled activities-data.js
  // so the page always works. Both must return the SAME object shape.
  let DATA = window.ACTIVITIES || [];
  async function loadData(){
    const API = window.BB_API_URL;
    if(API){
      try{
        const ctrl = new AbortController();
        const t = setTimeout(()=>ctrl.abort(), 4000); // don't hang on a missing route
        const r = await fetch(API, {headers:{accept:'application/json'}, signal:ctrl.signal});
        clearTimeout(t);
        if(r.ok && (r.headers.get('content-type')||'').includes('json')){
          const j = await r.json();
          const list = Array.isArray(j) ? j : (j && j.activities);
          if(Array.isArray(list) && list.length) return list;
        }
        console.warn('[BudgetBabies] No live data from API; using bundled data.');
      }catch(e){
        console.warn('[BudgetBabies] Live API unavailable; using bundled data.');
      }
    }
    return window.ACTIVITIES || [];
  }

  /* ---- category visual system (color + icon) ---- */
  const CAT = {
    'nature-and-garden':     {c:'#1f9d57', bg:'#e7f6ee', icon:'<path d="M12 21v-7"/><path d="M12 14c0-4 3-8 8-9-1 5-4 9-8 9z"/><path d="M12 16C12 12 9 8 4 7c1 5 4 9 8 9z"/>'},
    'outdoor-and-recreation':{c:'#1796a6', bg:'#e5f5f7', icon:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>'},
    'mall-play':             {c:'#2f43d6', bg:'#eaedfb', icon:'<rect x="3" y="13" width="7" height="8" rx="1.5"/><rect x="14" y="3" width="7" height="8" rx="1.5"/><path d="M3 8a4 4 0 014-4M21 16a4 4 0 01-4 4"/>'},
    'museum-and-culture':    {c:'#6a3fd9', bg:'#f0ebfb', icon:'<path d="M3 21h18M5 21V10M19 21V10M9 21V10M15 21V10M3 10l9-6 9 6"/>'},
    'arts-and-creative':     {c:'#c0398f', bg:'#f9e9f3', icon:'<path d="M12 3a9 9 0 100 18 2 2 0 002-2c0-.6-.3-1-.6-1.4-.3-.4-.6-.8-.6-1.4 0-1.1.9-2 2-2h1.2A5.4 5.4 0 0021 9c0-3.3-4-6-9-6z"/><circle cx="8" cy="11" r="1"/><circle cx="12" cy="8" r="1"/><circle cx="16" cy="11" r="1"/>'},
    'learning-and-education':{c:'#2f72d6', bg:'#e8f0fb', icon:'<path d="M4 5a2 2 0 012-2h12v15H6a2 2 0 00-2 2z"/><path d="M4 20a2 2 0 012-2h12"/>'},
    'sports-and-active':     {c:'#e07b39', bg:'#fcefe3', icon:'<circle cx="15" cy="6" r="2"/><path d="M3 14c1.5-1.5 3-1.5 4.5 0M13 11l-3-2-3 4 3 1 1 5M13 11l3 1 3-2"/>'},
    'animals-and-wildlife':  {c:'#b07d2a', bg:'#f6efe0', icon:'<circle cx="6" cy="11" r="2"/><circle cx="18" cy="11" r="2"/><circle cx="9" cy="6.5" r="2"/><circle cx="15" cy="6.5" r="2"/><path d="M12 13c-2.5 0-4.5 2-4.5 4 0 1.5 1.2 2 2.5 2 1 0 1.3-.5 2-.5s1 .5 2 .5c1.3 0 2.5-.5 2.5-2 0-2-2-4-4.5-4z"/>'},
    'family-dining-and-chill':{c:'#d65a5a', bg:'#fbeaea', icon:'<path d="M4 8h12v3a6 6 0 01-12 0z"/><path d="M16 9h2.5a2.5 2.5 0 010 5H16"/><path d="M4 20h12"/>'},
    'attractions':           {c:'#7b3fd9', bg:'#f0eafb', icon:'<path d="M12 3l2.6 5.6 6.1.6-4.6 4 1.4 6-5.5-3.2L6 19.8l1.4-6L2.8 9.8l6.1-.6z"/>'}
  };
  const FALLBACK_CAT = {c:'#2f43d6', bg:'#eaedfb', icon:'<circle cx="12" cy="12" r="9"/>'};
  const catOf = a => CAT[a.categoryKey] || FALLBACK_CAT;

  /* ---- curated interest chips ---- */
  const INTERESTS = ['Nature','Water Play','Play','Beach','Cycling','Sensory','Animals','Learning'];

  /* ---- age buckets ---- */
  const AGE_BUCKETS = {'0-1':[0,1],'1-3':[1,3],'4-6':[4,6],'7-10':[7,10]};

  /* ---- state ---- */
  const state = {budget:'any', ageMin:0, ageMax:10, region:'any', io:'any', interests:new Set(), stroller:false, baby:false, rain:false, sort:'rec'};
  const MAXAGE=10; // slider top = "10+" (open-ended)

  /* ---- icons ---- */
  const IC = {
    age:'<circle cx="12" cy="8" r="3.5"/><path d="M5 20v-1a7 7 0 0114 0v1"/>',
    time:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    stroller:'<path d="M5 4h2l2.5 9h8l2-6H8"/><circle cx="9" cy="19" r="1.6"/><circle cx="17" cy="19" r="1.6"/>',
    rain:'<path d="M7 14a5 5 0 011-9.9A6 6 0 0119 9a4 4 0 01-1 7.9"/><path d="M8 19l-1 2M12 19l-1 2M16 19l-1 2"/>',
    pin:'<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0116 0z"/><circle cx="12" cy="10" r="2.6"/>',
    mrt:'<rect x="5" y="3" width="14" height="13" rx="3"/><path d="M5 11h14M9 20l-2 2M15 20l2 2"/>',
    baby:'<circle cx="12" cy="7" r="3"/><path d="M5 21v-1a7 7 0 0114 0v1"/>',
    star:'<path d="M12 3l2.6 5.6 6.1.6-4.6 4 1.4 6-5.5-3.2L6 19.8l1.4-6L2.8 9.8l6.1-.6z"/>',
    setting:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
    tip:'<path d="M9 18h6M10 22h4M12 2a7 7 0 00-4 12.7c.6.5 1 1.3 1 2.1V18h6v-1.2c0-.8.4-1.6 1-2.1A7 7 0 0012 2z"/>',
    cam:'<rect x="3" y="6" width="18" height="14" rx="2"/><circle cx="12" cy="13" r="3.5"/><path d="M8 6l1.5-2h5L16 6"/>'
  };
  const svg = (paths, attrs='') => `<svg viewBox="0 0 24 24" ${attrs}>${paths}</svg>`;

  /* ---- helpers ---- */
  function ageText(a){
    if(a.ageLo<=0 && a.ageHi>=99) return 'All ages';
    if(a.ageHi>=99) return a.ageLo+'+ yrs';
    return a.ageLo+'–'+a.ageHi+' yrs';
  }
  function settingText(a){
    if(a.isIndoor && a.isOutdoor) return 'Indoor & Outdoor';
    return a.isIndoor ? 'Indoor' : 'Outdoor';
  }
  // pill location: show the specific place (Jurong, Punggol…), not the compass region
  function areaShort(a){
    if(a.islandWide) return 'Multiple branches';
    return (a.area||a.region).split('/')[0].trim();
  }
  function regionLabel(a){ return areaShort(a); }
  // baby-friendly score (0–100) -> rating out of 5, one decimal
  function ratingOf(a){ return Math.min(5, Math.round((a.babyScore||0)/5)/2); }
  function starsHTML(a, big){
    const r=ratingOf(a);
    return `<span class="ratepill ${big?'big':''}" title="${r.toFixed(1)} out of 5"><svg viewBox="0 0 24 24" class="rstar"><path d="M12 3l2.6 5.6 6.1.6-4.6 4 1.4 6-5.5-3.2L6 19.8l1.4-6L2.8 9.8l6.1-.6z"/></svg>${r.toFixed(1)}</span>`;
  }

  /* ---- filtering ---- */
  function matches(a){
    if(state.budget==='free' && a.costMin!==0) return false;
    if(state.budget==='u5'  && a.costMin>5) return false;
    if(state.budget==='u10' && a.costMin>10) return false;
    // age: selected bracket [ageMin..ageMax]; a spot must suit the WHOLE bracket
    // (so a single age = overlap; a sibling span = covers all ages picked).
    if(!(state.ageMin===0 && state.ageMax>=MAXAGE)){
      if(!(a.ageLo<=state.ageMin && a.ageHi>=state.ageMax)) return false;
    }
    if(state.region!=='any' && !a.islandWide && a.region!==state.region) return false;
    if(state.io==='indoor' && !a.isIndoor) return false;
    if(state.io==='outdoor' && !a.isOutdoor) return false;
    if(state.interests.size){
      const set=new Set(a.interests.map(x=>x.toLowerCase()));
      let hit=false;
      state.interests.forEach(i=>{ if(set.has(i.toLowerCase())) hit=true; });
      if(!hit) return false;
    }
    if(state.stroller && !a.strollerOk) return false;
    if(state.baby && !a.babyFacOk) return false;
    if(state.rain && !a.rainSafe) return false;
    return true;
  }
  function sortList(list){
    const s=state.sort;
    const arr=list.slice();
    if(s==='rec')   arr.sort((a,b)=> (a.costMin-b.costMin) || (b.babyScore-a.babyScore));
    else if(s==='score') arr.sort((a,b)=> b.babyScore-a.babyScore);
    else if(s==='cost')  arr.sort((a,b)=> (a.costMin-b.costMin) || (b.babyScore-a.babyScore));
    else if(s==='az')    arr.sort((a,b)=> a.name.localeCompare(b.name));
    return arr;
  }

  /* ---- media (image with branded placeholder fallback) ---- */
  function mediaHTML(a, big){
    const cat=catOf(a);
    const phName = big ? '' : `<div class="phname" style="color:${cat.c}">${a.name}</div>`;
    const phCam  = big ? '' : `<div class="phcam" style="color:${cat.c}">${svg(IC.cam,'')} photo</div>`;
    return `
      <div class="ph" style="background:${cat.bg}">
        ${svg(cat.icon,`stroke="${cat.c}"`)}
        ${phName}${phCam}
      </div>
      <img src="${a.photo || a.image}" alt="${a.name}" loading="lazy" onerror="this.style.display='none'">
      ${a.photoAttribution ? `<span class="photocredit">Photo: ${a.photoAttribution} · Google</span>` : ''}
    `;
  }

  /* ---- card ---- */
  function cardHTML(a){
    const cat=catOf(a);
    const paid = a.costMin>0;
    return `
      <article class="card" data-id="${a.id}">
        <div class="media">
          ${mediaHTML(a,false)}
          <span class="badge ${paid?'paid':''}">${a.costDisplay}</span>
          <span class="catic">${svg(cat.icon,`stroke="${cat.c}"`)}</span>
        </div>
        <div class="cbody">
          <div class="ctop">
            <span class="rpill">${regionLabel(a)}</span>
            ${starsHTML(a,false)}
          </div>
          <h3>${a.name}</h3>
          <div class="meta">
            <div>${svg(IC.age,'')} ${ageText(a)}</div>
            <div>${svg(IC.time,'')} ${a.duration}</div>
          </div>
          <div class="ctags">
            <span class="ctag">${svg(IC.setting,'')} ${settingText(a)}</span>
            ${a.strollerOk?`<span class="ctag">${svg(IC.stroller,'')} Stroller OK</span>`:''}
            ${a.rainSafe?`<span class="ctag">${svg(IC.rain,'')} Rain-safe</span>`:''}
          </div>
          <button class="vbtn" data-open="${a.id}">View Details</button>
        </div>
      </article>`;
  }

  /* ---- render ---- */
  let loadTimer=null;
  function skeletonHTML(){
    return `<div class="skel">
      <div class="sk-media shimmer"></div>
      <div class="sk-body">
        <div class="sk-line w40 shimmer"></div>
        <div class="sk-line w80 shimmer"></div>
        <div class="sk-line w60 shimmer"></div>
        <div class="sk-line w100 shimmer"></div>
        <div class="sk-btn shimmer"></div>
      </div></div>`;
  }
  function paint(){
    const list = sortList(DATA.filter(matches));
    const grid = document.getElementById('grid');
    document.getElementById('rcount').innerHTML = `Showing <b>${list.length}</b> of ${DATA.length} spots`;
    if(!list.length){
      grid.innerHTML = `<div class="empty">${svg(IC.pin,'')}<h3>No spots match those filters</h3><p>Try widening your budget or clearing a filter.</p></div>`;
      return;
    }
    grid.innerHTML = list.map(cardHTML).join('');
  }
  function render(showLoading){
    const grid = document.getElementById('grid');
    if(loadTimer) clearTimeout(loadTimer);
    if(showLoading===false){ paint(); return; }
    // show skeletons, then paint results
    document.getElementById('rcount').innerHTML = `<span style="color:var(--dim)">Searching…</span>`;
    grid.innerHTML = Array.from({length:6}).map(skeletonHTML).join('');
    loadTimer = setTimeout(paint, 420);
  }

  /* ---- modal ---- */
  function spec(icon,k,v){return `<div class="spec"><span class="si">${svg(icon,'')}</span><div><div class="sk">${k}</div><div class="sv">${v}</div></div></div>`;}
  function openModal(id){
    const a=DATA.find(x=>x.id===id); if(!a) return;
    const cat=catOf(a); const paid=a.costMin>0;
    const interestTags = a.interests.map(t=>`<span class="mtag">${t}</span>`).join('') +
      (a.interestsDerived?`<span class="derived" title="Interest tags were missing in source data; inferred from category">${svg('<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/>','')} inferred</span>`:'');
    document.getElementById('modal').innerHTML = `
      <div class="mmedia">
        ${mediaHTML(a,true)}
        <button class="mclose" id="mclose">${svg('<path d="M6 6l12 12M18 6L6 18"/>','')}</button>
        <span class="mbadge ${paid?'paid':''}">${a.costMin===0?'FREE ENTRY':a.cost}</span>
      </div>
      <div class="mbody">
        <div class="mcat" style="color:${cat.c}">${a.category}</div>
        <h2>${a.name}</h2>
        <div style="display:flex;align-items:center;gap:9px;margin-bottom:18px">${starsHTML(a,true)}<span class="ratenum">baby-friendly rating</span></div>
        <div class="mspecs">
          ${spec(IC.pin,'Where',a.islandWide ? 'Multiple branches islandwide' : a.area+' · '+a.region)}
          ${spec(IC.mrt,'Nearest MRT',a.mrt)}
          ${spec(IC.age,'Best for',ageText(a)+' · '+a.ageLabel)}
          ${spec(IC.time,'Duration',a.duration)}
          ${spec(IC.setting,'Setting',settingText(a)+' · '+a.environment)}
          ${spec(IC.star,'Rating',ratingOf(a).toFixed(1)+' / 5')}
          ${spec(IC.stroller,'Stroller',a.stroller)}
          ${spec(IC.baby,'Baby facilities',a.babyFacilities)}
        </div>
        <div class="mtags">${interestTags}</div>
        <div class="mtip">
          <span class="ti">${svg(IC.tip,'')}</span>
          <div><div class="tk">Parent tip</div><div class="tv">${a.tips}</div></div>
        </div>
        <div class="msrc">Budget: ${a.budgetTier} · Source: ${a.source}</div>
      </div>`;
    document.getElementById('mback').classList.add('on');
    document.body.style.overflow='hidden';
    document.getElementById('mclose').addEventListener('click',closeModal);
  }
  function closeModal(){
    document.getElementById('mback').classList.remove('on');
    document.body.style.overflow='';
  }

  /* ---- wire up ---- */
  function init(){
    // interest chips
    const chipWrap=document.getElementById('interestChips');
    chipWrap.innerHTML=INTERESTS.map(i=>`<span class="ichip" data-int="${i}">${i}</span>`).join('');

    // budget (single-select button group)
    function singleGroup(groupId, key){
      const g=document.getElementById(groupId);
      g.addEventListener('click',e=>{
        const btn=e.target.closest('.bbtn'); if(!btn) return;
        g.querySelectorAll('.bbtn').forEach(b=>b.classList.remove('on'));
        btn.classList.add('on');
        state[key]=btn.dataset[key];
        render();
      });
    }
    singleGroup('budgetGroup','budget');

    // age dual-range slider
    const ageMin=document.getElementById('ageMin');
    const ageMax=document.getElementById('ageMax');
    const rfill=document.getElementById('rfill');
    const ageHint=document.getElementById('ageHint');
    function ageLabel(lo,hi){
      if(lo===0 && hi>=MAXAGE) return 'Any age';
      const hT = hi>=MAXAGE ? '10+' : String(hi);
      const lT = String(lo);
      if(lo===hi) return 'Age '+(hi>=MAXAGE?'10+':lo);
      return 'Ages '+lT+'\u2013'+hT;
    }
    function paintRange(){
      const lo=state.ageMin, hi=state.ageMax;
      const pLo=(lo/MAXAGE)*100, pHi=(hi/MAXAGE)*100;
      rfill.style.left=pLo+'%';
      rfill.style.width=(pHi-pLo)+'%';
      ageHint.textContent=ageLabel(lo,hi);
    }
    function onSlide(which){
      let lo=+ageMin.value, hi=+ageMax.value;
      if(lo>hi){ // keep thumbs from crossing
        if(which==='min'){ hi=lo; ageMax.value=hi; }
        else { lo=hi; ageMin.value=lo; }
      }
      state.ageMin=lo; state.ageMax=hi;
      paintRange();
      render(false); // instant live feedback while dragging (no skeleton)
    }
    ageMin.addEventListener('input',()=>onSlide('min'));
    ageMax.addEventListener('input',()=>onSlide('max'));
    ageMax.addEventListener('change',()=>render()); // gentle skeleton refresh on release
    ageMin.addEventListener('change',()=>render());
    paintRange();

    // setting segmented
    const ioSeg=document.getElementById('ioSeg');
    ioSeg.addEventListener('click',e=>{
      const btn=e.target.closest('button'); if(!btn) return;
      ioSeg.querySelectorAll('button').forEach(b=>b.classList.remove('on'));
      btn.classList.add('on'); state.io=btn.dataset.io; render();
    });

    // selects
    document.getElementById('regionSel').addEventListener('change',e=>{state.region=e.target.value;render();});
    document.getElementById('sortSel').addEventListener('change',e=>{state.sort=e.target.value;render();});

    // interest chips
    chipWrap.addEventListener('click',e=>{
      const c=e.target.closest('.ichip'); if(!c) return;
      const v=c.dataset.int;
      if(state.interests.has(v)){state.interests.delete(v);c.classList.remove('on');}
      else{state.interests.add(v);c.classList.add('on');}
      render();
    });

    // toggles
    document.querySelectorAll('.tog').forEach(t=>{
      t.addEventListener('click',()=>{
        const f=t.dataset.flag; state[f]=!state[f];
        t.classList.toggle('on',state[f]); render();
      });
    });

    // clear all
    document.getElementById('clearBtn').addEventListener('click',()=>{
      state.budget='any';state.ageMin=0;state.ageMax=10;state.region='any';state.io='any';
      state.interests.clear();state.stroller=false;state.baby=false;state.rain=false;
      document.querySelectorAll('#budgetGroup .bbtn').forEach(b=>b.classList.toggle('on',b.dataset.budget==='any'));
      ageMin.value=0; ageMax.value=10; paintRange();
      document.querySelectorAll('#ioSeg button').forEach(b=>b.classList.toggle('on',b.dataset.io==='any'));
      document.querySelectorAll('.ichip').forEach(c=>c.classList.remove('on'));
      document.querySelectorAll('.tog').forEach(t=>t.classList.remove('on'));
      document.getElementById('regionSel').value='any';
      render();
    });

    // card open (delegated)
    document.getElementById('grid').addEventListener('click',e=>{
      const card=e.target.closest('[data-open]')||e.target.closest('.card');
      if(card){ openModal(card.dataset.open || card.dataset.id); }
    });

    // modal backdrop + esc
    document.getElementById('mback').addEventListener('click',e=>{ if(e.target.id==='mback') closeModal(); });
    document.addEventListener('keydown',e=>{ if(e.key==='Escape') closeModal(); });

    render(false); // instant first paint, no skeleton
  }

  async function boot(){
    // show skeletons while the (possibly remote) data loads
    const grid=document.getElementById('grid');
    if(grid) grid.innerHTML='';
    DATA = await loadData();
    init();
  }

  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',boot);
  else boot();
})();
