/* Operation Ironhold: persistent mobile settings and HUD layout editor. */
(() => {
 'use strict';
 const STORE='ironhold.mobile.settings.v1', defaults={sensitivity:1,quality:'balanced',touchScale:1,mode:'mission',skin:'factory',map:'sector7',layout:{}};
 let settings={...defaults};
 try{const s=JSON.parse(localStorage.getItem(STORE)||'{}');settings={...defaults,...s,layout:{...(s.layout||{})}};}catch(_){}
 const $=id=>document.getElementById(id), clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
 const save=()=>{try{localStorage.setItem(STORE,JSON.stringify(settings));}catch(_){}};
 const link=document.createElement('link');link.rel='stylesheet';link.href='assets/game-hud/mobile-settings.css';document.head.appendChild(link);
 window.ihSensitivityMultiplier=settings.sensitivity;
 try{const originalUpdatePlayer=updatePlayer;updatePlayer=function(dt){mouseDX*=window.ihSensitivityMultiplier||1;mouseDY*=window.ihSensitivityMultiplier||1;return originalUpdatePlayer(dt);};}catch(e){console.warn('[Ironhold] sensitivity hook:',e);}
 function applyQuality(){
  const p={performance:{ratio:.72,shadows:false},balanced:{ratio:.88,shadows:false},quality:{ratio:1,shadows:true}}[settings.quality]||{ratio:.88,shadows:false};
  try{const cap=(typeof IS_MOBILE_RENDER!=='undefined'&&IS_MOBILE_RENDER)?1:1.5;renderer.setPixelRatio(Math.min(devicePixelRatio||1,cap)*p.ratio);renderer.shadowMap.enabled=p.shadows&&!(typeof IS_MOBILE_RENDER!=='undefined'&&IS_MOBILE_RENDER);renderer.shadowMap.needsUpdate=true;dispatchEvent(new Event('resize'));}catch(e){console.warn('[Ironhold] graphics preset:',e);}
 }
 const movable='#movePad,#knifeBtn,#adsBtn,#sprintBtn,#crouchBtn,#fireBtn,#ihGrenade,#ihAmmoPanel,#ihTopActions,#ihWeaponTray';
 function applyWeaponSkin(){
  const palettes={
   factory:{poly:0x444340,tan:0x685c47,metal:0x585855},
   desert:{poly:0x9a845c,tan:0xc2a06a,metal:0x6b604c},
   woodland:{poly:0x354638,tan:0x566044,metal:0x333a35},
   arctic:{poly:0xc4c8ca,tan:0x8c999d,metal:0x606a70},
   crimson:{poly:0x642c30,tan:0x4c3434,metal:0x393133}
  };
  const p=palettes[settings.skin]||palettes.factory;
  try{
   WEAPONS.forEach(w=>w.vm.group.traverse(obj=>{
    if(!obj.isMesh||!obj.material)return;
    const recolor=mat=>{
     const base=mat.userData&&mat.userData.ihSkinBase?mat.userData.ihSkinBase:mat;
     if(!base.color)return mat;
     const hex=base.color.getHex();
     let tint=null;
     if(hex===0x444340)tint=p.poly;
     else if(hex===0x685c47)tint=p.tan;
     else if(hex===0x585855)tint=p.metal;
     if(tint===null)return mat;
     const clone=base.clone();clone.userData.ihSkinBase=base;clone.color.setHex(tint);return clone;
    };
    obj.material=Array.isArray(obj.material)?obj.material.map(recolor):recolor(obj.material);
   }));
  }catch(e){console.warn('[Ironhold] weapon finish:',e);}
 }
 function applyScale(){['movePad','knifeBtn','adsBtn','sprintBtn','crouchBtn','fireBtn','ihGrenade','ihAmmoPanel','ihTopActions','ihWeaponTray'].forEach(id=>{const el=$(id);if(el)el.style.scale=String(settings.touchScale);});}
 function applyLayout(){Object.entries(settings.layout||{}).forEach(([id,p])=>{const el=$(id);if(el&&p){el.style.left=(p.x*100)+'%';el.style.top=(p.y*100)+'%';el.style.right='auto';el.style.bottom='auto';}});}
 applyQuality();applyScale();applyLayout();applyWeaponSkin();
 window.ihGameMode=settings.mode||'mission';
 const originalFogColor=scene.fog.color.clone(),originalFogDensity=scene.fog.density;
 const DESERT_PACK_URL='https://raw.githubusercontent.com/VOREX-STUDIOS/operation-ironhold/mobile-port/map-packs/desert-outpost.json';
 const DESERT_PACK_GIT_SHA='45d87ac722a0a83f2cc8204c1f74f7da699a3652';
 const DESERT_CACHE_KEY='ironhold.map.desert.pack.v1';
 async function parseVerifiedDesertPack(raw){
  if(raw.length>250000)throw new Error('حجم بسته نقشه غیرمجاز است');
  if(!window.crypto||!window.crypto.subtle||!window.TextEncoder)throw new Error('بررسی امنیتی دانلود در این دستگاه پشتیبانی نمی‌شود');
  const body=new TextEncoder().encode(raw),header=new TextEncoder().encode('blob '+body.length+'\0');
  const bytes=new Uint8Array(header.length+body.length);bytes.set(header);bytes.set(body,header.length);
  const digest=await window.crypto.subtle.digest('SHA-1',bytes);
  const hash=Array.from(new Uint8Array(digest)).map(v=>v.toString(16).padStart(2,'0')).join('');
  if(hash!==DESERT_PACK_GIT_SHA)throw new Error('اعتبار فایل نقشه تأیید نشد');
  const pack=JSON.parse(raw);
  if(pack.id!=='desert'||pack.version!==1||!Array.isArray(pack.boxes)||!Array.isArray(pack.routes)||pack.routes.length!==10||!Array.isArray(pack.barrels)||!pack.spawn)throw new Error('ساختار بسته نقشه معتبر نیست');
  return pack;
 }
 async function loadDesertPack(){
  try{
   const cached=localStorage.getItem(DESERT_CACHE_KEY);
   if(cached)return await parseVerifiedDesertPack(cached);
  }catch(e){try{localStorage.removeItem(DESERT_CACHE_KEY);}catch(_){}}
  const response=await fetch(DESERT_PACK_URL,{cache:'no-store'});
  if(!response.ok)throw new Error('دانلود نقشه از سرور ناموفق بود');
  const raw=await response.text(),pack=await parseVerifiedDesertPack(raw);
  try{localStorage.setItem(DESERT_CACHE_KEY,raw);}catch(_){}
  return pack;
 }
 function buildDesertMap(pack){
  const group=new THREE.Group();
  const sand=new THREE.MeshStandardMaterial({color:0xa99570,roughness:1,metalness:0});
  const sandstone=new THREE.MeshStandardMaterial({color:0x8e7958,roughness:.96});
  const paleStone=new THREE.MeshStandardMaterial({color:0xb39a70,roughness:.94});
  const darkMetal=new THREE.MeshStandardMaterial({color:0x454943,roughness:.72,metalness:.12});
  const tarp=new THREE.MeshStandardMaterial({color:0x596047,roughness:.95});
  const materials={sandstone,paleStone,darkMetal,tarp,container:MAT.container,crate:MAT.crate};
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(76,76),sand);
  floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;group.add(floor);worldSolid.push(floor);groundMesh.push(floor);
  function addBox(w,h,d,x,y,z,mat,mapColor,solid=true,walkable=true){
   const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
   mesh.position.set(x,y+h/2,z);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
   if(solid){colliders.push({minX:x-w/2,maxX:x+w/2,minY:y,maxY:y+h,minZ:z-d/2,maxZ:z+d/2});worldSolid.push(mesh);if(walkable)groundMesh.push(mesh);mapRects.push({x,z,w,d,c:mapColor||'#77705d'});}
   return mesh;
  }
  function barrel(x,z){
   const mesh=new THREE.Mesh(new THREE.CylinderGeometry(.42,.46,1.15,10),darkMetal);
   mesh.position.set(x,.575,z);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
   colliders.push({minX:x-.46,maxX:x+.46,minY:0,maxY:1.15,minZ:z-.46,maxZ:z+.46});
   worldSolid.push(mesh);groundMesh.push(mesh);mapRects.push({x,z,w:.9,d:.9,c:'#55594e'});
  }
  for(const item of pack.boxes){
   if(!Array.isArray(item.size)||!Array.isArray(item.position))throw new Error('آیتم نامعتبر در بسته نقشه');
   const [w,h,d]=item.size,[x,y,z]=item.position,mat=materials[item.material]||paleStone;
   addBox(w,h,d,x,y,z,mat,item.mapColor,item.solid!==false,item.walkable!==false);
  }
  pack.barrels.forEach(([x,z])=>barrel(x,z));
  window.ihDesertRoutes=pack.routes;
  window.ihDesertSpawn=pack.spawn;
  return group;
 }
 function snapshotMap(){
  return {colliders:colliders.slice(),worldSolid:worldSolid.slice(),groundMesh:groundMesh.slice(),ceilMesh:ceilMesh.slice(),mapRects:mapRects.slice(),extraShadows:extraShadows.slice()};
 }
 function restoreMapData(data){
  for(const [target,key] of [[colliders,'colliders'],[worldSolid,'worldSolid'],[groundMesh,'groundMesh'],[ceilMesh,'ceilMesh'],[mapRects,'mapRects'],[extraShadows,'extraShadows']]){
   target.length=0;target.push(...data[key]);
  }
  if(typeof walkable!=='undefined'&&walkable.invalidate)walkable.invalidate();
 }
 async function switchMap(id){
  if(id!=='sector7'&&id!=='desert')return false;
  if(!window.ihOriginalMapData||!window.ihOriginalMapGroup)return false;
  if(id==='desert'&&!window.ihDesertMapGroup){
   const pack=await loadDesertPack();
   for(const arr of [colliders,worldSolid,groundMesh,ceilMesh,mapRects,extraShadows])arr.length=0;
   try{
    window.ihDesertMapGroup=buildDesertMap(pack);
    scene.add(window.ihDesertMapGroup);
    window.ihDesertMapData=snapshotMap();
   }catch(error){restoreMapData(window.ihOriginalMapData);throw error;}
  }
  const data=id==='desert'?window.ihDesertMapData:window.ihOriginalMapData;
  restoreMapData(data);
  window.ihOriginalMapGroup.visible=id==='sector7';
  if(window.ihDesertMapGroup)window.ihDesertMapGroup.visible=id==='desert';
  window.ihActiveMap=id;
  SPAWN.x=id==='desert'?(window.ihDesertSpawn.x||0):0;
  SPAWN.z=id==='desert'?(window.ihDesertSpawn.z||24):24;
  if(id==='desert'){scene.fog.color.setHex(0xc5b38f);scene.fog.density=0.006;if(typeof sunShafts!=='undefined')sunShafts.forEach(m=>m.visible=false);}
  else{scene.fog.color.copy(originalFogColor);scene.fog.density=originalFogDensity;if(typeof sunShafts!=='undefined')sunShafts.forEach(m=>m.visible=true);}
  return true;
 }
 window.ihSwitchMap=switchMap;
 window.ihActiveMap=settings.map||'sector7';
 if(window.ihActiveMap==='desert'){
  window.ihMapBootLoading=true;
  const deployAtBoot=$('ihDeploy');if(deployAtBoot)deployAtBoot.disabled=true;
  switchMap('desert').catch(error=>{console.warn('[Ironhold] Desert map unavailable:',error);settings.map='sector7';window.ihActiveMap='sector7';save();if($('ihMapSelect'))$('ihMapSelect').value='sector7';if($('ihMapStatus'))$('ihMapStatus').textContent='نقشه ذخیره‌شده در دسترس نبود؛ برای دانلود دوباره اینترنت را وصل کن.';}).finally(()=>{window.ihMapBootLoading=false;if(deployAtBoot)deployAtBoot.disabled=false;if($('ihMapSelect'))$('ihMapSelect').disabled=false;});
 }


 const splash=document.createElement('div');splash.id='ihPatriotSplash';
 splash.innerHTML='<div class="k">VOREX STUDIOS PRESENTS</div><div class="line"></div><h1>تقدیم به تمام مردم ایران</h1><p>OPERATION IRONHOLD</p><button id="ihSplashContinue" type="button">ادامه</button>';
 document.body.appendChild(splash);
 const start=$('ihStart');if(start)start.classList.add('ih-hidden');
 let splashDone=false;
 function closeSplash(){if(splashDone)return;splashDone=true;splash.classList.add('out');setTimeout(()=>{splash.remove();if(start&&!(typeof G!=='undefined'&&G.started))start.classList.remove('ih-hidden');},720);}
 $('ihSplashContinue').addEventListener('click',closeSplash);setTimeout(closeSplash,2600);

 const overlay=document.createElement('div');overlay.id='ihSettingsOverlay';overlay.className='hidden';
 overlay.innerHTML='<section id="ihSettingsPanel" dir="rtl"><h2>تنظیمات بازی</h2>'+
 '<div class="ih-setrow"><label for="ihSensitivity">حساسیت دوربین<small>سرعت چرخش دید و نشانه‌گیری</small></label><output id="ihSensitivityValue"></output><input id="ihSensitivity" type="range" min="0.5" max="2.5" step="0.1"></div>'+
 '<div class="ih-setrow"><label for="ihQuality">کیفیت گرافیک<small>حالت سبک برای گوشی‌های ضعیف‌تر</small></label><select id="ihQuality"><option value="performance">عملکرد بالا · سبک</option><option value="balanced">متعادل · پیشنهادی</option><option value="quality">کیفیت بالاتر · سنگین‌تر</option></select></div>'+
 '<div class="ih-setrow"><label for="ihWeaponSkin">ظاهر اسلحه‌ها<small>طرح رنگی مدل‌های فعلی سلاح</small></label><select id="ihWeaponSkin"><option value="factory">کارخانه‌ای · استاندارد</option><option value="desert">بیابانی · شنی</option><option value="woodland">جنگلی · سبز</option><option value="arctic">قطبی · روشن</option><option value="crimson">قرمز · تاکتیکی</option></select></div><div class="ih-setrow"><label for="ihTouchScale">اندازه دکمه‌های لمسی</label><output id="ihTouchScaleValue"></output><input id="ihTouchScale" type="range" min="0.75" max="1.35" step="0.05"></div>'+
 '<div class="ih-setactions"><button id="ihEditLayout" type="button">تغییر جای دکمه‌ها</button><button id="ihResetSettings" type="button">بازنشانی</button><button id="ihSaveSettings" class="primary" type="button">ذخیره تنظیمات</button><button id="ihCloseSettings" type="button">بازگشت</button></div></section>';
 document.body.appendChild(overlay);
 const sens=$('ihSensitivity'),quality=$('ihQuality'),size=$('ihTouchScale'),skin=$('ihWeaponSkin');
 function sync(){sens.value=settings.sensitivity;$('ihSensitivityValue').textContent=Number(settings.sensitivity).toFixed(1)+'×';quality.value=settings.quality;skin.value=settings.skin||'factory';size.value=settings.touchScale;$('ihTouchScaleValue').textContent=Math.round(settings.touchScale*100)+'٪';}
 sync();
 sens.addEventListener('input',()=>{settings.sensitivity=Number(sens.value);window.ihSensitivityMultiplier=settings.sensitivity;$('ihSensitivityValue').textContent=settings.sensitivity.toFixed(1)+'×';});
 quality.addEventListener('change',()=>{settings.quality=quality.value;applyQuality();});
 skin.addEventListener('change',()=>{settings.skin=skin.value;applyWeaponSkin();save();});
 size.addEventListener('input',()=>{settings.touchScale=Number(size.value);applyScale();$('ihTouchScaleValue').textContent=Math.round(settings.touchScale*100)+'٪';});
 let fromPause=false;
 function openSettings(paused){fromPause=!!paused;sync();overlay.classList.remove('hidden');}
 function closeSettings(){overlay.classList.add('hidden');if(fromPause&&typeof G!=='undefined'&&G.paused&&$('ihPauseScreen'))$('ihPauseScreen').classList.remove('ih-hidden');fromPause=false;}
 function addButton(parent,id,paused){if(!parent||$(id))return;const b=document.createElement('button');b.id=id;b.type='button';b.className='ih-btn';b.textContent='تنظیمات';parent.appendChild(b);b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(paused)$('ihPauseScreen').classList.add('ih-hidden');openSettings(paused);});}
 addButton(start&&start.querySelector('.ih-menu'),'ihMenuSettings',false);
 addButton($('ihPauseScreen')&&$('ihPauseScreen').querySelector('.ih-menu'),'ihPauseSettings',true);
 const deploy=$('ihDeploy');
 if(deploy){
  const modeBox=document.createElement('div');modeBox.id='ihModePicker';modeBox.dir='rtl';
  modeBox.innerHTML='<label for="ihModeSelect">حالت بازی</label><select id="ihModeSelect"><option value="mission">ماموریت اصلی · ۱۰ دشمن</option><option value="survival">بقا · ۳ موج دشمن</option></select>';
  deploy.parentNode.insertBefore(modeBox,deploy);
  $('ihModeSelect').value=settings.mode||'mission';
  $('ihModeSelect').addEventListener('change',()=>{settings.mode=$('ihModeSelect').value;window.ihGameMode=settings.mode;save();});
  const mapBox=document.createElement('div');mapBox.id='ihMapPicker';mapBox.dir='rtl';
  mapBox.innerHTML='<label for="ihMapSelect">نقشه عملیات</label><select id="ihMapSelect"><option value="sector7">Sector 7 · محوطه صنعتی</option><option value="desert">Desert Outpost · دانلود پایگاه بیابانی</option></select><small id="ihMapStatus">نقشه دوم پس از دانلود، روی گوشی ذخیره می‌شود.</small>';
  deploy.parentNode.insertBefore(mapBox,modeBox);
  $('ihMapSelect').value=window.ihActiveMap||'sector7';$('ihMapSelect').disabled=!!window.ihMapBootLoading;
  $('ihMapSelect').addEventListener('change',async()=>{
   const selected=$('ihMapSelect').value,status=$('ihMapStatus');
   $('ihMapSelect').disabled=true;if(deploy)deploy.disabled=true;
   status.textContent=selected==='desert'?'در حال دریافت و بررسی فایل نقشه…':'در حال تغییر نقشه…';
   try{
    const ok=await window.ihSwitchMap(selected);if(!ok)throw new Error('تعویض نقشه انجام نشد');
    settings.map=selected;save();status.textContent=selected==='desert'?'نقشه بیابانی دانلود و روی دستگاه ذخیره شد.':'نقشه صنعتی انتخاب شد.';
   }catch(error){
    status.textContent='دانلود نقشه ناموفق بود؛ اتصال اینترنت را بررسی کن.';
    $('ihMapSelect').value=window.ihActiveMap||'sector7';
   }finally{$('ihMapSelect').disabled=false;if(deploy)deploy.disabled=false;}
  });
 }
 $('ihSaveSettings').addEventListener('click',()=>{save();closeSettings();});
 $('ihCloseSettings').addEventListener('click',closeSettings);
 $('ihResetSettings').addEventListener('click',()=>{settings={...defaults,layout:{}};window.ihSensitivityMultiplier=1;applyQuality();applyScale();applyWeaponSkin();if(window.ihSwitchMap)window.ihSwitchMap('sector7');if($('ihMapSelect'))$('ihMapSelect').value='sector7';document.querySelectorAll(movable).forEach(el=>{el.style.left='';el.style.top='';el.style.right='';el.style.bottom='';});sync();save();});

 const bar=document.createElement('div');bar.id='ihLayoutBar';bar.hidden=true;bar.innerHTML='<button id="ihLayoutCancel" type="button">لغو</button><button id="ihLayoutSave" class="primary" type="button">ذخیره چیدمان</button>';document.body.appendChild(bar);
 let editing=false,drag=null,oldLayout=null;
 function enterEditor(){oldLayout=JSON.parse(JSON.stringify(settings.layout||{}));overlay.classList.add('hidden');editing=true;document.body.classList.add('ih-layout-edit');if($('ihHud'))$('ihHud').style.display='block';if($('mobileControls'))$('mobileControls').style.display='block';bar.hidden=false;applyLayout();}
 function leaveEditor(commit){
  editing=false;drag=null;document.body.classList.remove('ih-layout-edit');bar.hidden=true;
  if(commit){const w=document.documentElement.clientWidth,h=document.documentElement.clientHeight;settings.layout={};document.querySelectorAll(movable).forEach(el=>{if(!el.getClientRects().length)return;const r=el.getBoundingClientRect();settings.layout[el.id]={x:clamp(r.left/w,0,1),y:clamp(r.top/h,0,1)};el.style.left=(settings.layout[el.id].x*100)+'%';el.style.top=(settings.layout[el.id].y*100)+'%';el.style.right='auto';el.style.bottom='auto';});save();}
  else{settings.layout=oldLayout||{};document.querySelectorAll(movable).forEach(el=>{el.style.left='';el.style.top='';el.style.right='';el.style.bottom='';});applyLayout();}
  if(!(typeof G!=='undefined'&&G.started)){if($('ihHud'))$('ihHud').style.display='none';if($('mobileControls'))$('mobileControls').style.display='';}
  overlay.classList.remove('hidden');
 }
 $('ihEditLayout').addEventListener('click',enterEditor);$('ihLayoutSave').addEventListener('click',()=>leaveEditor(true));$('ihLayoutCancel').addEventListener('click',()=>leaveEditor(false));
 document.addEventListener('pointerdown',e=>{if(!editing)return;const el=e.target.closest(movable);if(!el)return;e.preventDefault();e.stopImmediatePropagation();const r=el.getBoundingClientRect();drag={id:el.id,pointer:e.pointerId,dx:e.clientX-r.left,dy:e.clientY-r.top,w:document.documentElement.clientWidth,h:document.documentElement.clientHeight};},true);
 document.addEventListener('pointermove',e=>{if(!editing||!drag||e.pointerId!==drag.pointer)return;e.preventDefault();const el=$(drag.id),x=clamp((e.clientX-drag.dx)/drag.w,.02,.98),y=clamp((e.clientY-drag.dy)/drag.h,.03,.97);el.style.left=(x*100)+'%';el.style.top=(y*100)+'%';el.style.right='auto';el.style.bottom='auto';},true);
 const endDrag=e=>{if(drag&&e.pointerId===drag.pointer)drag=null;};document.addEventListener('pointerup',endDrag,true);document.addEventListener('pointercancel',endDrag,true);addEventListener('blur',()=>{drag=null;});
})();
