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
  p.shadows=p.shadows&&settings.effects!=='off';
  try{const cap=(typeof IS_MOBILE_RENDER!=='undefined'&&IS_MOBILE_RENDER)?1:1.5;renderer.setPixelRatio(Math.min(devicePixelRatio||1,cap)*p.ratio);renderer.shadowMap.enabled=p.shadows&&!(typeof IS_MOBILE_RENDER!=='undefined'&&IS_MOBILE_RENDER);renderer.shadowMap.needsUpdate=true;dispatchEvent(new Event('resize'));}catch(e){console.warn('[Ironhold] graphics preset:',e);}
 }
 const movable='#movePad,#knifeBtn,#adsBtn,#sprintBtn,#crouchBtn,#fireBtn,#ihGrenade,#ihAmmoPanel,#ihTopActions,#ihWeaponTray';
 const skinTextureCache={};
 function makeSkinTexture(baseMap,skin,role){
  const key=skin+':'+role;if(skinTextureCache[key])return skinTextureCache[key];
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');
  if(baseMap&&baseMap.image){try{ctx.drawImage(baseMap.image,0,0,256,256);}catch(_){ctx.fillStyle='#b8b8b8';ctx.fillRect(0,0,256,256);}}
  else{ctx.fillStyle='#b8b8b8';ctx.fillRect(0,0,256,256);}
  const sets={
   desert:['#9c895f','#66563d','#c1aa78'],woodland:['#53654a','#293d2d','#8a8052'],
   arctic:['#b8c5c8','#6c7d83','#e0e5e3'],crimson:['#743a3e','#332a2c','#a16b68'],
   urban:['#626a70','#30383e','#a2a7a9'],tiger:['#b7832e','#332a1d','#e1c16d'],
   gold:['#c39b42','#795a24','#ead18a'],carbon:['#24282c','#111519','#515960']
  };
  const colors=sets[skin];
  if(colors){
   ctx.save();ctx.globalAlpha=skin==='gold'?.34:.58;ctx.globalCompositeOperation='multiply';
   if(skin==='tiger'){
    ctx.translate(-90,0);ctx.rotate(-.48);
    for(let i=-8;i<22;i++){ctx.fillStyle=colors[i%3];ctx.fillRect(i*28,0,10+(i%3)*5,380);}
   }else if(skin==='carbon'){
    ctx.fillStyle=colors[0];for(let y=0;y<256;y+=12)for(let x=0;x<256;x+=12){ctx.fillStyle=((x+y)/12)%2?colors[1]:colors[2];ctx.fillRect(x,y,10,10);}
   }else if(skin==='urban'||skin==='arctic'){
    for(let i=0;i<130;i++){ctx.fillStyle=colors[i%3];ctx.fillRect(Math.floor(Math.random()*32)*8,Math.floor(Math.random()*32)*8,8,8);}
   }else{
    for(let i=0;i<58;i++){ctx.fillStyle=colors[i%3];const x=Math.random()*256,y=Math.random()*256,r=8+Math.random()*22;ctx.beginPath();ctx.ellipse(x,y,r,r*(.35+Math.random()*.55),Math.random()*3,0,Math.PI*2);ctx.fill();}
   }
   ctx.restore();
  }
  const tex=new THREE.CanvasTexture(canvas);tex.encoding=THREE.sRGBEncoding;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(2,2);tex.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());tex.needsUpdate=true;
  skinTextureCache[key]=tex;return tex;
 }
 function applyWeaponSkin(){
  const palettes={
   factory:{poly:0x444340,tan:0x685c47,metal:0x585855},
   desert:{poly:0x9a845c,tan:0xc2a06a,metal:0x6b604c},
   woodland:{poly:0x354638,tan:0x566044,metal:0x333a35},
   arctic:{poly:0xc4c8ca,tan:0x8c999d,metal:0x606a70},
   crimson:{poly:0x642c30,tan:0x4c3434,metal:0x393133},
   urban:{poly:0x343b45,tan:0x69717a,metal:0x252b32},
   gold:{poly:0x765523,tan:0xb38a32,metal:0x8e7136},
   carbon:{poly:0x202327,tan:0x383d43,metal:0x111417},
   tiger:{poly:0x9b6a24,tan:0x3c3020,metal:0x29251d}
  };
  const p=palettes[settings.skin]||palettes.factory;
  try{
   WEAPONS.forEach(w=>w.vm.group.traverse(obj=>{
    if(!obj.isMesh||!obj.material)return;
    const recolor=mat=>{
     const base=mat.userData&&mat.userData.ihSkinBase?mat.userData.ihSkinBase:mat;
     if(!base.color)return mat;
     const tint=base===POLYMER?p.poly:base===POLYTAN?p.tan:base===GUNMETAL?p.metal:null;
     if(tint===null)return mat;
     if(mat!==base&&mat.dispose)mat.dispose();
     const clone=base.clone();clone.userData.ihSkinBase=base;clone.color.setHex(tint);if(settings.skin!=='factory')clone.map=makeSkinTexture(base.map,settings.skin,base===POLYMER?'poly':base===POLYTAN?'tan':'metal');return clone;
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

 function buildProceduralMap(id){
  const group=new THREE.Group(),snow=id==='snow-base';
  const floorMat=new THREE.MeshStandardMaterial({color:snow?0xcbd3d6:0x42494d,roughness:snow?.96:.88,metalness:snow?0:.08});
  const wallMat=new THREE.MeshStandardMaterial({color:snow?0x87969d:0x596168,roughness:.9});
  const trimMat=new THREE.MeshStandardMaterial({color:snow?0x485a66:0x28343b,roughness:.72,metalness:.18});
  const coverMat=new THREE.MeshStandardMaterial({color:snow?0x9daeb4:0x6b7478,roughness:.94});
  const floor=new THREE.Mesh(new THREE.PlaneGeometry(76,76),floorMat);
  floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;group.add(floor);worldSolid.push(floor);groundMesh.push(floor);
  function box(w,h,d,x,y,z,mat,color,solid=true,walkable=true){
   const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(x,y+h/2,z);m.castShadow=true;m.receiveShadow=true;group.add(m);
   if(solid){colliders.push({minX:x-w/2,maxX:x+w/2,minY:y,maxY:y+h,minZ:z-d/2,maxZ:z+d/2});worldSolid.push(m);if(walkable&&h<=1.8)groundMesh.push(m);mapRects.push({x,z,w,d,c:color||'#626a70'});}
   return m;
  }
  function barrel(x,z){
   const m=new THREE.Mesh(new THREE.CylinderGeometry(.42,.46,1.12,12),trimMat);m.position.set(x,.56,z);m.castShadow=true;m.receiveShadow=true;group.add(m);
   colliders.push({minX:x-.46,maxX:x+.46,minY:0,maxY:1.12,minZ:z-.46,maxZ:z+.46});worldSolid.push(m);groundMesh.push(m);mapRects.push({x,z,w:.9,d:.9,c:'#343e45'});
  }
  // Strong perimeter and three connected combat lanes.
  box(76,3,1,-0,0,-37.5,wallMat,snow?'#899ba4':'#4b565d');
  box(76,3,1,0,0,37.5,wallMat,snow?'#899ba4':'#4b565d');
  box(1,3,76,-37.5,0,0,wallMat,snow?'#899ba4':'#4b565d');
  box(1,3,76,37.5,0,0,wallMat,snow?'#899ba4':'#4b565d');
  if(!snow){
   // NIGHT HARBOR: warehouse, cargo lanes, stacked containers and dock cranes.
   box(19,5,13,-24,0,-22,wallMat,'#56636b');box(18,5,13,24,0,-22,wallMat,'#56636b');
   box(10,4,8,-25,0,22,wallMat,'#56636b');box(10,4,8,25,0,22,wallMat,'#56636b');
   for(const [x,z,c] of [[-13,-10,'#8a4c35'],[-13,-2,'#496579'],[-13,6,'#8a4c35'],[13,-10,'#496579'],[13,-2,'#8a4c35'],[13,6,'#496579']]){
    box(10,2.8,3.2,x,0,z,MAT.container,c);box(10,2.8,3.2,x,2.8,z+3.7,MAT.container,c);
   }
   for(const x of [-31,31]){box(.8,11,.8,x,0,0,trimMat,'#303a40');box(14,.8,.8,x,10.2,0,trimMat,'#303a40');box(.8,7,.8,x+6,3.8,0,trimMat,'#303a40');}
   box(22,.6,3,0,0,-30,coverMat,'#778087');box(22,.6,3,0,0,30,coverMat,'#778087');
   for(const [x,z] of [[-5,-17],[5,-17],[-5,17],[5,17],[-29,12],[29,12],[-28,-5],[28,-5]])barrel(x,z);
   for(const [x,z] of [[-4,-7],[4,-7],[-4,9],[4,9],[-22,8],[22,8]])box(2,1.2,2,x,0,z,MAT.crate,'#8b7658');
  }else{
   // SNOW BASE: hangars, radar shelter, blast walls, fuel tanks and cover.
   box(22,5,14,-23,0,-22,wallMat,'#788991');box(22,5,14,23,0,-22,wallMat,'#788991');
   box(13,4,10,0,0,-29,trimMat,'#53636c');
   box(16,3.6,8,-24,0,22,wallMat,'#8799a0');box(16,3.6,8,24,0,22,wallMat,'#8799a0');
   for(const x of [-12,12]){box(3,1.6,12,x,0,-2,coverMat,'#9aaab0');box(3,1.6,12,x,0,14,coverMat,'#9aaab0');}
   for(const [x,z] of [[-30,-6],[30,-6],[-30,8],[30,8],[0,20]])barrel(x,z);
   for(const [x,z] of [[-8,-17],[8,-17],[-8,4],[8,4],[-20,10],[20,10],[-18,-4],[18,-4]])box(2.4,1.25,2.2,x,0,z,MAT.crate,'#78868b');
   // Radar mast and antenna dishes.
   box(.7,12,.7,0,0,-12,trimMat,'#485a64');
   const dish=new THREE.Mesh(new THREE.SphereGeometry(2.1,16,10,0,Math.PI*2,0,Math.PI/2),new THREE.MeshStandardMaterial({color:0x8e9ba1,metalness:.35,roughness:.55,side:THREE.DoubleSide}));
   dish.position.set(0,11,-12);dish.castShadow=true;group.add(dish);
  }
  return group;
 }
 window.ihMapRoutes={
  'night-harbor':Array.from({length:10},(_,i)=>{const x=(i%5-2)*9,z=i<5?-19:19;return [[x,z],[x+5,z+7],[x,z+14],[x-5,z+7]];}),
  'snow-base':Array.from({length:10},(_,i)=>{const x=(i%5-2)*9,z=i<5?-16:16;return [[x,z],[x+5,z+7],[x,z+14],[x-5,z+7]];})
 };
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
  const valid=['sector7','desert','night-harbor','snow-base'];
  if(!valid.includes(id)||!window.ihOriginalMapData||!window.ihOriginalMapGroup)return false;
  if(id==='desert'&&!window.ihDesertMapGroup){
   const pack=await loadDesertPack();
   for(const arr of [colliders,worldSolid,groundMesh,ceilMesh,mapRects,extraShadows])arr.length=0;
   try{window.ihDesertMapGroup=buildDesertMap(pack);scene.add(window.ihDesertMapGroup);window.ihDesertMapData=snapshotMap();}
   catch(error){restoreMapData(window.ihOriginalMapData);throw error;}
  }
  if((id==='night-harbor'||id==='snow-base')&&!window.ihExtraMapGroups?.[id]){
   for(const arr of [colliders,worldSolid,groundMesh,ceilMesh,mapRects,extraShadows])arr.length=0;
   try{
    const group=buildProceduralMap(id);scene.add(group);
    window.ihExtraMapGroups=window.ihExtraMapGroups||{};window.ihExtraMapData=window.ihExtraMapData||{};
    window.ihExtraMapGroups[id]=group;window.ihExtraMapData[id]=snapshotMap();
   }catch(error){restoreMapData(window.ihOriginalMapData);throw error;}
  }
  const data=id==='sector7'?window.ihOriginalMapData:id==='desert'?window.ihDesertMapData:window.ihExtraMapData[id];
  restoreMapData(data);
  window.ihOriginalMapGroup.visible=id==='sector7';
  if(window.ihDesertMapGroup)window.ihDesertMapGroup.visible=id==='desert';
  if(window.ihExtraMapGroups)Object.entries(window.ihExtraMapGroups).forEach(([key,group])=>group.visible=key===id);
  window.ihActiveMap=id;
  SPAWN.x=id==='sector7'?0:(id==='desert'?(window.ihDesertSpawn.x||0):0);
  SPAWN.z=id==='sector7'?24:(id==='desert'?(window.ihDesertSpawn.z||24):24);
  if(id==='desert'){scene.fog.color.setHex(0xc5b38f);scene.fog.density=0.006;}
  else if(id==='night-harbor'){scene.fog.color.setHex(0x667783);scene.fog.density=0.009;}
  else if(id==='snow-base'){scene.fog.color.setHex(0xaabdc7);scene.fog.density=0.008;}
  else{scene.fog.color.copy(originalFogColor);scene.fog.density=originalFogDensity;}
  if(typeof sunShafts!=='undefined')sunShafts.forEach(m=>m.visible=id==='sector7');
  if(typeof walkable!=='undefined'&&walkable.invalidate)walkable.invalidate();
  return true;
 }
 window.ihSwitchMap=switchMap;
 window.ihActiveMap=settings.map||'sector7';
 if(window.ihActiveMap!=='sector7'){
  window.ihMapBootLoading=true;
  const deployAtBoot=$('ihDeploy');if(deployAtBoot)deployAtBoot.disabled=true;
  switchMap(window.ihActiveMap).catch(error=>{console.warn('[Ironhold] Saved map unavailable:',error);settings.map='sector7';window.ihActiveMap='sector7';save();if($('ihMapSelect'))$('ihMapSelect').value='sector7';if($('ihMapStatus'))$('ihMapStatus').textContent='نقشه ذخیره‌شده در دسترس نبود؛ نقشه اصلی بارگذاری شد.';}).finally(()=>{window.ihMapBootLoading=false;if(deployAtBoot)deployAtBoot.disabled=false;if($('ihMapSelect'))$('ihMapSelect').disabled=false;document.querySelectorAll('.ih-map-card').forEach(card=>{card.disabled=false;const selected=card.dataset.map===window.ihActiveMap;card.classList.toggle('selected',selected);card.setAttribute('aria-pressed',String(selected));});});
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
 '<div class="ih-setrow"><label for="ihWeaponSkin">ظاهر اسلحه‌ها<small>طرح رنگی مدل‌های فعلی سلاح</small></label><select id="ihWeaponSkin"><option value="factory">کارخانه‌ای · استاندارد</option><option value="desert">بیابانی · شنی</option><option value="woodland">جنگلی · سبز</option><option value="arctic">قطبی · روشن</option><option value="crimson">قرمز · تاکتیکی</option><option value="urban">شهری · خاکستری</option><option value="gold">طلایی · ویژه</option><option value="carbon">کربن · مشکی</option><option value="tiger">تایگر · تاکتیکی</option></select><div id="ihSkinSwatches"><button type="button" data-skin="factory" aria-label="کارخانه‌ای"><span style="background:linear-gradient(135deg,#444340,#77736b)"></span></button><button type="button" data-skin="desert" aria-label="بیابانی"><span style="background:linear-gradient(135deg,#9a845c,#c2a06a)"></span></button><button type="button" data-skin="woodland" aria-label="جنگلی"><span style="background:linear-gradient(135deg,#354638,#566044)"></span></button><button type="button" data-skin="arctic" aria-label="قطبی"><span style="background:linear-gradient(135deg,#c4c8ca,#8c999d)"></span></button><button type="button" data-skin="crimson" aria-label="قرمز"><span style="background:linear-gradient(135deg,#642c30,#4c3434)"></span></button><button type="button" data-skin="urban" aria-label="شهری"><span style="background:linear-gradient(135deg,#343b45,#69717a)"></span></button><button type="button" data-skin="gold" aria-label="طلایی"><span style="background:linear-gradient(135deg,#765523,#b38a32)"></span></button><button type="button" data-skin="carbon" aria-label="کربن"><span style="background:linear-gradient(135deg,#202327,#383d43)"></span></button><button type="button" data-skin="tiger" aria-label="تایگر"><span style="background:linear-gradient(135deg,#9b6a24,#3c3020)"></span></button></div></div><div class="ih-setrow"><label for="ihTouchScale">اندازه دکمه‌های لمسی</label><output id="ihTouchScaleValue"></output><input id="ihTouchScale" type="range" min="0.75" max="1.35" step="0.05"></div>'+
 '<div class="ih-setactions"><button id="ihEditLayout" type="button">تغییر جای دکمه‌ها</button><button id="ihResetSettings" type="button">بازنشانی</button><button id="ihSaveSettings" class="primary" type="button">ذخیره تنظیمات</button><button id="ihCloseSettings" type="button">بازگشت</button></div></section>';
 document.body.appendChild(overlay);
 // Organize settings into clear, touch-friendly categories.
 const settingsPanel=$('ihSettingsPanel');
 const settingsTabs=document.createElement('nav');settingsTabs.id='ihSettingsTabs';settingsTabs.setAttribute('aria-label','دسته‌بندی تنظیمات');
 const settingsSections=document.createElement('div');settingsSections.id='ihSettingsSections';
 const sectionDefs=[
  ['graphics','گرافیک','▧'],['effects','جلوه‌ها','✦'],['display','نمایش','▣'],
  ['controls','کنترل','⌖'],['sound','صدا','♫'],['help','راهنما','؟']
 ];
 const sectionNodes={};
 sectionDefs.forEach(([id,label,icon],index)=>{
  const button=document.createElement('button');button.type='button';button.className='ih-settings-tab'+(index===0?' active':'');button.dataset.tab=id;button.innerHTML='<span>'+icon+'</span>'+label;settingsTabs.appendChild(button);
  const section=document.createElement('div');section.className='ih-settings-section'+(index===0?' active':'');section.dataset.section=id;sectionNodes[id]=section;settingsSections.appendChild(section);
  button.addEventListener('click',()=>{settingsTabs.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b===button));Object.entries(sectionNodes).forEach(([key,node])=>node.classList.toggle('active',key===id));});
 });
 const row=id=>{const el=$(id);return el?el.closest('.ih-setrow'):null;};
 sectionNodes.graphics.appendChild(row('ihQuality'));
 sectionNodes.effects.appendChild(row('ihWeaponSkin'));
 sectionNodes.controls.appendChild(row('ihSensitivity'));sectionNodes.controls.appendChild(row('ihTouchScale'));
 const displayRow=document.createElement('div');displayRow.className='ih-setrow';displayRow.innerHTML='<label for="ihBrightness">روشنایی تصویر<small>روشنایی نمای بازی</small></label><output id="ihBrightnessValue">۱۰۰٪</output><input id="ihBrightness" type="range" min="0.75" max="1.25" step="0.05" value="'+(settings.brightness||1)+'">';sectionNodes.display.appendChild(displayRow);
 const effectRow=document.createElement('div');effectRow.className='ih-setrow';effectRow.innerHTML='<label for="ihEffects">سطح جلوه‌های بصری<small>خاموش‌کردن سایه‌ها برای اجرای روان‌تر</small></label><select id="ihEffects"><option value="high">فعال</option><option value="off">کاهش جلوه‌ها</option></select>';sectionNodes.effects.appendChild(effectRow);
 const soundRow=document.createElement('div');soundRow.className='ih-setrow';soundRow.innerHTML='<label for="ihVolume">بلندی صدا<small>صدای شلیک، محیط و افکت‌ها</small></label><output id="ihVolumeValue">۸۵٪</output><input id="ihVolume" type="range" min="0" max="1" step="0.05" value="'+(settings.volume===undefined?.85:settings.volume)+'">';sectionNodes.sound.appendChild(soundRow);
 const help=document.createElement('div');help.className='ih-help-content';help.innerHTML='<h3>راهنمای کنترل بازی</h3><ul><li>جوی‌استیک سمت چپ: حرکت سرباز</li><li>کشیدن انگشت در سمت راست: چرخاندن دوربین</li><li>دکمه شلیک: تیراندازی</li><li>ADS: نشانه‌گیری دقیق</li><li>دکمه نارنجک: پرتاب نارنجک</li><li>دکمه خشاب: تعویض خشاب</li><li>دکمه انتخاب سلاح: تغییر بین سلاح‌ها</li><li>دکمه توقف: مکث و بازگشت به منو</li></ul><p>برای جابه‌جایی یا تغییر اندازه دکمه‌ها، از بخش «کنترل» گزینه تغییر جای دکمه‌ها را انتخاب کن و در پایان ذخیره چیدمان را بزن.</p>';sectionNodes.help.appendChild(help);
 const actions=settingsPanel.querySelector('.ih-setactions');
 settingsPanel.insertBefore(settingsTabs,settingsPanel.querySelector('.ih-setrow'));
 settingsPanel.insertBefore(settingsSections,actions);
 actions.querySelector('#ihEditLayout').textContent='تغییر چیدمان دکمه‌ها';
 sectionNodes.controls.appendChild(actions.querySelector('#ihEditLayout'));
 sectionNodes.controls.appendChild(actions.querySelector('#ihResetSettings'));
 actions.querySelector('#ihResetSettings').textContent='بازنشانی تنظیمات';
 // Keep save/back actions visible regardless of selected category.
 const saveButton=actions.querySelector('#ihSaveSettings'),closeButton=actions.querySelector('#ihCloseSettings');
 actions.innerHTML='';actions.append(saveButton,closeButton);
 const brightness=$('ihBrightness'),volume=$('ihVolume'),effects=$('ihEffects');
 function applyBrightness(){const v=Number(settings.brightness||1);const canvas=document.getElementById('c');if(canvas)canvas.style.filter='brightness('+v+')';if($('ihBrightnessValue'))$('ihBrightnessValue').textContent=Math.round(v*100)+'٪';}
 function applyVolume(){const v=Number(settings.volume===undefined?.85:settings.volume);window.ihSavedSfxVolume=v;if(typeof SFX!=='undefined'&&typeof SFX.setVolume==='function')SFX.setVolume(v);if($('ihVolumeValue'))$('ihVolumeValue').textContent=Math.round(v*100)+'٪';}
 if(brightness){brightness.value=settings.brightness||1;brightness.addEventListener('input',()=>{settings.brightness=Number(brightness.value);applyBrightness();});}
 if(volume){volume.value=settings.volume===undefined?.85:settings.volume;volume.addEventListener('input',()=>{settings.volume=Number(volume.value);applyVolume();});}
 if(effects){effects.value=settings.effects||'high';effects.addEventListener('change',()=>{settings.effects=effects.value;applyQuality();});}
 applyBrightness();applyVolume();
 const arsenal=document.createElement('div');arsenal.id='ihArsenalOverlay';arsenal.className='ih-settings-backdrop ih-hidden';
 arsenal.innerHTML='<section class="ih-arsenal-panel" dir="rtl"><header><div><small>LOADOUT / ARMORY</small><h2>زرادخانه</h2></div><button id="ihArsenalClose" type="button" aria-label="بستن">×</button></header><p class="ih-arsenal-note">سلاح شروع مأموریت را انتخاب کنید و ظاهر دلخواه را فعال کنید.</p><div id="ihWeaponCards" class="ih-weapon-cards"></div><div class="ih-skin-heading"><b>پوسته سلاح</b><small>انتخاب ظاهر برای تمام سلاح‌ها</small></div><div id="ihArsenalSkins" class="ih-arsenal-skins"></div><button id="ihArsenalDone" class="ih-btn ih-primary" type="button">تأیید تجهیزات</button></section>';
 document.body.appendChild(arsenal);
 const weaponCards=$('ihWeaponCards'),arsenalSkins=$('ihArsenalSkins');
 const weaponNames=['M4 Carbine','KS-12 Shotgun','P-9 Pistol','SR-7 Sniper'];
 const weaponPersian=['تفنگ تهاجمی','شات‌گان','کلت کمری','اسنایپر'];
 function refreshArsenal(){
  if(!weaponCards||!arsenalSkins)return;
  weaponCards.innerHTML='';
  WEAPONS.forEach((w,i)=>{const b=document.createElement('button');b.type='button';b.className='ih-weapon-card'+(player.weapon===i?' selected':'');b.innerHTML='<span class="ih-weapon-art"><svg viewBox="0 0 180 58" aria-hidden="true"><path d="M8 26h46l12-9h35l9 8h54v8h-48l-8 8H77l-9-8H8zM42 34l9 18h10l-5-18M117 34l-4 18h9l9-18" fill="currentColor"/><path d="M78 17v-8h16v8M18 22v-6h24" stroke="currentColor" stroke-width="4" fill="none"/></svg></span><b>'+weaponNames[i]+'</b><small>'+weaponPersian[i]+'</small><i>'+(player.weapon===i?'انتخاب‌شده':'انتخاب سلاح')+'</i>';b.addEventListener('click',()=>{player.weapon=i;updateAmmoUI();refreshArsenal();});weaponCards.appendChild(b);});
  arsenalSkins.innerHTML='';
  const palette=[['factory','استاندارد','#444340','#77736b'],['desert','بیابانی','#9a845c','#c2a06a'],['woodland','جنگلی','#354638','#566044'],['arctic','قطبی','#c4c8ca','#8c999d'],['crimson','قرمز','#642c30','#4c3434'],['urban','شهری','#343b45','#69717a'],['gold','طلایی','#765523','#b38a32'],['carbon','کربن','#202327','#383d43'],['tiger','تایگر','#9b6a24','#3c3020']];
  palette.forEach(([id,label,a,b])=>{const el=document.createElement('button');el.type='button';el.className='ih-arsenal-skin'+(settings.skin===id?' selected':'');el.innerHTML='<span style="background:linear-gradient(135deg,'+a+','+b+')"></span><b>'+label+'</b>';el.addEventListener('click',()=>{skin.value=id;skin.dispatchEvent(new Event('change'));refreshArsenal();});arsenalSkins.appendChild(el);});
 }
 function openArsenal(){refreshArsenal();arsenal.classList.remove('ih-hidden');}
 function closeArsenal(){arsenal.classList.add('ih-hidden');}
 $('ihMenuArsenal').addEventListener('click',e=>{e.preventDefault();e.stopPropagation();openArsenal();});
 $('ihArsenalClose').addEventListener('click',closeArsenal);$('ihArsenalDone').addEventListener('click',closeArsenal);
 const sens=$('ihSensitivity'),quality=$('ihQuality'),size=$('ihTouchScale'),skin=$('ihWeaponSkin');
 function refreshSkinSwatches(){document.querySelectorAll('#ihSkinSwatches button').forEach(b=>b.classList.toggle('selected',b.dataset.skin===(settings.skin||'factory')));}
 function sync(){sens.value=settings.sensitivity;$('ihSensitivityValue').textContent=Number(settings.sensitivity).toFixed(1)+'×';quality.value=settings.quality;skin.value=settings.skin||'factory';size.value=settings.touchScale;$('ihTouchScaleValue').textContent=Math.round(settings.touchScale*100)+'٪';refreshSkinSwatches();}
 sync();
 sens.addEventListener('input',()=>{settings.sensitivity=Number(sens.value);window.ihSensitivityMultiplier=settings.sensitivity;$('ihSensitivityValue').textContent=settings.sensitivity.toFixed(1)+'×';});
 quality.addEventListener('change',()=>{settings.quality=quality.value;applyQuality();});
 skin.addEventListener('change',()=>{settings.skin=skin.value;applyWeaponSkin();save();refreshSkinSwatches();});
 document.querySelectorAll('#ihSkinSwatches button').forEach(b=>b.addEventListener('click',()=>{skin.value=b.dataset.skin;skin.dispatchEvent(new Event('change'));refreshSkinSwatches();}));
 size.addEventListener('input',()=>{settings.touchScale=Number(size.value);applyScale();$('ihTouchScaleValue').textContent=Math.round(settings.touchScale*100)+'٪';});
 let fromPause=false;
 function openSettings(paused){fromPause=!!paused;sync();overlay.classList.remove('hidden');}
 function closeSettings(){overlay.classList.add('hidden');if(fromPause&&typeof G!=='undefined'&&G.paused&&$('ihPauseScreen'))$('ihPauseScreen').classList.remove('ih-hidden');fromPause=false;}
 function addButton(parent,id,paused){if(!parent)return;let b=$(id);if(!b){b=document.createElement('button');b.id=id;b.type='button';b.className='ih-btn';b.textContent='تنظیمات';parent.appendChild(b);}b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(paused)$('ihPauseScreen').classList.add('ih-hidden');openSettings(paused);});}
 addButton(start&&start.querySelector('.ih-menu'),'ihMenuSettings',false);
 addButton($('ihPauseScreen')&&$('ihPauseScreen').querySelector('.ih-menu'),'ihPauseSettings',true);
 const deploy=$('ihDeploy');
 if(deploy){
  const modeBox=document.createElement('div');modeBox.id='ihModePicker';modeBox.dir='rtl';
  modeBox.innerHTML='<label for="ihModeSelect">حالت بازی</label><select id="ihModeSelect"><option value="mission">ماموریت اصلی · ۱۰ دشمن</option><option value="survival">بقا · ۳ موج دشمن</option></select>';
  const menuOptions=$('ihMenuOptions')||deploy.parentNode;menuOptions.appendChild(modeBox);
  $('ihModeSelect').value=settings.mode||'mission';
  $('ihModeSelect').addEventListener('change',()=>{settings.mode=$('ihModeSelect').value;window.ihGameMode=settings.mode;save();});
  const mapBox=document.createElement('div');mapBox.id='ihMapPicker';mapBox.dir='rtl';
  mapBox.innerHTML='<label for="ihMapSelect">نقشه عملیات</label>'+
   '<div class="ih-map-cards">'+
   '<button type="button" class="ih-map-card" data-map="sector7" aria-pressed="false">'+
   '<svg viewBox="0 0 240 112" role="img" aria-label="پیش‌نمایش نقشه صنعتی"><rect width="240" height="112" rx="8" fill="#26343b"/><path d="M0 49H240M0 63H240" stroke="#111a20" stroke-width="15"/><path d="M0 56H240" stroke="#87939a" stroke-width="1.5" stroke-dasharray="8 8"/><rect x="12" y="10" width="46" height="28" rx="2" fill="#52616a"/><rect x="65" y="10" width="34" height="28" rx="2" fill="#b46d3e"/><rect x="145" y="10" width="78" height="28" rx="2" fill="#4d6876"/><rect x="16" y="75" width="66" height="25" rx="2" fill="#4d6876"/><rect x="91" y="75" width="42" height="25" rx="2" fill="#b46d3e"/><rect x="151" y="75" width="72" height="25" rx="2" fill="#52616a"/><path d="M112 8V40M127 72V104" stroke="#d4a15b" stroke-width="3"/><circle cx="120" cy="56" r="5" fill="#e8b34b"/></svg>'+
   '<span class="ih-map-title">Sector 7</span><span class="ih-map-sub">محوطه صنعتی · داخل برنامه</span></button>'+
   '<button type="button" class="ih-map-card" data-map="desert" aria-pressed="false">'+
   '<svg viewBox="0 0 240 112" role="img" aria-label="پیش‌نمایش نقشه پایگاه بیابانی"><rect width="240" height="112" rx="8" fill="#a88e62"/><path d="M0 55H240M120 0V112" stroke="#d7bd8b" stroke-width="12"/><path d="M0 55H240M120 0V112" stroke="#8a7656" stroke-width="1.5" stroke-dasharray="7 7"/><rect x="14" y="10" width="44" height="24" rx="2" fill="#7e6a4d"/><rect x="181" y="10" width="43" height="24" rx="2" fill="#7e6a4d"/><rect x="17" y="78" width="48" height="23" rx="2" fill="#7e6a4d"/><rect x="177" y="78" width="48" height="23" rx="2" fill="#7e6a4d"/><rect x="78" y="15" width="30" height="12" rx="2" fill="#59616a"/><rect x="132" y="84" width="30" height="12" rx="2" fill="#59616a"/><path d="M70 45H102M138 66H170" stroke="#596047" stroke-width="8" stroke-linecap="round"/><circle cx="120" cy="56" r="5" fill="#e8b34b"/></svg>'+
   '<span class="ih-map-title">Desert Outpost</span><span class="ih-map-sub">پایگاه بیابانی · دانلودی</span></button></div>'+
   '<select id="ihMapSelect" class="ih-map-select"><option value="sector7">Sector 7</option><option value="desert">Desert Outpost</option><option value="night-harbor">Night Harbor</option><option value="snow-base">Snow Base</option></select>'+
   '<small id="ihMapStatus">نقشه بیابانی پس از دریافت، روی گوشی ذخیره می‌شود.</small>'
  const extraCards='<button type="button" class="ih-map-card" data-map="night-harbor" aria-pressed="false"><svg viewBox="0 0 240 112" role="img" aria-label="نقشه بندر شبانه"><rect width="240" height="112" rx="8" fill="#263943"/><path d="M0 56H240" stroke="#667b82" stroke-width="14"/><rect x="12" y="12" width="56" height="30" fill="#8a4c35"/><rect x="83" y="12" width="60" height="30" fill="#496579"/><rect x="169" y="12" width="58" height="30" fill="#8a4c35"/><rect x="12" y="72" width="56" height="28" fill="#496579"/><rect x="83" y="72" width="60" height="28" fill="#8a4c35"/><rect x="169" y="72" width="58" height="28" fill="#496579"/><circle cx="120" cy="56" r="5" fill="#e8b34b"/></svg><span class="ih-map-title">Night Harbor</span><span class="ih-map-sub">بندر صنعتی · داخل برنامه</span></button><button type="button" class="ih-map-card" data-map="snow-base" aria-pressed="false"><svg viewBox="0 0 240 112" role="img" aria-label="نقشه پایگاه برفی"><rect width="240" height="112" rx="8" fill="#aebfc5"/><path d="M0 56H240M120 0V112" stroke="#dce6e9" stroke-width="12"/><rect x="12" y="10" width="54" height="30" fill="#647984"/><rect x="174" y="10" width="54" height="30" fill="#647984"/><rect x="12" y="72" width="54" height="30" fill="#82969e"/><rect x="174" y="72" width="54" height="30" fill="#82969e"/><rect x="90" y="14" width="60" height="18" fill="#4a5b65"/><circle cx="120" cy="56" r="5" fill="#e8b34b"/></svg><span class="ih-map-title">Snow Base</span><span class="ih-map-sub">پایگاه برفی · داخل برنامه</span></button>';
  mapBox.querySelector('.ih-map-cards').insertAdjacentHTML('beforeend',extraCards);
  menuOptions.appendChild(mapBox);
  $('ihMapSelect').value=window.ihActiveMap||'sector7';$('ihMapSelect').disabled=!!window.ihMapBootLoading;
  const mapCards=Array.from(mapBox.querySelectorAll('.ih-map-card'));
  function refreshMapCards(){mapCards.forEach(card=>{const selected=card.dataset.map===(window.ihActiveMap||'sector7');card.classList.toggle('selected',selected);card.setAttribute('aria-pressed',String(selected));});}
  mapCards.forEach(card=>{card.disabled=!!window.ihMapBootLoading;card.addEventListener('click',()=>{if(card.disabled)return;$('ihMapSelect').value=card.dataset.map;$('ihMapSelect').dispatchEvent(new Event('change'));});});
  refreshMapCards();
  $('ihMapSelect').addEventListener('change',async()=>{
   const selected=$('ihMapSelect').value,status=$('ihMapStatus');
   $('ihMapSelect').disabled=true;mapCards.forEach(card=>card.disabled=true);if(deploy)deploy.disabled=true;
   status.textContent=selected==='desert'?'در حال دریافت و بررسی فایل نقشه…':'در حال تغییر نقشه…';
   try{
    const ok=await window.ihSwitchMap(selected);if(!ok)throw new Error('تعویض نقشه انجام نشد');
    settings.map=selected;save();status.textContent=selected==='desert'?'نقشه بیابانی دانلود و روی دستگاه ذخیره شد.':'نقشه صنعتی انتخاب شد.';refreshMapCards();
   }catch(error){
    status.textContent='دانلود نقشه ناموفق بود؛ اتصال اینترنت را بررسی کن.';
    $('ihMapSelect').value=window.ihActiveMap||'sector7';refreshMapCards();
   }finally{$('ihMapSelect').disabled=false;mapCards.forEach(card=>card.disabled=false);if(deploy)deploy.disabled=false;}
  });
 }
 $('ihSaveSettings').addEventListener('click',()=>{save();closeSettings();});
 $('ihCloseSettings').addEventListener('click',closeSettings);
 $('ihResetSettings').addEventListener('click',()=>{settings={...defaults,layout:{}};window.ihSensitivityMultiplier=1;applyQuality();applyScale();applyWeaponSkin();applyBrightness();applyVolume();if(window.ihSwitchMap)window.ihSwitchMap('sector7');if($('ihMapSelect'))$('ihMapSelect').value='sector7';document.querySelectorAll(movable).forEach(el=>{el.style.left='';el.style.top='';el.style.right='';el.style.bottom='';});sync();save();});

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
