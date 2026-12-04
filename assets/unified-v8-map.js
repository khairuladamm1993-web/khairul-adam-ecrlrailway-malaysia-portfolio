/* MR-S10 P01 V4. All geographic points arrive from GIS query responses.
   No route alignment is inferred from stop order. */
import maplibregl from './p01-maplibre.js';
const $=id=>document.getElementById(id);
const mapCore=window.MRS10P01MapCore;
const publicAssetIds=new Set();
let publicIdentity=[];
const ecrlReferenceLine='mrs10-v8-ecrl-reference-alignment';
const railwayContextLayer='mrs10-v8-rail-context';
let ecrlAlignment=null,ecrlAlignmentStatus='loading';
const referenceCopy={
 ms:['Jajaran rujukan OSM · pembinaan pada snapshot · belum disahkan secara kejuruteraan','Memuatkan jajaran rujukan ECRL','Jajaran rujukan ECRL tidak tersedia','Segmen rujukan','Snapshot','Cabang · tag OSM'],
 en:['OSM reference alignment · construction at snapshot · not engineering verified','Loading ECRL reference alignment','ECRL reference alignment unavailable','Reference segment','Snapshot','Branch · OSM tag'],
 zh:['OSM 参考线路 · 快照时施工中 · 未经工程核实','正在加载 ECRL 参考线路','ECRL 参考线路不可用','参考区段','快照','支线 · OSM 标签'],
 th:['แนวอ้างอิง OSM · ก่อสร้าง ณ วันที่บันทึก · ยังไม่ยืนยันทางวิศวกรรม','กำลังโหลดแนวอ้างอิง ECRL','แนวอ้างอิง ECRL ไม่พร้อมใช้งาน','ช่วงอ้างอิง','วันที่บันทึก','ทางแยก · แท็ก OSM']
};
const referenceRetryLabels={ms:'Cuba lagi',en:'Retry',zh:'重试',th:'ลองอีกครั้ง'};
const mapLegendNotes={
 ms:'Rel peta asas · konteks OSM. Status operasi dan pengesahan geometri dinilai berasingan.',
 en:'Basemap rail · OSM context. Operating status and geometry verification are assessed separately.',
 zh:'底图铁路 · OSM 参考。运营状态与线路核实分别评估。',
 th:'รางในแผนที่ฐาน · อ้างอิง OSM สถานะเดินรถและการยืนยันแนวรางประเมินแยกกัน'
};
const catalogueLabels={ms:'Buka dalam katalog aset',en:'Open in asset catalogue',zh:'在资产目录中打开',th:'เปิดในรายการทรัพย์สิน'};
const core=window.MRS10UnifiedV4Registry, kl=window.MRS10KLRegistry,
 ampang=window.MRS10AmpangR219, ampangGIS=window.MRS10AmpangGISR219,
 integration=window.MRS10UnifiedV6Adapter,ktm=window.MRS10UnifiedV7KTM;
let singapore,physical,ecrl,ecrlUI,journeyView,ownerCalibration,masterIntelligence,threeRailways,completeSources;
let beforePrivateFocus=null;
const referenceMarkers=new Map();
let pendingRouteFocus=null,cameraIntent=0,gps,r3UI,r3Data=null,r3Gaps=null;
const openmr=window.OpenMRNetwork;
const paths=new Map();
const locales=['ms','en','zh','th'];
const i18n={
 ms:{title:'Peta Rel Bersepadu V8',desc:'Enam belas lapisan: 8 perkhidmatan V6, 6 KTM Komuter, ETS dan Ekspres Rakyat Timuran. Shuttle Timur belum diintegrasikan. Titik stesen daripada GIS awam pihak ketiga; bukan koordinat operasi atau jajaran trek.',
  all:'Semua',search:'Cari stesen, kod atau laluan',reset:'Set semula',lineup:'Turutan stesen',
  loading:'Memuatkan stesen daripada GIS awam…',offline:'Peta geografi gagal dimuatkan. Senarai stesen masih boleh digunakan.',
  partial:'GIS tidak lengkap: hanya penanda yang dipadankan dipaparkan.',complete:'Semua penanda dipadankan kepada sumber GIS awam.',
  located:'Penanda sumber GIS dipadankan',unlocated:'Tiada lokasi GIS yang disahkan untuk stesen ini.',source:'GIS awam pihak ketiga (bukan pengukuran operasi)',
  transfer:'Pertukaran penumpang',status:'penanda GIS',noResults:'Tiada padanan carian.',pending:'Menunggu sumber GIS',notTrack:'Geometri trek belum disahkan; tiada garisan palsu.',visualPending:'Data GIS dipadankan tetapi paparan peta belum disahkan.',
  rights:'Data sumber GIS: ArcGIS awam pihak ketiga · Turutan stesen: MR-S10 operator references · Basemap: OpenFreeMap / OSM · Bukan untuk operasi.',
  fail:'Ralat GIS',show:'Paparkan laluan',found:'daripada'},
 en:{title:'Unified Railway Map V8',desc:'Sixteen layers: 8 baseline services, 6 KTM Komuter services, ETS and Ekspres Rakyat Timuran. Eastern Shuttle excluded. Station points from third-party public GIS; not operational coordinates or track alignments.',
  all:'All',search:'Search station, code or service',reset:'Reset',lineup:'Station lineup',
  loading:'Loading public GIS stations…',offline:'Geographic map unavailable. The station list remains accessible.',
  partial:'GIS incomplete: only source-matched markers are shown.',complete:'All markers matched against public GIS sources.',
  located:'Source GIS marker matched',unlocated:'No verified GIS position for this station.',source:'Third-party public GIS (not an operational survey)',
  transfer:'Passenger interchange',status:'GIS markers',noResults:'No search matches.',pending:'Awaiting GIS source',notTrack:'Track geometry not verified; no fictitious lines.',visualPending:'GIS matched but map rendering not yet verified.',
  rights:'GIS data: third-party ArcGIS · Station order: MR-S10 operator references · Basemap: OpenFreeMap / OSM · Not for operations.',
  fail:'GIS error',show:'Show route',found:'of'},
 zh:{title:'综合铁路地图 V8',desc:'同时显示16个客运服务图层，不包括东海岸接驳列车。车站点位来自第三方公共 GIS，并非运营测量坐标或轨道线路。',
  all:'全部',search:'搜索车站、代码或线路',reset:'重置',lineup:'车站顺序',
  loading:'正在加载公共 GIS 车站…',offline:'地理地图不可用，但车站列表仍可使用。',
  partial:'GIS 数据不完整：仅显示来源匹配的标记。',complete:'所有标记已与公共 GIS 来源匹配。',
  located:'已匹配 GIS 标记',unlocated:'该车站尚无已核对的 GIS 位置。',source:'第三方公共 GIS（非运营测量）',
  transfer:'乘客换乘',status:'GIS 标记',noResults:'没有匹配结果。',pending:'等待 GIS 数据',notTrack:'轨道几何未经核实，不绘制虚构线路。',visualPending:'GIS 数据已匹配，但地图尚未通过显示验证。',
  rights:'GIS 来源：第三方 ArcGIS · 车站顺序：MR-S10 运营商参考资料 · 底图：OpenFreeMap / OSM · 不作运营用途。',
  fail:'GIS 错误',show:'显示线路',found:'／'},
 th:{title:'แผนที่รถไฟรวม V8',desc:'แสดง 16 ชั้นข้อมูลบริการ ไม่รวมรถรับส่งฝั่งตะวันออก จุดสถานีจาก GIS สาธารณะของบุคคลที่สาม ไม่ใช่พิกัดปฏิบัติการหรือแนวรางที่ตรวจวัด',
  all:'ทั้งหมด',search:'ค้นหาสถานี รหัส หรือเส้นทาง',reset:'รีเซ็ต',lineup:'ลำดับสถานี',
  loading:'กำลังโหลดสถานีจาก GIS สาธารณะ…',offline:'แผนที่ภูมิศาสตร์ไม่พร้อมใช้งาน แต่ยังดูรายชื่อสถานีได้',
  partial:'GIS ไม่ครบ: แสดงเฉพาะจุดที่จับคู่กับแหล่งข้อมูลได้',complete:'จับคู่หมุดทั้งหมดกับแหล่ง GIS สาธารณะแล้ว',
  located:'จับคู่หมุด GIS แล้ว',unlocated:'ยังไม่มีพิกัด GIS ที่ตรวจสอบแล้วสำหรับสถานีนี้',source:'GIS สาธารณะของบุคคลที่สาม (ไม่ใช่การสำรวจเพื่อปฏิบัติการ)',
  transfer:'จุดเปลี่ยนสายผู้โดยสาร',status:'หมุด GIS',noResults:'ไม่พบผลการค้นหา',pending:'รอข้อมูล GIS',notTrack:'ยังไม่ยืนยันแนวราง จึงไม่สร้างเส้นสมมติ',visualPending:'จับคู่ข้อมูล GIS แล้ว แต่ยังไม่ยืนยันการแสดงผลแผนที่',
  rights:'GIS: ArcGIS บุคคลที่สาม · ลำดับสถานี: MR-S10 ข้อมูลผู้ให้บริการ · แผนที่ฐาน: OpenFreeMap / OSM · ห้ามใช้เพื่อปฏิบัติการ',
  fail:'ข้อผิดพลาด GIS',show:'แสดงเส้นทาง',found:'จาก'}
};

const completeCopy={
 ms:{title:'Peta Rel Bersepadu V8.1',desc:'Malaysia dipaparkan dahulu termasuk ECRL. Malaysia · Singapura · Thailand · China. Lineup sumber, titik rujukan, trek fizikal dan skematik dibezakan.',physical:'Geometri trek bersumber',referenceCatalogue:'Katalog kod sumber',referenceNoOrder:'UNKNOWN · Rekod ini bukan turutan perkhidmatan atau geometri rel disahkan'},
 en:{title:'Unified Railway Map V8.1',desc:'Malaysia opens first, including ECRL. Malaysia · Singapore · Thailand · China. Source lineups, reference points, physical tracks and schematics remain distinct.',physical:'Sourced physical track geometry',referenceCatalogue:'Source code catalogue',referenceNoOrder:'UNKNOWN · Reference records are not a verified service order or railway geometry'},
 zh:{title:'综合铁路地图 V8.1',desc:'默认显示马来西亚及 ECRL。马来西亚 · 新加坡 · 泰国 · 中国。来源站序、参考点、实际轨道及示意图分别标注。',physical:'来源轨道几何',referenceCatalogue:'来源代码目录',referenceNoOrder:'UNKNOWN · 来源记录不代表已核实的运营站序或铁路几何'},
 th:{title:'แผนที่รถไฟรวม V8.1',desc:'เริ่มที่มาเลเซียรวม ECRL มาเลเซีย · สิงคโปร์ · ไทย · จีน แยกรายชื่อสถานี จุดอ้างอิง รางจริง และแผนผัง',physical:'แนวรางจากแหล่งข้อมูล',referenceCatalogue:'รายการรหัสจากแหล่งข้อมูล',referenceNoOrder:'UNKNOWN · รายการอ้างอิงไม่ใช่ลำดับบริการหรือแนวรางที่ยืนยันแล้ว'}
};

Object.assign(completeCopy['ms'],{"title": "OpenMR-S10 · Peta Rel Bersepadu", "desc": "MRS10: Malaysia · Singapura · Thailand termasuk ECRL. China ialah fasa berasingan. Trek bersumber dan jurang data dibezakan.", "all": "MRS10"});
Object.assign(completeCopy['en'],{"title": "OpenMR-S10 · Unified Railway Map", "desc": "MRS10: Malaysia · Singapore · Thailand including ECRL. China remains a separate phase. Sourced tracks and data gaps are distinct.", "all": "MRS10"});
Object.assign(completeCopy['zh'],{"title": "OpenMR-S10 · 综合铁路地图", "desc": "MRS10：马来西亚、新加坡、泰国与 ECRL。中国为独立阶段。来源轨道与数据缺口分别标注。", "all": "MRS10"});
Object.assign(completeCopy['th'],{"title": "OpenMR-S10 · แผนที่รถไฟรวม", "desc": "MRS10: มาเลเซีย สิงคโปร์ ไทย และ ECRL จีนเป็นระยะถัดไป แยกรางจากแหล่งข้อมูลและข้อมูลที่ขาด", "all": "MRS10"});
const state={locale:'ms',category:'MRS10',selected:'mrt-kajang',theme:'light',map:null,mapReady:false,zoomDone:false,
 results:new Map(),points:new Map(),pending:0,networkError:false,popup:null,manifest:[]};
// V8.1 owns temporary focus only; underlying registries and controls remain intact.
let pendingRestore=null;
const relationsFor=p=>completeSources.enrich(window.MRS10V81Relationships.resolve(p,state.manifest,integration,core,singapore),p,state.manifest,core.normalise);
const isMalaysia=r=>r.country==='MY'||(!r.country&&r.category!=='Singapore')||['sg-SHUTTLE_TEBRAU','sg-RTS'].includes(r.id);
const routeVisible=r=>openmr.category(r,state.category);
function ownedLayers(){return (state.map?.getStyle()?.layers||[]).filter(l=>l.id.startsWith('mrs10-v8-'))}
function layerSnapshot(){return ownedLayers().map(l=>({id:l.id,visibility:state.map.getLayoutProperty(l.id,'visibility')||'visible',filter:state.map.getFilter(l.id)||null}))}
function restoreLayers(saved){
 if(!state.map?.getLayer('mrs10-v8-geometry')){pendingRestore=saved;return}
 for(const l of saved)if(state.map.getLayer(l.id)){state.map.setLayoutProperty(l.id,'visibility',l.visibility);state.map.setFilter(l.id,l.filter)}
 pendingRestore=null;
}
const focus=window.MRS10V81Focus.create({
 capture:()=>({layers:layerSnapshot(),category:state.category,selected:state.selected,camera:cameraSnapshot(),intelligence:r3UI?.selection}),
 apply:selection=>{
  if(!state.map?.getLayer('mrs10-v8-geometry'))return;
  ecrl?.setVisibility(state.map,state.category,selection.mode);setReferenceVisibility(selection.mode);syncReferenceMarkers(selection);
  const visible=new Set(selection.routeIds);
  for(const r of state.manifest)for(const suffix of ['', '-ring','-inner','-interchange']){
   const id=layerId(r.id)+suffix;if(state.map.getLayer(id))state.map.setLayoutProperty(id,'visibility',visible.has(r.id)?'visible':'none');
  }
  const ids=selection.segmentIds||physical.segments.filter(s=>s.routeIds.some(id=>visible.has(id))).map(s=>s.segmentId);
  if(state.map.getLayer('mrs10-v8-geometry'))state.map.setFilter('mrs10-v8-geometry',['in',['get','segmentId'],['literal',ids]]);
 },
 restore:saved=>{state.category=saved.category;state.selected=saved.selected;restoreLayers(saved.layers);r3UI?.select(saved.intelligence||{routeIds:[]});if(saved.camera&&state.map){state.map.stop();state.map.jumpTo(saved.camera);state.zoomDone=true;}buildFilters();buildLegend();buildRoutes();buildLineup();setReferenceVisibility('NORMAL');syncReferenceMarkers()}
});
function cameraSnapshot(){return state.map?{center:state.map.getCenter().toArray(),zoom:state.map.getZoom(),bearing:state.map.getBearing(),pitch:state.map.getPitch(),padding:state.map.getPadding()}:null}
function closeFocus(){cameraIntent++;pendingRouteFocus=null;const panel=$('ecrl-no-point');panel.hidden=true;panel.replaceChildren();$('ecrl-gateway-return').href=mapCore.routes.gateway;if(state.popup){const old=state.popup;state.popup=null;old.remove()}focus.exit()}
function mountPopup(host,position){
 $('ecrl-no-point').hidden=true;
 const old=state.popup;state.popup=null;old?.remove();
 const popup=new maplibregl.Popup({offset:15,maxWidth:'330px',closeOnClick:false,focusAfterOpen:false}).setLngLat(position).setDOMContent(host);
 state.popup=popup;popup.on('close',()=>{if(state.popup===popup){state.popup=null;closeFocus()}});popup.addTo(state.map);const popupNode=popup.getElement();
  // On WebKit a popup control click can otherwise bubble to the map after
  // MapLibre removes the popup, reopening an underlying station/track focus.
  // Keep button handlers working while isolating popup interactions from map taps.
  popupNode.addEventListener('click',event=>event.stopPropagation());
  popupNode.classList.add('p01-map-popup');
  if(host.dataset.ecrlReferenceSegment)popupNode.classList.add('p01-v8-reference-popup');
  if(host.classList?.contains('ecrl-intelligence'))popupNode.classList.add('ecrl-popup');
  const close=popupNode.querySelector('.maplibregl-popup-close-button');
  if(close){
   close.setAttribute('aria-label',ecrl.t(state.locale,'close'));
   popupNode.querySelector('.maplibregl-popup-content').prepend(close);
   close.focus({preventScroll:true});
  }
}
function appendFocusLineup(host,routeIds){
 for(const id of routeIds){const r=state.manifest.find(r=>r.id===id);if(!r)continue;
  const patterns=r.paths||[{label:r.label,orderedStationIds:r.stops.map(s=>s.id)}];
  for(const path of patterns){const details=el('details'),summary=el('summary',null,r.label+' · '+(path.label||tr('lineup'))),list=el('ol','intelligence-lineup');
   for(const sid of path.orderedStationIds){const stop=r.stops.find(s=>s.id===sid);if(stop)list.append(el('li',null,(stop.code?stop.code+' · ':'')+stop.name))}
   summary.style.color=r.color;list.style.borderLeft='3px solid '+r.color;details.append(summary,list);host.append(details);
  }
 }
}
function tr(k){return i18n[state.locale][k]}
function say(message){$('qa-note').textContent=message}
function el(tag,cls,text){const x=document.createElement(tag);if(cls)x.className=cls;if(text!=null)x.textContent=String(text);return x}
function selectedRoutes(){return state.manifest.filter(routeVisible)}
function routeStatus(r){const d=state.results.get(r.id);return d?d.matched+'/'+r.expected:r.expected?'0/'+r.expected:'0'}
function currentCount(){return [...state.results.values()].reduce((n,r)=>n+r.matched,0)}
function showStatus(){
 const total=state.manifest.reduce((n,r)=>n+r.expected,0),ready=currentCount();
 const finished=state.pending===0;
 const view=diagnosticSnapshot();
 const canvasOk=view.mapReady&&view.styleLoaded&&view.tilesLoaded&&view.webglReady;
 const rows=Object.values(view.perRoute);
 const baselineOk=state.manifest.slice(0,4).every(r=>view.perRoute[r.id]?.present&&view.perRoute[r.id]?.rendered>0);
 const loaded=finished&&ready===total&&canvasOk&&rows.length===state.manifest.length&&rows.every(x=>x.present&&x.rendered>0);
 const message=!finished?tr('loading'):loaded?tr('complete'):
  ready!==total?tr('partial'):tr('visualPending');
 say(message+' · '+ready+'/'+total+' '+tr('status')+' · '+tr('coverageNote'));
 $('map-error').textContent=state.networkError?tr('offline'):message;
 $('map-error').hidden=!!canvasOk;
}
function findGeo(routeId,id){return state.points.get(routeId+':'+id)||null}
function buildFilters(){
 const host=$('filters');host.replaceChildren();
 for(const category of ['MRS10','Malaysia','MRT','LRT','Monorail','ERL','KTM','ETS','Intercity','Sabah','Sarawak ART','Singapore','Thailand','China','ECRL']){
  const btn=el('button',null,category==='MRS10'?'MRS10':category);
  btn.type='button';btn.setAttribute('aria-pressed',String(category===state.category));
  btn.onclick=()=>{closeFocus();state.category=category;const allowed=selectedRoutes();if(!allowed.some(x=>x.id===state.selected))state.selected=allowed[0]?.id||state.selected;
    buildFilters();buildLegend();buildRoutes();buildLineup();applyVisibility();state.zoomDone=false;fitOnce();ecrlUI?.render();};
  host.append(btn);
 }
 ecrlUI?.render();
}
function buildLegend(){
 const host=$('legend');host.replaceChildren();
 for(const r of selectedRoutes()){
  const row=el('div','legend-item'),dot=el('span','swatch'),name=el('span',null,r.label+' · '+routeStatus(r)+' · '+openmr.statusLabel(openmr.operation(r),state.locale));
  row.dataset.routeId=r.id;row.dataset.color=r.color;dot.style.background=r.color;row.append(dot,name);host.append(row);
 }
}
function buildRoutes(){
 const host=$('route-buttons');host.replaceChildren();
 for(const r of selectedRoutes()){
  const btn=el('button',null,r.label);
  btn.type='button';btn.setAttribute('aria-pressed',String(r.id===state.selected));
  btn.onclick=()=>{closeFocus();state.selected=r.id;buildRoutes();buildLineup();focusRoute(r.id)};
  btn.dataset.routeId=r.id;btn.style.borderLeft='4px solid '+r.color;host.append(btn);
 }
 if(['MRS10','China','Malaysia','Sarawak ART'].includes(state.category))for(const ref of completeSources.references.filter(r=>referenceVisible(r)&&(state.category!=='China'||r.kind!=='station'))){const btn=el('button',null,(ref.code?ref.code+' · ':'')+ref.name);btn.type='button';btn.dataset.referenceId=ref.id;btn.setAttribute('aria-pressed',String(state.selected==='reference:'+ref.id));btn.onclick=()=>showReference(ref);host.append(btn);}
}
function focusRoute(routeId){
 cameraIntent++;
 const points=[...(state.results.get(routeId)?.points||[]),...physical.segments.filter(s=>s.routeIds.includes(routeId)&&s.geometry&&($('approximate').checked||s.geometryVerification!=='SECONDARY_APPROXIMATE')).flatMap(s=>(s.geometry.type==='LineString'?s.geometry.coordinates:s.geometry.coordinates.flat()).map(coordinates=>({coordinates})))];
 if(!state.mapReady||(!state.results.has(routeId)&&points.length===0)){pendingRouteFocus=routeId;return;}
 pendingRouteFocus=null;state.zoomDone=true;state.map?.stop();
 if(focus.current.mode==='NORMAL')focus.enter({mode:'ROUTE_FOCUS',routeIds:[routeId]});r3UI?.select({routeIds:[routeId],stationId:focus.current.stationId,segmentId:focus.current.segmentId});
 if(points.length===0){const route=state.manifest.find(r=>r.id===routeId);focus.enter({mode:'STATION_FOCUS',routeIds:[routeId]});const host=el('div');host.append(el('h3',null,route.label),el('p',null,tr('unlocated')),el('p',null,route.geometryStatus||tr('serviceNotTrack')),el('p',null,route.topologyStatus||'UNKNOWN'));appendSource(host,route.source);noPointPanel(host);return;}
 if(points.length===1){state.map.easeTo({center:points[0].coordinates,zoom:11,duration:350});return}
 const c=points.map(p=>p.coordinates);
 state.map.fitBounds([[Math.min(...c.map(p=>p[0])),Math.min(...c.map(p=>p[1]))],
 [Math.max(...c.map(p=>p[0])),Math.max(...c.map(p=>p[1]))]],{padding:70,maxZoom:11.5,duration:350,bearing:state.map.getBearing(),pitch:state.map.getPitch()});
}
function focusStation(routeId,id){
 const route=state.manifest.find(x=>x.id===routeId);if(!route)return;
 cameraIntent++;pendingRouteFocus=null;state.zoomDone=true;
 const point=findGeo(routeId,id);
 if(!point){showUnlocatedStation(route,route.stops.find(s=>s.id===id));return}
 say(point.name+' · '+tr('located'));
 if(state.map)showPopup(point);

}
function buildLineup(){
 const host=$('lineup');host.replaceChildren();
 $('lineup-title').textContent=tr('lineup');
 if(state.category==='China'||state.selected.startsWith('reference:')){
  $('path-select').hidden=true;$('path-select').replaceChildren();$('path-label').textContent='';$('lineup-title').textContent='China · '+tr('referenceCatalogue');$('path-status').textContent=tr('referenceNoOrder');
  const selected=completeSources.references.find(r=>'reference:'+r.id===state.selected),refs=state.category==='China'||selected?.country==='CN'?completeSources.references.filter(r=>r.country==='CN'&&r.kind==='station'):[selected].filter(Boolean);
  if(selected?.country!=='CN'&&state.category!=='China')$('lineup-title').textContent=selected?.name||tr('lineup');
  for(const ref of refs){const li=el('li'),button=el('button',null,(ref.code?ref.code+' · ':'')+ref.name+(ref.hanzi?' · '+ref.hanzi:'')+(ref.pinyin?' · '+ref.pinyin:''));button.type='button';button.dataset.referenceId=ref.id;button.onclick=()=>showReference(ref);li.append(button);host.append(li);}return;
 }
 const route=state.manifest.find(r=>r.id===state.selected);
 if(!route){$('lineup').append(el('li',null,tr('unlocated')));return;}
 const selector=$('path-select');selector.replaceChildren();selector.hidden=!route.paths?.length;
 $('path-label').textContent=route.paths?.length?tr('direction'):'';
 let stops=route.stops;
 if(route.paths?.length){
  for(const p of route.paths){const opt=el('option',null,p.label);opt.value=p.pathId;selector.append(opt)}
  selector.value=paths.get(route.id)||route.paths[0].pathId;
  const path=route.paths.find(p=>p.pathId===selector.value)||route.paths[0];
  paths.set(route.id,path.pathId);
  stops=path.orderedStationIds.map((id,i)=>({...route.stops.find(s=>s.id===id),order:i+1}));
  selector.onchange=()=>{paths.set(route.id,selector.value);buildLineup()};
  $('path-status').textContent=(path.operatingStatus==='OPERATIONAL'?tr('operational'):tr('future'))+' · '+(route.topologyStatus.includes('PARTIAL')?tr('partialTopology'):tr('sourceTopology'))+' · '+tr('serviceNotTrack');
 }else $('path-status').textContent=tr('serviceNotTrack');
 if(route.geometryStatus)$('path-status').textContent+=' · '+route.geometryStatus+(route.colorAuthority?' · '+route.colorAuthority:'')+(route.topologyStatus?' · '+route.topologyStatus:'');
 for(const s of stops){
  const li=el('li'),btn=el('button'),left=el('span'),right=el('span');
  const point=findGeo(route.id,s.id),dot=el('span','dot');
  dot.style.background=route.color;if(!point)dot.classList.add('unlocated');
  left.append(dot,document.createTextNode(s.order+'. '+(state.locale==='th'&&s.nameTh?s.nameTh:s.name)));
  right.textContent=(s.code||'')+(!point?' · '+tr('unlocated'):'');
  btn.type='button';btn.dataset.stopId=s.id;btn.dataset.routeId=route.id;btn.append(left,right);btn.onclick=()=>focusStation(route.id,s.id);
  btn.setAttribute('aria-label',s.name+(point?' · GIS':' · '+tr('unlocated')));
  li.append(btn);host.append(li);
 }
}
function updateSearch(){
 const normal=window.MRS10CompleteSources.searchKey;
 const q=normal($('search').value),host=$('search-results');host.replaceChildren();if(state.popup)state.popup.getElement().style.visibility=q?'hidden':'';
 if(!q){host.hidden=true;return}
 host.hidden=false;
 const matches=[];
 for(const r of state.manifest){
  for(const s of r.stops){if(normal(s.name+' '+(s.nameTh||'')).includes(q)||normal(s.code).includes(q)||normal(r.label).includes(q))matches.push({r,s});}
 }
 for(const {r,s} of matches.slice(0,35)){
  const btn=el('button',null,r.label+' · '+s.name+(s.code?' ('+s.code+')':''));
  btn.type='button';btn.dataset.routeId=r.id;btn.dataset.stopId=s.id;btn.onclick=()=>{focusStation(r.id,s.id);host.hidden=true;$('search').value=''};
  host.append(btn);
 }
 const emptyRoutes=state.manifest.filter(r=>!r.stops.length&&normal(r.label).includes(q));
 for(const r of emptyRoutes){const btn=el('button',null,r.label+' · '+tr('unlocated'));btn.type='button';btn.dataset.routeId=r.id;btn.onclick=()=>{closeFocus();state.selected=r.id;buildLineup();focusRoute(r.id);host.hidden=true;$('search').value=''};host.append(btn);}
 const references=completeSources.references.filter(r=>normal([r.name,r.code,r.hanzi,r.pinyin].filter(Boolean).join(' ')).includes(q));
 for(const ref of references){const btn=el('button',null,(ref.code?ref.code+' · ':'')+ref.name);btn.type='button';btn.dataset.referenceId=ref.id;btn.onclick=()=>{showReference(ref);host.hidden=true;$('search').value=''};host.append(btn);}
 const rawQuery=$('search').value;
 const group=mapCore.facilitySearchType(rawQuery);
 const shared=mapCore.findPublicAssets(publicIdentity,rawQuery)
  .filter(row=>group||row.type==='DEPOT').map(({assetId})=>ecrl.get(assetId)).filter(Boolean);
 const legacy=group&&publicIdentity.length?[]:
  [...(ecrl?.search(q)||[]),...(masterIntelligence?.endpoints.filter(e=>normal(e.officialName+' '+e.assetId).includes(q))||[])];
 const infrastructure=[...new Map([...shared,...legacy].map(asset=>[asset.assetId,asset])).values()];
 for(const asset of infrastructure.slice(0,35)){
  const name=asset.officialName||asset.historicalName;
  const label=asset.plCode?[asset.plCode,name].join(' · '):asset.assetType==='DEPOT'?name:[name,asset.assetId].join(' · ');
  const btn=el('button',null,'ECRL · '+label);
  btn.type='button';
  btn.dataset.ecrlIdentity=asset.assetId;
  btn.onclick=()=>{showInfrastructure(asset.assetId,true);host.hidden=true;$('search').value=''};
  host.append(btn);
 }
 if(!matches.length&&!infrastructure.length&&!references.length&&!emptyRoutes.length)host.append(el('p',null,tr('noResults')));
}
function handleSearchKeys(event){
 const input=$('search'),results=$('search-results');
 if(results.hidden||event.isComposing||event.defaultPrevented)return;
 if(event.key==='Escape'){
  event.preventDefault();
  input.value='';
  updateSearch();
  input.focus({preventScroll:true});
  return;
 }
 if(event.key!=='ArrowDown'&&event.key!=='ArrowUp')return;
 const buttons=Array.from(results.querySelectorAll('button'));
 if(!buttons.length)return;
 const index=buttons.indexOf(event.target);
 const next=event.target===input
  ? (event.key==='ArrowDown'?buttons[0]:buttons.at(-1))
  : (event.key==='ArrowDown'?buttons[index+1]:(buttons[index-1]||input));
 event.preventDefault();
 next?.focus();
}
function renderOpenMRIntelligence(){
 const host=$('cross-border-content');if(!host||!completeSources)return;host.replaceChildren();
 const rows=completeSources.thailand.links.map(l=>({name:l.from+' ↔ '+(l.to||l.externalRef),kind:l.type,status:l.status,note:l.note,urls:l.sourceUrls}));
 for(const r of singapore.relations||[])rows.push({name:r.from+' ↔ '+r.to,kind:r.type,status:r.routeId==='RTS'?'UNDER_CONSTRUCTION · target Feb 2027 (pinned source)':r.routeId==='SHUTTLE_TEBRAU'?'OPERATIONAL (pinned source)':'TRANSFER / AREA REFERENCE',note:'No inferred through-track or through-train. Physical route mapping requires independent source evidence.',urls:[r.sourceUrl]});
 for(const row of rows){const d=el('details'),summary=el('summary',null,row.name+' · '+row.status);d.append(summary,el('p',null,row.kind),el('p',null,row.note));for(const url of row.urls||[])appendSource(d,url);host.append(d);}
 const labels=['OPERATIONAL','UNDER_CONSTRUCTION','PLANNED','MR_S10_PROPOSAL'].map((k,i)=>['━','┄','┈','◇'][i]+' '+openmr.statusLabel(k,state.locale));$('network-status-key').textContent=labels.join(' · ')+' · ★ '+({ms:'Pertukaran (merah) · gelang pelbagai warna = pelbagai perkhidmatan',en:'Interchange (red) · multicolour ring = multiple services',zh:'红色星号=换乘 · 多色环=多条线路',th:'ดาวสีแดง=จุดเปลี่ยนรถ · วงแหวนหลายสี=หลายเส้นทาง'}[state.locale]||'Interchange')+' · '+mapLegendNotes[state.locale];
}
function labelFullscreen(){
 const button=$('map-fullscreen');
 const labels={ms:['Skrin penuh','Keluar daripada skrin penuh'],en:['Fullscreen','Exit fullscreen'],zh:['全屏','退出全屏'],th:['เต็มหน้าจอ','ออกจากโหมดเต็มหน้าจอ']};
 const label=labels[state.locale][button.getAttribute('aria-pressed')==='true'?1:0];
 button.setAttribute('aria-label',label);
 button.title=label;
}
function applyLanguage(){
 Object.assign(i18n[state.locale],completeCopy[state.locale]);
 document.documentElement.lang=state.locale==='zh'?'zh-Hans':state.locale;
 applyBasemapLanguage();
 gps?.label();r3UI?.render();renderOpenMRIntelligence();$('details-toggle').setAttribute('aria-label',tr('mapDetails'));labelFullscreen();
 $('title').textContent=tr('title');$('description').textContent=tr('desc');
 $('lineup-title').textContent=tr('lineup');$('search').placeholder=tr('search');
 $('reset').textContent=tr('reset');$('language').textContent=state.locale==='ms'?'BM':state.locale==='en'?'EN':state.locale==='zh'?'中文':'ไทย';
 $('attribution').textContent=tr('rights');$('approximate-label').textContent=tr('approximate');geometryStatus();
 buildFilters();buildLegend();buildRoutes();buildLineup();updateSearch();showStatus();ecrlUI?.render();journeyView?.render();
}
function geoJSON(){
 return core.toGeoJSON(state.manifest.map(r=>state.results.get(r.id)));
}
let labelLocale=null;
function applyBasemapLanguage(){
 if(labelLocale===state.locale||!state.map?.isStyleLoaded())return;
 mapCore.localizeRailwayBasemap(state.map,state.locale);
 labelLocale=state.locale;
}
function syncRailwayBasemap(){
 const map=state.map;
 if(mapCore.installRailwayContext(map,railwayContextLayer,state.theme,{urban:true}))setReferenceVisibility(focus.current.mode);
 applyBasemapLanguage();
}
const srcId=id=>'mrs10-v8-source-'+id;
const layerId=id=>'mrs10-v8-'+id;
function updateMapLayer(){
 const map=state.map;
 if(!map||!map.isStyleLoaded())return;
 try{
  syncRailwayBasemap();
  installGeometry();
  for(const r of state.manifest){
   const source=srcId(r.id),lid=layerId(r.id);
   const data=core.toGeoJSON([state.results.get(r.id)]);
   for(const f of data.features){const p=findGeo(r.id,f.properties.id),relation=p?relationsFor(p):null;f.properties.interchange=!!relation?.isInterchange;const palette=relation?.isInterchange?registerSharedPalette(relation.routeIds):null;if(palette)f.properties.sharedPalette=palette;f.properties.future=!!p?.status&&p.status!=='OPERATIONAL';f.properties.pending=!p?.provenance?.startsWith('OFFICIAL_KTMB_GTFS');}
   if(!map.getSource(source))map.addSource(source,{type:'geojson',data});
   else map.getSource(source).setData(data);
   if(!map.getLayer(lid))map.addLayer({id:lid,type:'circle',source,
    paint:{
     'circle-color':'rgba(255,255,255,0.05)',
     'circle-radius':r.id==='erl-klia-ekspres'?
       ['interpolate',['linear'],['zoom'],3,3.5,7,7,11,13,14,16]:
       r.id==='erl-klia-transit'?['interpolate',['linear'],['zoom'],3,2,7,3.6,11,7,14,9.5]:
       ['interpolate',['linear'],['zoom'],3,2,7,4,11,8.5,14,11],
     'circle-stroke-color':r.color,
     'circle-stroke-width':0,
     'circle-opacity':r.operationalStatus&&r.operationalStatus!=='OPERATIONAL'?0.35:1
    }});
  }
  installInnerDots();ecrl?.install(map);ownerCalibration?.install();
  mapCore.installReferenceAlignment(map,ecrlReferenceLine,ecrlAlignment,state.theme,ecrl?.namespace+'-ring');
  applyVisibility();if(pendingRestore)restoreLayers(pendingRestore);setReferenceVisibility(focus.current.mode);
 }catch(e){
  state.networkError=true;
  $('map-error').hidden=false;
  $('map-error').textContent=tr('offline');
  console.error('V8_MAP_LAYER_INSTALL_FAILED',e);
 }
}
function applyVisibility(){
 if(focus.current.mode!=='NORMAL'){focus.reapply();return}
 if(!state.map?.getLayer('mrs10-v8-geometry'))return;
 for(const r of state.manifest){
  const id=layerId(r.id);
  if(state.map.getLayer(id+'-interchange'))state.map.setLayoutProperty(id+'-interchange','visibility',routeVisible(r)?'visible':'none');
  if(state.map.getLayer(id+'-ring'))state.map.setLayoutProperty(id+'-ring','visibility',routeVisible(r)?'visible':'none');
  if(state.map.getLayer(id+'-inner'))state.map.setLayoutProperty(id+'-inner','visibility',routeVisible(r)?'visible':'none');
  if(state.map.getLayer(id))state.map.setLayoutProperty(id,'visibility',
   routeVisible(r)?'visible':'none');
 }
 applyGeometryVisibility();ecrl?.setVisibility(state.map,state.category);setReferenceVisibility('NORMAL');ownerCalibration?.visibility();syncReferenceMarkers();
}
function compactSourceDetails(host){const details=el('details','openmr-source-details'),summary=el('summary',null,'Source details · Provenance');details.append(summary);const children=[...host.children];for(const child of children.slice(3))if(!child.classList.contains('shared-services'))details.append(child);host.append(details);}
function showPopup(point){
 if(!state.map)return;cameraIntent++;pendingRouteFocus=null;state.zoomDone=true;
 const relationship=relationsFor(point);
 focus.enter({mode:relationship.isInterchange?'INTERCHANGE_FOCUS':'STATION_FOCUS',routeIds:[point.routeId],stationId:point.id});
 state.selected=point.routeId;buildRoutes();buildLineup();
 const route=state.manifest.find(r=>r.id===point.routeId);
 const container=el('div');
 container.append(el('h3',null,tr(relationship.isInterchange?'interchangeIntelligence':'stationIntelligence')));
 container.append(el('strong',null,point.name),el('p','openmr-route-identity',route.label+(point.code?' · '+point.code:'')+' · '+openmr.statusLabel(openmr.operation(route),state.locale)),
  el('p',null,point.provenance?.startsWith('OFFICIAL_KTMB_GTFS')?
  'KTMB GTFS rasmi · koordinat hentian, bukan geometri trek':point.provenance?.startsWith('SECONDARY_ARCGIS_KTM')?
  'GIS awam sekunder · titik stesen, bukan pengukuran operasi':point.provenance||tr('source')));
 container.style.borderLeft='4px solid '+route.color;
 if(route.decoder?.startsWith('KTM_'))appendSource(container,point.sourceUrl||route.source);
 if(route.decoder==='COMPLETE_SOURCE'){appendSource(container,point.sourceUrl||route.source);container.append(el('p',null,(point.gisDecision||point.status||'SOURCE_REFERENCE')+' · '+route.geometryStatus));for(const link of completeSources.thailand.links.filter(l=>l.from===point.id||l.to===point.id)){container.append(el('p',null,link.type+' · '+link.status+' · '+link.note));for(const url of link.sourceUrls||[])appendSource(container,url);}}
 if(route.decoder==='SG'){container.append(el('p',null,point.status==='OPERATIONAL'?tr('operational'):tr('future')),el('p',null,tr('secondaryPoint')));appendSource(container,point.sourceUrl);appendSGTransfers(container,point);}
 if(route.sgId==='CHANGI_APM'){const text=threeRailways.copy(state.locale);for(const k of ['areas','point','noJewel'])container.append(el('p',null,text[k]));appendSource(container,threeRailways.sources.guideway);}
 const transfers=relationship.members.map(m=>({route:m.route,stop:m.stop,relation:m.type}));
 if(transfers.length){
  const shared=el('div','shared-services');shared.append(el('strong',null,tr('transfer')));
  for(const {route:service,stop,relation} of transfers){
   const btn=el('button','service-change',service.label+
    (relation==='PEDESTRIAN_CONNECTION'?' · walk':''));
   const dot=el('span','swatch');dot.style.background=service.color;
   btn.dataset.routeId=service.id;btn.prepend(dot);btn.onclick=()=>focusStation(service.id,stop.id);
   shared.append(btn);
  }
  container.append(shared);
 }
 for(const rel of relationship.relations){container.append(el('p',null,rel.type+' · '+rel.status+(rel.name?' · '+rel.name:'')));appendSource(container,rel.sourceUrl)}
 container.append(el('p',null,tr('serviceNotTrack')));appendFocusLineup(container,relationship.routeIds);
 compactSourceDetails(container);mountPopup(container,point.coordinates);focusRoute(point.routeId);
}
function referenceVisible(ref){return openmr.reference(ref,state.category);}
function syncReferenceMarkers(selection=focus.current){
 if(!state.map||!completeSources)return;
 for(const ref of completeSources.references.filter(r=>r.coordinates)){
  const visible=selection.mode==='NORMAL'?referenceVisible(ref):selection.referenceId===ref.id;
  if(!visible){referenceMarkers.get(ref.id)?.remove();referenceMarkers.delete(ref.id);continue;}
  if(!referenceMarkers.has(ref.id)){const button=el('button','source-facility-pin',ref.icon);button.type='button';button.dataset.referenceId=ref.id;button.setAttribute('aria-label',ref.name);button.onclick=()=>showReference(ref);referenceMarkers.set(ref.id,new maplibregl.Marker({element:button,anchor:'bottom'}).setLngLat(ref.coordinates).addTo(state.map));}
 }
}
function noPointPanel(host){const old=state.popup;state.popup=null;old?.remove();const panel=$('ecrl-no-point');panel.replaceChildren();const close=el('button',null,'×');close.type='button';close.setAttribute('aria-label',ecrl.t(state.locale,'close'));close.onclick=closeFocus;panel.append(close,host);panel.hidden=false;close.focus({preventScroll:true});}
function showReference(ref){if(!ref)return;cameraIntent++;pendingRouteFocus=null;state.zoomDone=true;focus.enter({mode:'REFERENCE_FOCUS',routeIds:[],referenceId:ref.id});state.selected='reference:'+ref.id;buildRoutes();buildLineup();const host=el('div','source-reference');host.dataset.referenceId=ref.id;host.append(el('h3',null,(ref.code?ref.code+' · ':'')+ref.name));for(const value of [ref.hanzi,ref.pinyin,ref.status,ref.geometryStatus])if(value)host.append(el('p',null,value));appendSource(host,ref.sourceUrl);if(ref.coordinates){mountPopup(host,ref.coordinates);state.map.easeTo({center:ref.coordinates,zoom:12,duration:250});}else{host.append(el('p',null,tr('unlocated')));noPointPanel(host);}}
function showUnlocatedStation(route,stop){if(!stop)return;focus.enter({mode:'STATION_FOCUS',routeIds:[route.id],stationId:stop.id});state.selected=route.id;buildRoutes();buildLineup();const host=el('div');host.dataset.unlocatedStation=stop.id;host.append(el('h3',null,stop.name),el('p',null,route.label),el('p',null,tr('unlocated')),el('p',null,stop.locationStatus||route.geometryStatus||'UNKNOWN'));appendSource(host,stop.sourceUrl||route.source);noPointPanel(host);}

function showInfrastructure(assetId,moveCamera=false,referenceOnly=false){
 const asset=ecrl?.get(assetId)||masterIntelligence?.endpoints.find(e=>e.assetId===assetId);if(!asset)return;cameraIntent++;pendingRouteFocus=null;
 if(!referenceOnly)state.zoomDone=true;
 const host=ecrlUI.content(assetId),officialRef=referenceOnly?null:ecrl.reference(assetId),ownerRef=referenceOnly?null:ownerCalibration?.reference(assetId);
 const publicId=publicAssetIds.has(assetId)?assetId:null;
 $('ecrl-gateway-return').href=mapCore.assetHref('gateway',publicId);
 if(publicId){
  const link=el('a',null,catalogueLabels[state.locale]);
  link.href=mapCore.assetHref('ecrl',publicId);
  link.target='_top';
  host.append(link);
 }
 const ref=officialRef||ownerRef,visible=Boolean(ref&&(ownerRef||ecrl.flags[ref.kind]));
 if(ownerRef&&!officialRef){
  if(!beforePrivateFocus)beforePrivateFocus=cameraSnapshot();
  const label={ms:'Rujukan koordinat diluluskan Owner · bukan lokasi jajaran fizikal yang disahkan',
  en:'Owner-approved coordinate reference · not a survey-verified railway location',
  zh:'Owner 已批准的坐标参考 · 非测量核实的铁路位置',
  th:'พิกัดอ้างอิงที่เจ้าของอนุมัติ · ไม่ใช่ตำแหน่งรางที่ยืนยันด้วยการสำรวจ'};
  const note=document.createElement('p');note.className='ecrl-owner-coordinate-warning';
  note.textContent=(label[state.locale]||label.en)+' · '+ownerRef.locationConfidence;
  host.append(note);
 }
 focus.enter({mode:'INFRASTRUCTURE_FOCUS',routeIds:[],assetId,referenceOnly});r3UI?.select({assetIds:[assetId],contexts:['ECRL']});
 if(moveCamera&&visible&&state.map)state.map.easeTo({center:ref.coordinates,zoom:Math.max(state.map.getZoom(),12.5),duration:300});
 if(visible&&state.map){mountPopup(host,ref.coordinates)}
 else noPointPanel(host);
}
function gatewaySessionHost(){
 try{
  const gateway=new URL('./gateway.html',location.href);
  if(parent!==window&&parent.location.origin===gateway.origin&&parent.location.pathname===gateway.pathname)return parent;
 }catch(_){/* A cross-origin frame has no trusted Gateway session. */}
 return null;
}
function bindOwnerReference(sessionHost){
 const panel=$('owner-pl-reference'),input=$('owner-pl-file'),clear=$('owner-pl-clear'),status=$('owner-pl-status');
 const update=()=>{
  panel.hidden=!ownerCalibration.isAuthorized;
  clear.hidden=!ownerCalibration.count;
  if(panel.hidden){input.value='';status.textContent='';}
 };
 input.addEventListener('change',async()=>{
  const file=input.files[0];
  input.value='';
  if(!file)return;
  const result=await ownerCalibration.importFile(file);
  if(ownerCalibration.isAuthorized&&result!=='STALE')status.textContent=result==='LOADED'?
   '3 rujukan R57 dimuat dalam sesi ini / 3 R57 references loaded for this session.':
   'Fail rujukan R57 tidak dapat disahkan / R57 reference file could not be verified.';
  update();
 });
 clear.addEventListener('click',()=>{ownerCalibration.clear();status.textContent='';update()});
 sessionHost?.addEventListener('railway-access-change',update);
 window.addEventListener('pagehide',event=>{if(!event.persisted)sessionHost?.removeEventListener('railway-access-change',update)});
 window.addEventListener('pagehide',()=>{status.textContent='';update()});
 update();
}
function fitOnce(){
 if(state.zoomDone||!state.mapReady)return;
 if(state.pending>0)return;
 const coords=[...state.points.values()].filter(p=>routeVisible(state.manifest.find(r=>r.id===p.routeId))).map(p=>p.coordinates);
 if(['MRS10','Malaysia','All','ECRL'].includes(state.category))coords.push(...ecrl.refs.filter(r=>ecrl.flags[r.kind]).map(r=>r.coordinates));
 coords.push(...completeSources.references.filter(r=>referenceVisible(r)&&r.coordinates).map(r=>r.coordinates));
 if(coords.length===1){state.map.easeTo({center:coords[0],zoom:11,duration:300});state.zoomDone=true;return;}
 if(coords.length<2)return;
 const minX=Math.min(...coords.map(p=>p[0])),maxX=Math.max(...coords.map(p=>p[0])),
 minY=Math.min(...coords.map(p=>p[1])),maxY=Math.max(...coords.map(p=>p[1]));
 state.map.fitBounds([[minX,minY],[maxX,maxY]],{padding:45,maxZoom:12,duration:400});
 state.zoomDone=true;
}
function startMap(){
 try{
  state.map=new maplibregl.Map({container:'map',style:styleURL(),center:[101.69,3.13],zoom:10.1,
   bearing:0,pitch:0,attributionControl:{compact:true}});
  gps=window.OpenMRGPS.create({map:state.map,maplibregl,button:$('my-location'),clearButton:$('gps-clear'),message:$('gps-status'),getLocale:()=>state.locale,onRequest:()=>{pendingRouteFocus=null;state.zoomDone=true;return ++cameraIntent;},canCenter:intent=>intent===cameraIntent});
  window.addEventListener('pagehide',e=>{if(!e.persisted)gps.dispose()});
  state.map.addControl(new maplibregl.NavigationControl({showCompass:true}),'top-right');
  state.map.on('dragstart',()=>{cameraIntent++;pendingRouteFocus=null;state.zoomDone=true;});
  state.map.on('zoomend',()=>ecrlUI?.syncSchematic());
  state.map.on('style.load',()=>{
   state.mapReady=true;state.networkError=false;labelLocale=null;
   // The style can accept its context layer before the map finishes loading tiles.
   syncRailwayBasemap();
   updateMapLayer();showStatus();
  });
  state.map.on('load',()=>{
   state.mapReady=true;updateMapLayer();if(pendingRouteFocus)focusRoute(pendingRouteFocus);fitOnce();showStatus();
  });
  state.map.on('idle',()=>{
    // Safari/WebKit and Chromium can reach loaded style without a second 'load'
    // event after setStyle(). Never gate recovery on stale mapReady=false.
    if(state.map.isStyleLoaded()){
     state.mapReady=true;
     const missing=state.manifest.some(route=>
      !state.map.getSource(srcId(route.id))||!state.map.getLayer(layerId(route.id)))||(ecrl&&!ecrl.snapshot(state.map).layersPresent);
     if((state.points.size&&missing)||(ecrlAlignment&&!state.map.getLayer(ecrlReferenceLine))){updateMapLayer();fitOnce();}
     else syncRailwayBasemap();
    }
    if(pendingRestore)restoreLayers(pendingRestore);
    showStatus();
   });
   state.map.on('error',()=>{if(!state.mapReady){state.networkError=true;showStatus()}});
  const selectMapPoint=e=>{
   if(!state.mapReady)return;
   state.lastTap={x:e.point.x,y:e.point.y,time:Date.now()};
   // Screen-space hit testing uses the same source points as the rendered icons.
   // It is never used to infer railway connectivity or interchange membership.
   const candidates=[...state.points.values()].filter(p=>state.map.getLayer(layerId(p.routeId))&&state.map.getLayoutProperty(layerId(p.routeId),'visibility')!=='none').map(p=>{const q=state.map.project(p.coordinates);return {point:p,distance:Math.hypot(q.x-e.point.x,q.y-e.point.y)}}).filter(p=>p.distance<=18).sort((a,b)=>a.distance-b.distance);
   const infrastructure=ecrl?.hit(state.map,e.point),ownerLoop=ownerCalibration?.hit(e.point);
   const closest=[...(infrastructure?[{assetId:infrastructure.assetId,distance:infrastructure.distance}]:[]),
     ...(ownerLoop?[{assetId:ownerLoop.ref.assetId,distance:ownerLoop.distance}]:[])].sort((a,b)=>a.distance-b.distance)[0];
   if(closest&&(!candidates.length||closest.distance<candidates[0].distance)){showInfrastructure(closest.assetId);return}
   const point=candidates[0]?.point;
   state.lastTap.stationId=point?.id||null;
   if(!point){if(!showTrackAt(e))showReferenceAlignmentAt(e);return;}
   showPopup(point);
  };
  let touchTap=null;
  state.map.on('click',e=>{
   if(touchTap&&Date.now()-touchTap.time<650&&Math.hypot(e.point.x-touchTap.x,e.point.y-touchTap.y)<16)return;
   selectMapPoint(e);
  });
  // A short single-pointer tap is distinct from drag/pinch. Native MapLibre
  // click can be suppressed by touch gesture arbitration on Chromium Android.
  const canvas=state.map.getCanvas(),tracker=window.MRS10V81Focus.tapTracker();
  canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='touch')tracker.down(e)});
  canvas.addEventListener('pointermove',e=>{if(e.pointerType==='touch')tracker.move(e)});
  canvas.addEventListener('pointercancel',e=>tracker.cancel(e));
  canvas.addEventListener('pointerup',e=>{
   if(e.pointerType!=='touch'||!tracker.up(e))return;
   const rect=canvas.getBoundingClientRect(),point={x:e.clientX-rect.left,y:e.clientY-rect.top};
   touchTap={...point,time:Date.now()};selectMapPoint({point,lngLat:state.map.unproject([point.x,point.y])});
  });
 }catch(e){state.networkError=true;showStatus()}
}
function styleURL(){return 'https://tiles.openfreemap.org/styles/'+(state.theme==='dark'?'dark':'positron')}
function reset(){
 closeFocus();r3UI?.select({routeIds:[]});r3UI?.setMode('network');
 state.category='MRS10';for(const k of Object.keys(ecrl.flags))ecrl.flags[k]=true;state.map?.stop();state.map?.jumpTo({bearing:0,pitch:0});state.selected='mrt-kajang';$('search').value='';$('search-results').hidden=true;
 buildFilters();buildLegend();buildRoutes();buildLineup();applyVisibility();
 state.zoomDone=false;fitOnce();ecrlUI?.render();
}
async function fetchRoute(route){
 if(route.decoder==='COMPLETE_SOURCE')return completeSources.fetchRoute(route);
 if(route.decoder==='SG')return singapore.fetchRoute(route);
 if(route.decoder?.startsWith('KTM_'))return ktm.fetchRoute(route);
 if(route.decoder)return integration.fetchRoute(route);
 const response=await fetch(route.source,{mode:'cors',credentials:'omit',cache:'no-store'});
 if(!response.ok)throw new Error('HTTP_'+response.status);
 const raw=await response.json();
 return core.decodeArcgis(route,raw,ampangGIS,ampang);
}
async function loadGIS(){
 state.pending=state.manifest.length;showStatus();
 await Promise.all(state.manifest.map(async route=>{
  try{
   const result=await fetchRoute(route);
   state.results.set(route.id,result);
   for(const p of result.points)state.points.set(p.routeId+':'+p.id,p);
  }catch(e){
   state.results.set(route.id,{ok:false,reason:String(e?.message||e),matched:0,expected:route.expected,points:[]});
  }finally{
   state.pending--;buildLegend();buildLineup();updateMapLayer();if(pendingRouteFocus===route.id)focusRoute(route.id);showStatus();
  }
 }));
 r3UI?.refresh();fitOnce();
}
async function init(){
 try{completeSources=await window.MRS10CompleteSources.load();singapore=await window.MRS10V8Singapore.load();physical=await fetch('./data/unified-v8/physical-network.json').then(r=>{if(!r.ok)throw Error('GEOMETRY_HTTP_'+r.status);return r.json()});window.MRS10V8Geometry.validate(physical);threeRailways=await window.MRS10ThreeRailways.load(window.MRS10V8Geometry);threeRailways.apply(singapore);physical={...physical,nodes:[...physical.nodes,...threeRailways.nodes],segments:[...physical.segments,...threeRailways.segments]};window.MRS10V8Geometry.validate(physical);state.manifest=[...core.loadManifest(kl,ampang),...integration.routes(),...ktm.routes(),...singapore.routes(),...completeSources.routes()]}catch(e){$('map-error').textContent='Registry: '+e.message;return}
 const {adapter,master,dataContract}=mapCore.createEcrlContext();
 try{
  publicIdentity=mapCore.publicAssetIdentity(dataContract,adapter);
  for(const {assetId} of publicIdentity)publicAssetIds.add(assetId);
 }catch{/* Keep V8 available when the public projection is unavailable. */}
 ecrl=adapter;masterIntelligence=master;
 ecrlUI=window.MRS10ECRLIntegrationUI.create(ecrl,{master:masterIntelligence,dataContract,getLocale:()=>state.locale,getCategory:()=>state.category,getZoom:()=>state.map?.getZoom()??0,onSelect:id=>showInfrastructure(id,true),onFlags:(kind,enabled)=>{closeFocus();if(kind==='ALL')for(const key of Object.keys(ecrl.flags))ecrl.flags[key]=enabled;else ecrl.flags[kind]=enabled;applyVisibility();ecrlUI.render()}});
 journeyView=window.MRS10JourneyView.create({host:$('journey-foundation'),stations:ecrl.stations,getLocale:()=>state.locale});
 // Preview remains public-only; a separately authenticated RailwayAccess session is
 // required for the Owner map to show canonical approved PL references.
 $('details-toggle').addEventListener('click',()=>{const expanded=$('details-toggle').getAttribute('aria-expanded')!=='true';$('details-toggle').setAttribute('aria-expanded',String(expanded));$('map-details').hidden=!expanded});
 $('ecrl-reference-retry').addEventListener('click',()=>{if(ecrlAlignmentStatus==='error')void loadReferenceAlignment()});
 $('approximate').addEventListener('change',()=>{closeFocus();installGeometry();applyVisibility();geometryStatus()});
 $('search').addEventListener('input',updateSearch);
 $('search').addEventListener('keydown',handleSearchKeys);
 $('search-results').addEventListener('keydown',handleSearchKeys);
 $('search-results').addEventListener('click',event=>{
  if(event.detail===0&&event.target.closest('button'))$('search').focus({preventScroll:true});
 });
 $('reset').addEventListener('click',reset);
 const fullscreenBox=document.querySelector('.mapbox'),fullscreenButton=$('map-fullscreen');let nativeFullscreen=false,fullscreenBusy=false;
 const fullState=on=>{fullscreenBox.classList.toggle('is-fullscreen',on);fullscreenButton.setAttribute('aria-pressed',String(on));labelFullscreen();requestAnimationFrame(()=>state.map?.resize());};
 fullscreenButton.onclick=async()=>{
  if(fullscreenBusy)return;fullscreenBusy=true;fullscreenButton.disabled=true;
  const on=fullscreenBox.classList.contains('is-fullscreen');
  try{if(on){fullState(false);nativeFullscreen=false;if(document.fullscreenElement)try{await document.exitFullscreen?.();}catch{fullState(Boolean(document.fullscreenElement));}}
  else{fullState(true);if(fullscreenBox.requestFullscreen)try{await fullscreenBox.requestFullscreen();nativeFullscreen=Boolean(document.fullscreenElement);}catch{nativeFullscreen=false;}}}
  finally{fullscreenBusy=false;fullscreenButton.disabled=false;requestAnimationFrame(()=>state.map?.resize());}
 };
 document.addEventListener('fullscreenchange',()=>{if(nativeFullscreen&&document.fullscreenElement!==fullscreenBox){nativeFullscreen=false;fullState(false);fullscreenButton.focus({preventScroll:true});}state.map?.resize();});
 document.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||event.defaultPrevented||fullscreenBusy||document.fullscreenElement||!fullscreenBox.classList.contains('is-fullscreen'))return;
  event.preventDefault();
  fullState(false);
  fullscreenButton.focus({preventScroll:true});
 });
 $('language').addEventListener('click',()=>{state.locale=locales[(locales.indexOf(state.locale)+1)%4];applyLanguage();if(focus.current.mode==='INFRASTRUCTURE_FOCUS'){showInfrastructure(focus.current.assetId,false,focus.current.referenceOnly)}else if(state.popup){closeFocus()}});
 $('theme').addEventListener('click',()=>{
  state.theme=state.theme==='dark'?'light':'dark';
  document.documentElement.dataset.theme=state.theme;
  if(state.map){state.mapReady=false;state.map.setStyle(styleURL())}
  showStatus();
 });
 r3UI=window.OpenMRIntelligence.mount({document,controls:$('r3-views'),host:$('corridor-intelligence'),getLocale:()=>state.locale,getData:()=>r3Data||{facilities:[],relationships:[],sectors:[]},getRegistry:()=>window.OpenMRIntelligence.registry({manifest:state.manifest,results:state.results,physical,ecrl,relations:relationsFor}),onAssetSelect:id=>showInfrastructure(id,true)});
 void Promise.all(['intelligence','gaps'].map(name=>fetch('./data/openmr-r3/'+name+'.json',{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('R3_SOURCE_UNAVAILABLE');return r.json()}))).then(([data,gaps])=>{r3Data=data;r3Gaps=gaps;r3UI.refresh();}).catch(()=>{$('r3-source-status').textContent='DATA GAP · Intelligence sources unavailable; accepted railway map remains active.';});
 applyLanguage();startMap();
 if(state.map){
  const sessionHost=gatewaySessionHost();
  ownerCalibration=window.MRS10ECRLOwnerCalibration.create({map:state.map,getCategory:()=>state.category,sessionHost,onClear:()=>{
   if(!beforePrivateFocus)return;
   if(document.querySelector('.ecrl-owner-coordinate-warning'))closeFocus();
   state.map.stop();
   state.map.jumpTo(beforePrivateFocus);
   beforePrivateFocus=null;
  }});
  ownerCalibration.connect();
  bindOwnerReference(sessionHost);
 }
 void loadGIS();void loadReferenceAlignment();
 const linkedAssetId=mapCore.readAssetId(location.search);
 if(publicAssetIds.has(linkedAssetId))showInfrastructure(linkedAssetId,false,true);
}
function diagnosticSnapshot(){
 const map=state.map,rows={};
 let styleLoaded=false,tilesLoaded=false,webglReady=false,rect={width:0,height:0};
 try{
  styleLoaded=!!map?.isStyleLoaded?.();
  tilesLoaded=!!map?.areTilesLoaded?.();
  const canvas=map?.getCanvas?.();
  if(canvas){
   const r=canvas.getBoundingClientRect();
   rect={width:r.width,height:r.height,backingWidth:canvas.width,backingHeight:canvas.height};
   webglReady=!!map?.painter?.context?.gl&&!map.painter.context.gl.isContextLost();
  }
  for(const route of state.manifest){
   const source=srcId(route.id),layer=layerId(route.id);
   const present=!!map?.getSource?.(source)&&!!map?.getLayer?.(layer);
   const visible=present&&map.getLayoutProperty(layer,'visibility')!=='none';
   const rendered=styleLoaded&&visible?map.queryRenderedFeatures({layers:[layer]}).length:0;
   rows[route.id]={source,layer,present,visible,rendered,matched:state.results.get(route.id)?.matched||0};
  }
 }catch(e){console.error('V8_DIAGNOSTIC_ERROR',e)}
 return Object.freeze({mapReady:state.mapReady,styleLoaded,tilesLoaded,webglReady,
  rect,perRoute:rows,renderedFeatureCount:Object.values(rows).reduce((n,r)=>n+r.rendered,0),
  lastTap:state.lastTap||null,layerCount:Object.values(rows).filter(r=>r.present).length,sourceMatched:state.points.size,
  geometry:geometrySnapshot(),singaporeSourceRecords:singapore?.sourceRecordCount,borderRecords:singapore?.borderRecordCount,ecrl:ecrl?.snapshot(map),mapInstances:state.map?1:0,stage:state.pending?'LOADING':'DONE',category:state.category});
}
// QA camera uses only existing OSM-backed geometry; it never derives service alignment.
function focusTrackInspection(routeId='sg-RTS'){
 const map=state.map;
 const segments=physical?.segments.filter(s=>s.routeIds.includes(routeId)&&s.geometry?.type==='LineString')||[];
 if(!map?.getLayer('mrs10-v8-geometry')||!segments.length)return false;
 map.resize(); // Reconcile WebGL/canvas viewport after iPad page scrolling.
 const coords=segments.flatMap(s=>s.geometry.coordinates);
 const x=coords.map(c=>c[0]),y=coords.map(c=>c[1]);
 map.jumpTo({center:[(Math.min(...x)+Math.max(...x))/2,(Math.min(...y)+Math.max(...y))/2],zoom:14.5});
 return true;
}
// Return actual hit-testable track points, excluding station hit boxes. A screen
// projection alone does not prove the painted/filtered MapLibre layer is clickable.
function trackHitTargets(routeId='sg-RTS'){
 const map=state.map;if(!map?.isStyleLoaded()||!map.getLayer('mrs10-v8-geometry'))return [];
 const rect=map.getCanvas().getBoundingClientRect(),hits=[];
 const stationLayers=state.manifest.map(r=>layerId(r.id))
  .filter(id=>map.getLayer(id)&&map.getLayoutProperty(id,'visibility')!=='none');
 for(const s of physical.segments.filter(s=>s.routeIds.includes(routeId)&&s.geometry?.type==='LineString')){
  const coords=s.geometry.coordinates;
  for(let i=1;i<coords.length;i++){
   const mid=[(coords[i-1][0]+coords[i][0])/2,(coords[i-1][1]+coords[i][1])/2];
   const p=map.project(mid);
   if(p.x<24||p.y<24||p.x>rect.width-24||p.y>rect.height-24)continue;
   if(document.elementFromPoint(rect.left+p.x,rect.top+p.y)!==map.getCanvas())continue;
   const tracks=map.queryRenderedFeatures([[p.x-4,p.y-4],[p.x+4,p.y+4]],{layers:['mrs10-v8-geometry']});
   if(!tracks.some(f=>f.properties.geometryVerification==='OSM_TOPOLOGY_MATCHED'))continue;
   const nearbyStations=stationLayers.length?map.queryRenderedFeatures(
    [[p.x-12,p.y-12],[p.x+12,p.y+12]],{layers:stationLayers}):[];
   if(nearbyStations.length)continue;
   hits.push({x:p.x,y:p.y,segmentId:s.segmentId});
  }
 }
 return hits;
}
function inspectStation(routeId,id){const p=findGeo(routeId,id);if(!p||!state.map?.getLayer(layerId(routeId)))return false;state.map.resize();state.map.jumpTo({center:p.coordinates,zoom:18});return true}
function stationHitTarget(routeId,id){const p=findGeo(routeId,id);if(!p||!state.map)return null;const q=state.map.project(p.coordinates);const rect=state.map.getCanvas().getBoundingClientRect();if(document.elementFromPoint(rect.left+q.x,rect.top+q.y)!==state.map.getCanvas())return null;return {x:q.x,y:q.y}}
window.MRS10ECRLCandidateQA=Object.freeze({snapshot:()=>({infrastructure:ecrl?.snapshot(state.map),focus:focus.current,journey:journeyView?.snapshot()}),inspectAsset:id=>{const ref=ecrl?.reference(id);if(!ref||!state.map)return false;state.map.resize();state.map.jumpTo({center:ref.coordinates,zoom:15});return true},assetHitTarget:id=>{const ref=ecrl?.reference(id);if(!ref||!ecrl.flags[ref.kind]||!state.map)return null;const p=state.map.project(ref.coordinates),rect=state.map.getCanvas().getBoundingClientRect();return document.elementFromPoint(rect.left+p.x,rect.top+p.y)===state.map.getCanvas()?{x:p.x,y:p.y}:null}});
window.MRS10V8Diagnostics=Object.freeze({snapshot:diagnosticSnapshot,focusTrackInspection,trackHitTargets,inspectStation,stationHitTarget,focusSnapshot:()=>({current:focus.current,original:focus.original,layers:layerSnapshot(),approximate:$('approximate').checked})});

const v8texts={
ms:{desc:'Malaysia V7 + 17 laluan Singapore. Turutan perkhidmatan dan geometri fizikal diasingkan. Shuttle Timur dikecualikan.',direction:'Arah / cabang',approximate:'Paparkan 13 geometri sekunder — anggaran, bukan landasan disahkan',operational:'Beroperasi (registry sumber)',future:'Akan datang / status terhad — bukan pengesahan operasi',partialTopology:'Turutan sebahagian; jurang sumber',sourceTopology:'Turutan berpaut sumber',serviceNotTrack:'Turutan perkhidmatan bukan sambungan fizikal landasan.',secondaryPoint:'Titik GIS sekunder; bukan ukuran rasmi.',coverageNote:'Rekod laluan-stesen, bukan bilangan stesen fizikal unik. Lokasi belum tersedia kekal dalam turutan.',physical:'Segmen fizikal disahkan',approx:'Geometri anggaran',unresolved:'Jajaran lain belum disahkan',track:'Maklumat landasan',verification:'Pengesahan geometri',confidence:'Keyakinan',railwayType:'Jenis landasan',sourceLabel:'Sumber',sourceDate:'Tarikh sumber',unknown:'Belum disahkan',serviceRelation:'Hubungan perkhidmatan',walk:'Pertukaran penumpang; tiada through-track',area:'Kawasan berdekatan; tiada through-track'},
en:{desc:'Malaysia V7 + 17 Singapore routes. Service order and physical geometry are separate. Eastern Shuttle excluded.',direction:'Direction / branch',approximate:'Show 13 secondary geometries — approximate, not verified track',operational:'Operational (source registry)',future:'Future / limited status — not an operating confirmation',partialTopology:'Partial lineup; source gaps',sourceTopology:'Source-linked lineup',serviceNotTrack:'Service order is not a physical track connection.',secondaryPoint:'Secondary GIS point; not an official survey.',coverageNote:'Route-station records, not unique physical stations. Unlocated stops remain in the lineup.',physical:'Verified physical segments',approx:'Approximate geometries',unresolved:'Other alignments unresolved',track:'Track Intelligence',verification:'Geometry verification',confidence:'Confidence',railwayType:'Railway type',sourceLabel:'Source',sourceDate:'Source date',unknown:'Unverified',serviceRelation:'Service relationship',walk:'Passenger transfer; no through-track',area:'Nearby area; no through-track'},
zh:{desc:'马来西亚 V7 加新加坡17条线路。服务顺序与实体轨道几何分开。暂不包含东海岸接驳列车。',direction:'方向／支线',approximate:'显示13条次级近似几何；并非已核实轨道',operational:'运营中（来源登记）',future:'未来／有限状态；非运营确认',partialTopology:'部分顺序；来源存在缺口',sourceTopology:'来源关联顺序',serviceNotTrack:'服务顺序不代表实体轨道连接。',secondaryPoint:'次级 GIS 点；非官方测量。',coverageNote:'线路车站记录，不等于独立实体车站数量。无坐标车站仍保留在列表中。',physical:'已核实实体段',approx:'近似几何',unresolved:'其他线路几何未核实',track:'轨道信息',verification:'几何核实',confidence:'可信度',railwayType:'轨道类型',sourceLabel:'来源',sourceDate:'来源日期',unknown:'未核实',serviceRelation:'服务关系',walk:'乘客换乘；无直通轨道',area:'邻近区域；无直通轨道'},
th:{desc:'มาเลเซีย V7 และสิงคโปร์ 17 เส้นทาง แยกลำดับบริการจากแนวรางจริง ไม่รวมรถรับส่งฝั่งตะวันออก',direction:'ทิศทาง / สาขา',approximate:'แสดงแนวประมาณ 13 รายการจากแหล่งรอง ไม่ใช่รางที่ยืนยันแล้ว',operational:'ให้บริการตามทะเบียนแหล่งข้อมูล',future:'อนาคต / สถานะจำกัด ไม่ใช่การยืนยันเปิดบริการ',partialTopology:'ลำดับบางส่วน มีช่องว่างข้อมูล',sourceTopology:'ลำดับอ้างอิงแหล่งข้อมูล',serviceNotTrack:'ลำดับบริการไม่ใช่การเชื่อมรางจริง',secondaryPoint:'จุด GIS แหล่งรอง ไม่ใช่การสำรวจทางการ',coverageNote:'ระเบียนสถานีต่อเส้นทาง ไม่ใช่จำนวนสถานีจริงที่ไม่ซ้ำ สถานีไม่มีพิกัดยังอยู่ในรายการ',physical:'ช่วงรางจริงที่ยืนยัน',approx:'แนวประมาณ',unresolved:'แนวอื่นยังไม่ยืนยัน',track:'ข้อมูลราง',verification:'การยืนยันแนวราง',confidence:'ความเชื่อมั่น',railwayType:'ประเภทราง',sourceLabel:'แหล่งข้อมูล',sourceDate:'วันที่แหล่งข้อมูล',unknown:'ยังไม่ยืนยัน',serviceRelation:'ความสัมพันธ์บริการ',walk:'เปลี่ยนสายผู้โดยสาร ไม่มีรางเชื่อมตรง',area:'พื้นที่ใกล้เคียง ไม่มีรางเชื่อมตรง'}
};
const focusTexts={ms:['Maklumat peta','Maklumat stesen','Maklumat pertukaran'],en:['Map details','Station Intelligence','Interchange Intelligence'],zh:['地图详情','车站信息','换乘信息'],th:['รายละเอียดแผนที่','ข้อมูลสถานี','ข้อมูลจุดเปลี่ยนสาย']};
for(const lang of locales){Object.assign(i18n[lang],v8texts[lang]);[i18n[lang].mapDetails,i18n[lang].stationIntelligence,i18n[lang].interchangeIntelligence]=focusTexts[lang]}
function appendSource(host,url){if(!url)return;try{const u=new URL(url);if(u.protocol!=='https:')return;const a=el('a',null,tr('sourceLabel'));a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';host.append(a)}catch{}}
function appendSGTransfers(host,point){
 for(const r of singapore.relations.filter(r=>r.from===point.id||r.to===point.id)){
  const other=r.from===point.id?r.to:r.from;
  const match=state.manifest.find(x=>x.decoder==='SG'&&x.stops.some(s=>s.id===other));
  const kind=r.type.includes('WALKING')?'walk':r.type.includes('AREA')?'area':'serviceRelation';
  host.append(el('p',null,tr(kind)+(kind==='walk'?' · PLANNED_CONNECTION · '+tr('future'):'')));
  if(match){const btn=el('button',null,match.stops.find(s=>s.id===other).name);btn.onclick=()=>focusStation(match.id,other);host.append(btn)}appendSource(host,r.sourceUrl);
 }
 for(const r of singapore.topology.interchanges.filter(r=>r.stationId===point.id||r.connectingStationId===point.id)){
  const future=[r.stationId,r.connectingStationId].filter(Boolean).some(id=>{const status=singapore.stationById.get(id)?.properties.status;return status&&status!=='OPERATIONAL'});
  host.append(el('p',null,(future?'PLANNED_CONNECTION · '+tr('future'):tr('walk'))+' · '+(r.connectingRouteIds||[]).join(' / ')));appendSource(host,r.sourceUrl);
 }
}
function geometrySnapshot(){return {official:physical?.segments.filter(s=>s.geometryVerification==='OFFICIAL_VERIFIED').length||0,osm:physical?.segments.filter(s=>s.geometryVerification==='OSM_TOPOLOGY_MATCHED').length||0,approximate:physical?.segments.filter(s=>s.geometryVerification==='SECONDARY_APPROXIMATE').length||0,rendered:state.map?.getLayer('mrs10-v8-geometry')&&state.map.isStyleLoaded()?state.map.queryRenderedFeatures({layers:['mrs10-v8-geometry']}).length:0,sourcePresent:!!state.map?.getSource('mrs10-v8-physical')}}
function geometryStatus(){
 const g=geometrySnapshot(),labels=referenceCopy[state.locale];
 const reference=ecrlAlignmentStatus==='ready'?labels[0]+' ('+ecrlAlignment.geometry.features.length+')':labels[ecrlAlignmentStatus==='error'?2:1];
 $('geometry-status').textContent=tr('physical')+': '+g.official+' official / '+g.osm+' OSM · '+tr('approx')+': '+g.approximate+' · '+tr('unresolved')+' · '+reference;
 const failed=ecrlAlignmentStatus==='error',retrying=ecrlAlignmentStatus==='retrying';
 $('ecrl-reference-recovery').hidden=!failed&&!retrying;
 $('ecrl-reference-recovery-status').textContent=failed||retrying?reference:'';
 const retry=$('ecrl-reference-retry');
 retry.disabled=retrying;
 retry.textContent=referenceRetryLabels[state.locale];
}
function setReferenceVisibility(mode){
 const map=state.map;
 if(map?.getLayer(railwayContextLayer)){
  const visible=['NORMAL','INFRASTRUCTURE_FOCUS'].includes(mode)&&['ECRL','MRS10','All','Malaysia'].includes(state.category);
  const value=visible?'visible':'none';
  if(map.getLayoutProperty(railwayContextLayer,'visibility')!==value)map.setLayoutProperty(railwayContextLayer,'visibility',value);
 }
 if(!map?.getLayer(ecrlReferenceLine))return;
 const enabled=Object.values(ecrl?.flags??{}).some(Boolean);
 const visibility=mapCore.referenceAlignmentVisible(state.category,mode,enabled)?'visible':'none';
 if(map.getLayoutProperty(ecrlReferenceLine,'visibility')!==visibility)map.setLayoutProperty(ecrlReferenceLine,'visibility',visibility);
}
async function loadReferenceAlignment(){
 const retry=ecrlAlignmentStatus==='error';
 if(retry){ecrlAlignmentStatus='retrying';geometryStatus()}
 try{ecrlAlignment=await mapCore.loadPublicReferenceAlignment(retry);ecrlAlignmentStatus='ready';updateMapLayer()}
 catch{ecrlAlignmentStatus='error'}
 geometryStatus();
}
function showReferenceAlignmentAt(e){
 const map=state.map;
 if(!ecrlAlignment||!map.getLayer(ecrlReferenceLine)||map.getLayoutProperty(ecrlReferenceLine,'visibility')==='none')return;
 const {x,y}=e.point;
 const ids=new Set(map.queryRenderedFeatures([[x-5,y-5],[x+5,y+5]],{layers:[ecrlReferenceLine]}).map(hit=>hit.properties.segmentId));
 if(ids.size!==1)return;
 const id=[...ids][0],feature=ecrlAlignment.geometry.features.find(f=>f.id===id);if(!feature)return;
 const [title,,,segmentLabel,snapshotLabel,branchLabel]=referenceCopy[state.locale];
 const host=el('div');host.dataset.ecrlReferenceSegment=id;
 const [heading,...qualification]=title.split(' · ');
 host.append(el('strong','reference-heading',heading),el('p','reference-qualification',qualification.join(' · ')));
 if(ecrlAlignment.snapshot)host.append(el('p',null,snapshotLabel+' · '+ecrlAlignment.snapshot.from+' – '+ecrlAlignment.snapshot.through));
 const structure=ecrlAlignment.structures.get(id);
 if(structure)host.append(el('p',null,'OSM · '+structure.kind+' · v'+structure.version));
 const branchVersion=ecrlAlignment.branches.get(id);
 if(branchVersion)host.append(el('p',null,branchLabel+' · v'+branchVersion));
 const source=el('a',null,'OpenStreetMap way '+feature.properties.osmWayId+' · ODbL 1.0');
 source.href='https://www.openstreetmap.org/way/'+feature.properties.osmWayId;source.target='_blank';source.rel='noopener noreferrer';host.append(source);
 const details=el('details','reference-provenance');details.append(el('summary',null,segmentLabel),el('p',null,id));host.append(details);
 mountPopup(host,e.lngLat);
 return true;
}
function installGeometry(){
 const map=state.map;if(!map?.isStyleLoaded()||!physical)return;
 const colors=Object.fromEntries(state.manifest.map(r=>[r.id,r.color]));
 const data=window.MRS10V8Geometry.features(physical,colors,$('approximate').checked);
 if(map.getSource('mrs10-v8-physical'))map.getSource('mrs10-v8-physical').setData(data);else map.addSource('mrs10-v8-physical',{type:'geojson',data});
 if(!map.getLayer('mrs10-v8-geometry'))map.addLayer({
  id:'mrs10-v8-geometry',type:'line',source:'mrs10-v8-physical',paint:mapCore.physicalRailwayPaint()
 },state.manifest.map(r=>layerId(r.id)).find(id=>map.getLayer(id)));
}
function applyGeometryVisibility(){
 if(!state.map?.getLayer('mrs10-v8-geometry'))return;
 const visible=new Set(selectedRoutes().map(r=>r.id));
 const ids=physical.segments.filter(s=>(state.category==='MRS10'&&!s.routeIds.length)||s.routeIds.some(id=>visible.has(id))).map(s=>s.segmentId);
 state.map.setFilter('mrs10-v8-geometry',['in',['get','segmentId'],['literal',ids]]);
}
// This multicolour ring expresses direct registered service membership; not common physical rails.
function registerSharedPalette(routeIds){
 const ids=[...new Set(routeIds)].filter(id=>state.manifest.some(r=>r.id===id)).sort();
 if(ids.length<2)return null;
 const key='mrs10-v8-shared-'+ids.join('|'),map=state.map;
 if(!map.hasImage(key)){
  const c=document.createElement('canvas');c.width=c.height=64;
  const ctx=c.getContext('2d'),colors=ids.map(id=>state.manifest.find(r=>r.id===id).color);
  colors.forEach((color,i)=>{ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=12;ctx.arc(32,32,21,-Math.PI/2+2*Math.PI*i/colors.length,-Math.PI/2+2*Math.PI*(i+1)/colors.length);ctx.stroke()});
  ctx.beginPath();ctx.fillStyle='#ffffff';ctx.arc(32,32,13,0,Math.PI*2);ctx.fill();
  map.addImage(key,ctx.getImageData(0,0,64,64));
 }
 return key;
}
function registerInterchangeStar(){
 const key='mrs10-v8-interchange-red-star',map=state.map;if(map.hasImage(key))return key;
 const c=document.createElement('canvas');c.width=c.height=64;
 const ctx=c.getContext('2d');ctx.beginPath();
 for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?12:26,x=32+r*Math.cos(a),y=32+r*Math.sin(a);i?ctx.lineTo(x,y):ctx.moveTo(x,y)}
 ctx.closePath();ctx.fillStyle='#d71920';ctx.strokeStyle='#fff';ctx.lineWidth=5;ctx.lineJoin='round';ctx.fill();ctx.stroke();
 map.addImage(key,ctx.getImageData(0,0,64,64));return key;
}
function installInnerDots(){const star=registerInterchangeStar();for(const r of state.manifest){
 for(const kind of ['solid','pending','future']){const name=r.id+'-'+kind;if(!state.map.hasImage(name)){
  const c=document.createElement('canvas');c.width=c.height=40;const ctx=c.getContext('2d');ctx.strokeStyle=r.color;ctx.lineWidth=3;ctx.fillStyle=kind==='future'?'#fff3c4':'white';if(kind!=='solid')ctx.setLineDash([5,4]);ctx.beginPath();ctx.arc(20,20,14,0,Math.PI*2);ctx.fill();ctx.stroke();state.map.addImage(name,ctx.getImageData(0,0,40,40));
 }}
 if(!state.map.getLayer(layerId(r.id)+'-ring'))state.map.addLayer({id:layerId(r.id)+'-ring',type:'symbol',source:srcId(r.id),layout:{'icon-image':['case',['has','sharedPalette'],['get','sharedPalette'],['get','future'],r.id+'-future',['get','pending'],r.id+'-pending',r.id+'-solid'],'icon-size':['interpolate',['linear'],['zoom'],3,0.18,7,0.30,8,0.42,13,0.6],'icon-allow-overlap':true,'icon-ignore-placement':true}});
 const outer=layerId(r.id)+'-interchange';if(!state.map.getLayer(outer))state.map.addLayer({id:outer,type:'symbol',source:srcId(r.id),filter:['==',['get','interchange'],true],layout:{'icon-image':star,'icon-size':mapCore.iconScale('INTERCHANGE',64),'icon-allow-overlap':true,'icon-ignore-placement':true}});
 const id=layerId(r.id)+'-inner';if(!state.map.getLayer(id))state.map.addLayer({id,type:'circle',source:srcId(r.id),paint:{'circle-color':r.color,'circle-radius':['interpolate',['linear'],['zoom'],3,0.8,8,1.5,13,2],'circle-opacity':r.operationalStatus&&r.operationalStatus!=='OPERATIONAL'?0.45:1}})}}
function showTrackAt(e){
 if(!state.map.getLayer('mrs10-v8-geometry'))return false;
 // Source-geometry hit fallback avoids thin-line GPU query differences on WebKit.
 // Only already-visible source segments participate; no alignment is generated.
 const filter=state.map.getFilter('mrs10-v8-geometry');
 const allowed=filter?.[2]?.[1];
 const distance=(p,a,b)=>{const dx=b.x-a.x,dy=b.y-a.y;const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy)};
 let s=null,best=12;
 for(const candidate of physical.segments){
  if(allowed&&!allowed.includes(candidate.segmentId))continue;
  if(candidate.geometryVerification==='SECONDARY_APPROXIMATE'&&!$('approximate').checked)continue;
  const lines=candidate.geometry?.type==='LineString'?[candidate.geometry.coordinates]:candidate.geometry?.type==='MultiLineString'?candidate.geometry.coordinates:[];
  for(const line of lines)for(let i=1;i<line.length;i++){const d=distance(e.point,state.map.project(line[i-1]),state.map.project(line[i]));if(d<best){best=d;s=candidate}}
 }
 if(!s)return false;
 // A unique rendered ECRL reference takes priority over an opt-in approximation.
 if(s.geometryVerification==='SECONDARY_APPROXIMATE'&&showReferenceAlignmentAt(e))return true;
 cameraIntent++;pendingRouteFocus=null;state.zoomDone=true;
 if(state.lastTap)state.lastTap.segmentId=s.segmentId;
 const segmentIds=window.MRS10V81Focus.component(physical,s.segmentId);
 const routeIds=openmr.routesForSegment(s);
 focus.enter({mode:'TRACK_FOCUS',...(routeIds.length?{}:{segmentIds}),routeIds,segmentId:s.segmentId});if(routeIds.length){state.selected=routeIds[0];buildRoutes();buildLineup();}r3UI?.select({routeIds,segmentId:s.segmentId});
 const host=el('div');host.append(el('strong',null,tr('track')),el('p',null,s.segmentId));
 for(const [label,value] of [['railwayType',s.railwayType],['verification',s.geometryVerification],['confidence',s.confidence],['sourceDate',s.sourceDate]])host.append(el('p',null,tr(label)+': '+(value??'UNKNOWN')));
 for(const key of ['trackCount','gauge','electrification','bridge','tunnel','operationalStatus','topologyValidation'])host.append(el('p',null,key+': '+(s[key]==null?'UNKNOWN':typeof s[key]==='object'?JSON.stringify(s[key]):s[key])));
 host.append(el('p',null,tr('serviceRelation')+': '+(routeIds.join(' / ')||'UNKNOWN')),el('p',null,'Station–track anchors: UNKNOWN'));
 if(s.routeIds.includes('sg-CHANGI_APM'))host.append(el('p',null,threeRailways.copy(state.locale).track));
 appendSource(host,s.sourceUrl);appendFocusLineup(host,routeIds);compactSourceDetails(host);mountPopup(host,e.lngLat);if(routeIds.length)focusRoute(routeIds[0]);else{const coords=physical.segments.filter(s=>segmentIds.includes(s.segmentId)).flatMap(s=>s.geometry?.type==='LineString'?s.geometry.coordinates:[]);if(coords.length>1)state.map.fitBounds([[Math.min(...coords.map(c=>c[0])),Math.min(...coords.map(c=>c[1]))],[Math.max(...coords.map(c=>c[0])),Math.max(...coords.map(c=>c[1]))]],{padding:70,maxZoom:14,duration:300,bearing:state.map.getBearing()});}
 return true;
}

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();

window.MRS10CompleteQA=Object.freeze({summary:()=>completeSources.summary(),manifest:()=>state.manifest.map(r=>({id:r.id,label:r.label,color:r.color,category:r.category,expected:r.expected,stops:r.stops,paths:r.paths,source:r.source})),focus:id=>focusRoute(id),select:(route,id)=>focusStation(route,id),layers:layerSnapshot,routeState:id=>({points:(state.results.get(id)?.points||[]).map(p=>({id:p.id,coordinates:p.coordinates})),markerColor:state.map?.getLayer(layerId(id)+'-inner')?state.map.getPaintProperty(layerId(id)+'-inner','circle-color'):null,segments:physical.segments.filter(s=>s.routeIds.includes(id)).map(s=>({id:s.segmentId,status:s.geometryVerification}))}),close:closeFocus,reference:id=>showReference(completeSources.references.find(r=>r.id===id)),camera:cameraSnapshot,bounds:()=>state.map.getBounds().toArray()});
window.MRS10ThreeRailwaysQA=Object.freeze({snapshot:()=>({status:threeRailways?.status,points:threeRailways?.points.length,segments:threeRailways?.segments.length,corridor:masterIntelligence?.corridor.length,endpoints:masterIntelligence?.endpoints.map(e=>({id:e.assetId,point:e.point,status:e.verificationStatus}))}),inspect:(route,id)=>{const p=findGeo(route,id);if(!p)return false;state.map.jumpTo({center:p.coordinates,zoom:16});return true}});

window.OpenMRQA=Object.freeze({gps:()=>gps?.snapshot(),category:()=>state.category,operation:id=>openmr.operation(state.manifest.find(r=>r.id===id)),version:'OpenMR-S10 R3'});

window.OpenMRR3QA=Object.freeze({snapshot:()=>({sourceLoaded:!!r3Data&&!!r3Gaps,...r3UI?.snapshot(),gapCount:r3Gaps?.gaps.length||0}),visual:()=>{const image=id=>{const x=state.map.getImage(id),p=x?.data;return {bytes:p?.data||p,width:p?.width||x?.width}};const star=image('mrs10-v8-interchange-red-star'),idx=(Math.floor(star.width/2)*star.width+Math.floor(star.width/2))*4;const keys=state.map.listImages().filter(k=>k.startsWith('mrs10-v8-shared-'));return {starCentre:Array.from(star.bytes?.slice(idx,idx+4)||[]),paletteCount:keys.length,paletteColorsPreserved:keys.every(key=>{const bytes=image(key).bytes,colors=new Set();for(let i=0;i<bytes.length;i+=4)if(bytes[i+3]===255)colors.add((bytes[i]<<16)|(bytes[i+1]<<8)|bytes[i+2]);return key.slice('mrs10-v8-shared-'.length).split('|').every(id=>colors.has(parseInt(state.manifest.find(r=>r.id===id).color.slice(1),16)));})}},inventory:()=>window.OpenMRIntelligence.registry({manifest:state.manifest,results:state.results,physical,ecrl,relations:relationsFor}).map(({id,objectType,sourceURL,geometryVerificationStatus,missingData})=>({id,objectType,sourceURL,geometryVerificationStatus,missingData}))});
