import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
const require=createRequire(import.meta.url);
const {chromium,webkit}=require('playwright');
const base=process.env.P01_QA_ORIGIN||'http://127.0.0.1:8765';
const out=process.env.P01_QA_OUTPUT||'artifacts/p01-technology-integration';
const vendor=process.env.P01_MAPLIBRE_DIST;
assert.ok(vendor,'P01_MAPLIBRE_DIST must point to the pinned MapLibre browser assets');
await fs.mkdir(out,{recursive:true});
const moduleRoot='https://unpkg.com/maplibre-gl@6.13.0/dist/';
const loader=await fetch(base+'/assets/p01-maplibre.js');
assert.equal(loader.status,200);
// Attach a camera probe to the local loader. The verified SDK and worker bytes remain intact.
const loaderWithProbe=await loader.text()+`
import {Map as ProbeMap,getVersion as probeVersion} from '${moduleRoot}maplibre-gl.mjs';
window.ecrlTestVersion=probeVersion();
const jump=ProbeMap.prototype.jumpTo;
ProbeMap.prototype.jumpTo=function(...args){window.ecrlTestMap=this;return jump.apply(this,args)};
`;
const rows=[];
const batchOnly=process.env.P01_QA_ECRL_BATCH_ONLY==='1';
const sharedOnly=process.env.P01_QA_SHARED_CORE_ONLY==='1';
const hierarchyOnly=process.env.P01_QA_RAILWAY_HIERARCHY_ONLY==='1';
const compositionOnly=process.env.P01_QA_MAP_COMPOSITION_ONLY==='1';
const iconsOnly=process.env.P01_QA_ICON_SCALING_ONLY==='1';
const railDetailOnly=process.env.P01_QA_RAIL_DETAIL_ONLY==='1';
const ecrlTapOnly=process.env.P01_QA_ECRL_TAP_PRIORITY_ONLY==='1';
const memberAlignmentRetryOnly=process.env.P01_QA_MEMBER_ALIGNMENT_RETRY_ONLY==='1';
const privateR57=process.env.P01_QA_PRIVATE_R57_FILE;
const profiles=[['desktop',1200,900],['ipad',810,1080],['iphone',390,844],['iphone-landscape',844,390]];
const arcgis=/^https:\/\/[^/]*arcgis\.com\//;
const emptyGis=r=>r.fulfill({json:{features:[]},headers:{'access-control-allow-origin':'*'}});
const sizeSpec=(sizes,units)=>['step',['zoom'],sizes[0]/units,6,sizes[1]/units,9,sizes[2]/units,13,sizes[3]/units,16,sizes[4]/units];
const stnSizes=[8,16,24,34,34],interchangeSizes=[12,20,28,38,38];

async function checkPublicAssetLookup(page){
  const list=page.locator('#asset-reference-list'),search=page.locator('#asset-search');
  await list.locator('li').first().waitFor();
  await search.fill('ECRL Depot Kuantan');
  assert.equal(await list.locator('li').count(),1);
  assert.equal(await list.locator('li').getAttribute('data-asset-id'),'ecrl-depot-kuantan');
  assert.match(await list.innerText(),/Lokasi fizikal belum disahkan/);
  await page.locator('[data-asset-kind=PL]').click();
  assert.equal(await list.locator('li').count(),0);
  await search.fill('pl 1');
  assert.equal(await list.locator('li').count(),1);
  assert.match(await list.innerText(),/PL01/);
}

async function checkSharedIdentity(page){
 const projection='/data/ecrl-public-identity-v1.json';
 assert.equal((await page.goto(base+'/unified-map-v7.html')).status(),200);
 await page.locator('#filters').getByRole('button',{name:'Semua',exact:true}).click();
 const search=page.locator('#search'), results=page.locator('#search-results');
 await search.fill('PL 1');
 const row=results.locator('[data-ecrl-identity="ecrl-loop-historical-01"]');
 await row.waitFor();
 assert.match(await row.innerText(),/belum disahkan.*PL01/);
 const response=await page.request.get(base+projection);
 assert.equal(response.status(),200);
 const payload=await response.json();
 const current=payload.records.find(item=>item.code==='PL01');
 const originalRoute=await page.locator('#route-buttons [aria-pressed=true]').innerText();
 await row.press('Enter');
 const context=page.locator('#ecrl-context');
 assert.equal(await context.isVisible(),true);
 assert.equal(await page.locator('#rail-lineup-panel').isHidden(),true);
 assert.equal(await context.locator('h2').evaluate(h=>h===document.activeElement),true);
 assert.match(await context.locator('h2').innerText(),new RegExp(' · '+current.section+'$'));
 assert.deepEqual(await context.locator('li').evaluateAll(items=>items.map(item=>item.dataset.assetId)),
  payload.records.filter(item=>item.section===current.section).map(item=>item.assetId));
 assert.equal(await context.locator('[aria-current=true]').getAttribute('data-asset-id'),current.assetId);
 assert.equal(new URL(page.url()).pathname,'/unified-map-v7.html');
 await page.locator('#ecrl-context-back').click();
 assert.equal(await context.isHidden(),true);
 assert.equal(await page.locator('#rail-lineup-panel').isVisible(),true);
 assert.equal(await page.locator('#route-buttons [aria-pressed=true]').innerText(),originalRoute);
 assert.equal(await search.evaluate(input=>input===document.activeElement),true);
 await search.fill('ecrl-depot-kuantan');
 const depot=results.locator('[data-ecrl-identity="ecrl-depot-kuantan"]');
 await depot.click();
 assert.equal(await context.locator('[aria-current=true]').getAttribute('data-asset-id'),'ecrl-depot-kuantan');
 await search.fill('PL06');
 await results.locator('[data-ecrl-identity="ecrl-loop-historical-06"]').click();
 assert.match(await context.locator('h2').innerText(),/ · C1$/);
 assert.equal(await context.locator('[aria-current=true]').getAttribute('data-asset-id'),'ecrl-loop-historical-06');
 await search.fill('Serendah Baru');
 await results.locator('[data-ecrl-identity="ecrl-stn-17"]').click();
 assert.match(await context.locator('h2').innerText(),/ · C2$/);
 assert.equal(await context.locator('[aria-current=true]').getAttribute('data-asset-id'),'ecrl-stn-17');
 await search.fill('Westports');
 await results.locator('[data-ecrl-identity="ecrl-port-westports"]').click();
 assert.match(await context.locator('h2').innerText(),/ · D$/);
 assert.equal(await context.locator('[aria-current=true]').getAttribute('data-type'),'PORT');
 await page.locator('#reset').click();
 assert.equal(await context.isHidden(),true);
 assert.equal((await page.goto(base+'/ecrl-asset-reference.html')).status(),200);
 const catalogue=page.locator('#asset-reference-list li');
 await catalogue.first().waitFor();
 assert.deepEqual(await catalogue.evaluateAll(items=>items.map(item=>[item.dataset.assetId,item.dataset.type,item.querySelector('small').textContent])),
  payload.records.map(({assetId,type,section})=>[assetId,type,({STN:section==='C2'?'Stesen dirancang':'Stesen',PL:'Passing loop',DEPOT:'Depot',YARD:'Terminal kargo cadangan',PORT:'Antara muka pelabuhan dirancang'})[type]+' · Seksyen '+section+' · '+
   (type==='PORT'?'Rujukan kawasan pelabuhan; sambungan rel belum disahkan':'Lokasi fizikal belum disahkan')]));
 await page.locator('[data-asset-kind=YARD]').click();
 assert.deepEqual(await catalogue.evaluateAll(items=>items.map(item=>item.dataset.assetId)),['ecrl-yard-puncak-alam']);
 await page.locator('[data-asset-kind=PORT]').click();
 assert.deepEqual(await catalogue.evaluateAll(items=>items.map(item=>item.dataset.assetId)),['ecrl-port-northport','ecrl-port-westports']);
 await page.locator('[data-asset-kind=ALL]').click();
 await checkPublicAssetLookup(page);
 assert.equal(payload.records.length,32);
 for(const record of payload.records){
  assert.deepEqual(Object.keys(record).sort(),['assetId','code','name','section','type']);
 }
 for(const path of ['/data/owner-project-registry.json','/api/member','/supabase/config.toml','/release-manifest.json','/assets/quiz-core.js']){
  assert.equal((await page.request.get(base+path)).status(),404,path);
 }
 await page.route(base+projection,r=>r.fulfill({status:503,body:'Unavailable fixture'}));
 await page.goto(base+'/unified-map-v7.html');
 await page.locator('#search').fill('Kajang');
 assert.ok(await page.locator('#search-results').getByRole('button').count()>0);
 await page.goto(base+'/ecrl-asset-reference.html');
 await page.getByText('Rujukan aset ECRL gagal dimuatkan.',{exact:true}).waitFor();
 await page.unroute(base+projection);
}

async function checkAlignmentRetry(page){
 const url=base+'/data/ecrl-reference-alignment.geojson';
 let attempts=0;
 await page.route(url,route=>{
  attempts++;
  if(attempts===1)return route.fulfill({status:503,body:'Fixture unavailable'});
  if(attempts===2)return route.fulfill({json:{type:'FeatureCollection',features:[]}});
  return route.continue();
 });
 assert.equal((await page.goto(base+'/unified-map-v7.html')).status(),200);
 const retry=page.getByRole('button',{name:'Cuba lagi'});
 for(let expected=1;expected<=2;expected++){
  await retry.waitFor();
  assert.equal(attempts,expected);
  assert.match(await page.locator('#map-status-message').innerText(),/Jajaran rujukan ECRL gagal dimuatkan/);
  assert.equal(await page.evaluate(()=>window.MRS10V7Diagnostics.snapshot().ecrlReferenceFeatures),0);
  await retry.click();
 }
 await page.waitForFunction(()=>window.MRS10V7Diagnostics.snapshot().ecrlReferenceFeatures===453&&
  !!window.ecrlTestMap.getLayer('mrs10-v7-ecrl-reference-alignment'));
 assert.equal(attempts,3);
 assert.equal(await retry.isHidden(),true);
 await page.unroute(url);
}

async function checkMemberAlignmentRetry(page,device){
 const url=base+'/data/ecrl-reference-alignment.geojson',layer='mrs10-v8-ecrl-reference-alignment';
 let attempts=0;
 await page.route(url,route=>{
  attempts++;
  if(attempts===1)return route.fulfill({status:503,body:'Fixture unavailable'});
  if(attempts===2)return route.fulfill({json:{type:'FeatureCollection',features:[]}});
  return route.continue();
 });
 assert.equal((await page.goto(base+'/unified-map-v8.html')).status(),200);
 const retry=page.getByRole('button',{name:'Cuba lagi'});
 const notice=page.locator('#ecrl-reference-recovery');
 await page.waitForFunction(()=>window.ecrlTestMap?.isStyleLoaded()&&
  window.ecrlTestMap.getLayer('mrs10-v8-geometry'));
 for(let expected=1;expected<=2;expected++){
  await retry.waitFor({timeout:5000});
  assert.equal(attempts,expected);
  assert.match(await notice.innerText(),/Jajaran rujukan ECRL tidak tersedia/);
  assert.equal(await page.locator('#details-toggle').getAttribute('aria-expanded'),'false');
  assert.equal(await page.evaluate(id=>!!window.ecrlTestMap.getLayer(id),layer),false);
  if(device==='desktop')await retry.click();else await retry.tap();
 }
 await page.waitForFunction(async id=>{
  const map=window.ecrlTestMap,source=map.getSource(id);
  return !!source&&map.getLayoutProperty(id,'visibility')==='visible'&&
   (await source.getData()).features.length===453;
 },layer);
 assert.equal(attempts,3);
 await retry.waitFor({state:'hidden'});
 assert.equal(await notice.isHidden(),true);
 await page.unroute(url);
}

async function checkAssetIdentityRetry(page){
 const url=base+'/data/ecrl-public-identity-v1.json';
 let attempts=0;
 await page.route(url,route=>{
  attempts++;
  if(attempts===1)return route.fulfill({status:503,body:'Fixture unavailable'});
  if(attempts===2)return route.fulfill({json:{version:1,corridor:'ECRL'}});
  return route.continue();
 });
 try{
  assert.equal((await page.goto(base+'/unified-map-v7.html')).status(),200);
  const retry=page.getByRole('button',{name:'Cuba lagi'});
  const search=page.locator('#search');
  await search.fill('PL02');
  for(const expected of [1,2]){
   await page.waitForFunction(()=>window.MRS10V7Diagnostics.snapshot().ecrlAssetIdentityStatus==='error');
   await retry.waitFor();
   assert.equal(attempts,expected);
   assert.match(await page.locator('#map-status-message').innerText(),/Rujukan aset ECRL gagal dimuatkan/);
   await retry.click();
  }
  await page.waitForFunction(()=>window.MRS10V7Diagnostics.snapshot().ecrlAssetIdentityStatus==='ready'&&
   !!window.ecrlTestMap.getLayer('mrs10-v7-ecrl-localities-point'));
  assert.equal(attempts,3);
  assert.equal(await retry.isHidden(),true);
  const result=page.locator('[data-ecrl-identity="ecrl-loop-historical-02"]');
  await result.click();
  assert.equal(await page.locator('#ecrl-context-list [aria-current=true]').getAttribute('data-asset-id'),'ecrl-loop-historical-02');
  assert.equal(await page.evaluate(()=>window.MRS10V7Diagnostics.snapshot().ecrlReferenceLoopMarkers),0);
 }finally{
  await page.unroute(url);
 }
}

async function checkCatalogueRetry(page){
 const identity=base+'/data/ecrl-public-identity-v1.json';
 const status=page.locator('#asset-status');
 const retry=page.getByRole('button',{name:'Cuba lagi'});
 const search=page.locator('#asset-search');
 const filter=page.locator('[data-asset-kind="PL"]');
 const links=page.locator('#asset-reference-list a');
 let attempts=0;
 await page.route(identity,route=>{
  attempts++;
  if(attempts===1)return route.fulfill({status:503,body:'Fixture unavailable'});
  if(attempts===2)return route.fulfill({json:{version:1,corridor:'ECRL'}});
  return route.continue();
 });
 try{
  await page.goto(base+'/ecrl-asset-reference.html');
  await retry.waitFor({timeout:5000});
  assert.equal(attempts,1);
  assert.match(await status.innerText(),/gagal dimuatkan/);
  await search.fill('PL02');
  await filter.click();
  assert.match(await status.innerText(),/gagal dimuatkan/);
  await retry.click();
  await page.waitForFunction(()=>document.querySelector('#asset-status').textContent.includes('gagal dimuatkan'));
  assert.equal(attempts,2);
  assert.equal(await links.count(),0);
  await retry.click();
  await links.first().waitFor();
  assert.equal(attempts,3);
  assert.equal(await retry.isHidden(),true);
  assert.equal(await search.inputValue(),'PL02');
  assert.equal(await filter.getAttribute('aria-pressed'),'true');
  assert.equal(await links.count(),1);
  const link=await links.first().getAttribute('href');
  assert.equal(new URL(link,base+'/').searchParams.get('asset'),'ecrl-loop-historical-02');
  await search.fill('');
  await page.locator('[data-asset-kind="ALL"]').click();
  assert.equal(await links.count(),32);
  await links.getByText(/PL02 · Bukit Payung/).click();
  const card=page.locator('#ecrl-context [aria-current=true]');
  await card.waitFor();
  assert.equal(await card.getAttribute('data-asset-id'),'ecrl-loop-historical-02');
  assert.equal(await card.locator('[data-map-reference]').count(),0);
 }finally{
  await page.unroute(identity);
 }
}

async function checkCatalogueMapHandoff(page){
 const mapPath='/unified-map-v7.html';
 const assetId='ecrl-loop-historical-02';
 const panel=page.locator('#ecrl-context');
 const active=panel.locator('[aria-current=true]');
 await page.goto(base+'/ecrl-asset-reference.html');
 const links=page.locator('#asset-reference-list li a');
 await links.first().waitFor();
 assert.equal(await links.count(),32);
 await links.getByText(/PL02 · Bukit Payung/).click();
 assert.equal(new URL(page.url()).pathname,mapPath);
 assert.equal(new URL(page.url()).searchParams.get('asset'),assetId);
 await active.waitFor();
 assert.equal(await active.getAttribute('data-asset-id'),assetId);
 assert.match(await active.innerText(),/kedudukan pada jajaran belum disahkan/);
 assert.equal(await active.locator('[data-map-reference]').count(),0);
 assert.equal(await page.evaluate(()=>window.MRS10V7Diagnostics.snapshot().ecrlReferenceLoopMarkers),0);
 await panel.locator('#ecrl-context-back').click();
 assert.equal(await panel.isHidden(),true);

 await page.goto(base+mapPath+'?asset=ecrl-port-westports');
 await active.waitFor();
 assert.equal(await active.getAttribute('data-asset-id'),'ecrl-port-westports');
 assert.match(await panel.locator('h2').innerText(),/ · D$/);
 for(const query of ['asset=missing','asset='+assetId+'&asset=ecrl-port-westports','asset=https%3A%2F%2Fexample.org']){
  await page.goto(base+mapPath+'?'+query);
  await page.waitForFunction(()=>window.MRS10V7Diagnostics.snapshot().ecrlAssetIdentityStatus==='ready');
  assert.equal(await panel.isHidden(),true);
  assert.equal(new URL(page.url()).pathname,mapPath);
 }
 const identity=base+'/data/ecrl-public-identity-v1.json';
 await page.route(identity,route=>route.fulfill({status:503,body:'Fixture unavailable'}),{times:1});
 await page.goto(base+mapPath+'?asset='+assetId);
 await page.getByRole('button',{name:'Cuba lagi'}).click();
 await active.waitFor();
 assert.equal(await active.getAttribute('data-asset-id'),assetId);
}

async function checkReferenceRoundtrip(page,device){
 const tap=locator=>device==='desktop'?locator.click():locator.tap();
 const panel=page.locator('#ecrl-context');
 const active=panel.locator('li[aria-current=true]');
 const depot='ecrl-depot-kuantan';
 const current=page.locator('#asset-reference-list [aria-current=true]');
 await page.goto(base+'/unified-map-v7.html?asset=ecrl-loop-historical-02');
 await active.waitFor();
 await page.waitForFunction(()=>window.MRS10V7Diagnostics.snapshot().mapReady&&
  window.MRS10V7Diagnostics.snapshot().stage==='DONE'&&
  !!window.ecrlTestMap.getLayer('mrs10-v7-ecrl-localities-point'));
 await tap(page.locator('#p01-v7-fullscreen'));
 await tap(panel.locator('[data-section=B]'));
 const depotCard=panel.locator('[data-asset-id="'+depot+'"]');
 const camera=()=>page.evaluate(()=>[window.ecrlTestMap.getCenter().toArray(),window.ecrlTestMap.getZoom()]);
 await page.evaluate(()=>window.ecrlTestMap.stop());
 const before=await camera();
 await tap(depotCard.getByRole('button'));
 assert.equal(await active.getAttribute('data-asset-id'),depot);
 assert.equal(await active.locator('[data-map-reference],[data-map-station]').count(),0);
 assert.deepEqual(await camera(),before);
 const identity=base+'/data/ecrl-public-identity-v1.json';
 await page.route(identity,route=>route.fulfill({status:503,body:'Fixture unavailable'}),{times:1});
 await Promise.all([
  page.waitForURL(url=>url.pathname==='/ecrl-asset-reference.html'),
  tap(active.getByRole('link',{name:'Buka dalam katalog aset'}))
 ]);
 assert.equal(new URL(page.url()).searchParams.get('asset'),depot);
 await tap(page.getByRole('button',{name:'Cuba lagi'}));
 await current.waitFor();
 assert.equal(await current.evaluate(link=>link.closest('li').dataset.assetId),depot);
 assert.equal(await page.locator('#asset-reference-list li').count(),32);
 await tap(current);
 await active.waitFor();
 assert.equal(await active.getAttribute('data-asset-id'),depot);
 assert.equal(await active.locator('[data-map-reference],[data-map-station]').count(),0);
 await page.goto(base+'/ecrl-asset-reference.html?asset='+depot+'&asset=ecrl-port-westports');
 await page.locator('#asset-reference-list a').first().waitFor();
 assert.equal(await current.count(),0);
}

async function checkGatewayAssetContinuity(page){
 const asset='ecrl-loop-historical-02';
 const query='?asset='+asset;
 const gateway='/gateway.html'+query+'#map';
 const publicStage=page.locator('[data-map-audience=public]');
 const localReturn=page.locator('#ecrl-gateway-return');
 await page.route('https://cdn.jsdelivr.net/npm/@supabase/**',route=>route.abort());
 await page.goto(base+'/unified-map-v8.html'+query);
 const panel=page.locator('#ecrl-no-point');
 await panel.locator('[data-ecrl-asset="'+asset+'"]').waitFor();
 assert.equal(await page.locator('.maplibregl-popup').count(),0);
 assert.equal(await localReturn.getAttribute('href'),gateway.slice(1));
 await panel.getByRole('link',{name:'Buka dalam katalog aset'}).click();
 const current=page.locator('#asset-reference-list [aria-current=true]');
 await current.waitFor();
 assert.equal(await current.evaluate(link=>link.closest('li').dataset.assetId),asset);
 await localReturn.click();
 await page.waitForURL(base+gateway);
 const frame=publicStage.locator('iframe');
 await frame.waitFor();
 assert.equal(await frame.getAttribute('src'),'unified-map-v7.html'+query);
 assert.equal(await page.locator('[data-gis-reference]').count(),0);
 const card=publicStage.frameLocator('iframe').locator('#ecrl-context [aria-current=true]');
 await card.waitFor();
 assert.equal(await card.getAttribute('data-asset-id'),asset);
 assert.equal(await card.locator('[data-map-reference]').count(),0);
 await page.goto(base+'/unified-map-v8.html'+query+'&asset=ecrl-stn-01');
 await page.waitForFunction(()=>window.MRS10V8Diagnostics.snapshot().mapReady);
 assert.equal(await panel.isHidden(),true);
 assert.equal(await localReturn.getAttribute('href'),'gateway.html#map');
}

async function checkMapComposition(page,engine,device){
 const tap=locator=>device==='desktop'?locator.click():locator.tap();
 await page.route(base+'/context-fixture-tiles/**',route=>route.fulfill({status:204}));
 await page.route('https://tiles.openfreemap.org/styles/**',route=>route.fulfill({json:{
  version:8,sources:{transport:{type:'vector',tiles:[base+'/context-fixture-tiles/{z}/{x}/{y}.pbf']}},
  layers:[{id:'bg',type:'background',paint:{'background-color':'#dce6e4'}},
   {id:'fixture-transport',type:'line',source:'transport','source-layer':'transportation'}]
 },headers:{'access-control-allow-origin':'*'}}));
 assert.equal((await page.goto(base+'/unified-map-v7.html')).status(),200);
 await page.waitForFunction(()=>{
  const d=window.MRS10V7Diagnostics?.snapshot();
  return d?.stage==='DONE'&&d.styleLoaded&&d.webglReady&&d.layerCount>0&&
   !!window.ecrlTestMap.getLayer('mrs10-v7-ecrl-localities-point')&&
   !!window.ecrlTestMap.getLayer('mrs10-v7-ecrl-reference-alignment');
 });
 assert.equal(await page.locator('#filters [aria-pressed=true]').innerText(),'ECRL');
 assert.equal(await page.locator('.p01-v7-map-badge').innerText(),'MR-S10');
 const layers=await page.evaluate(async ()=>{
  const map=window.ecrlTestMap,source=map.getSource('mrs10-v7-ecrl-localities');
  const data=await source.getData(),rail=map.getLayer('mrs10-v7-rail-context');
  const marker=map.getLayer('mrs10-v7-ecrl-localities-point');
  return {types:[...new Set(data.features.map(f=>f.geometry.type))],codes:data.features.map(f=>f.properties.code),
   markerType:marker.type,iconSize:map.getLayoutProperty(marker.id,'icon-size'),
   iconRegistered:map.hasImage(map.getLayoutProperty(marker.id,'icon-image')),
   iconCanOverlapBasemap:map.getLayoutProperty(marker.id,'icon-allow-overlap'),
   railSource:rail.source,railType:rail.type,legacyVisibility:map.getLayoutProperty('mrs10-v7-mrt-kajang','visibility'),
   centre:map.getCenter().toArray()};
 });
 assert.deepEqual(layers.types,['Point']);
 assert.equal(layers.codes.length,16);
 assert.equal(layers.markerType,'symbol');
 assert.equal(layers.iconRegistered,true);
 assert.equal(layers.iconCanOverlapBasemap,true);
 assert.deepEqual(layers.iconSize,sizeSpec(stnSizes,34));
 assert.deepEqual(await page.evaluate(()=>window.ecrlTestMap.getPaintProperty('mrs10-v7-mrt-kajang-interchange','circle-radius')),sizeSpec(interchangeSizes,2));
 assert.ok(!layers.codes.includes('STN10'));
 assert.equal(layers.legacyVisibility,'none');
 assert.equal(layers.railSource,'transport');
 assert.equal(layers.railType,'line');
 const alignmentLayer='mrs10-v7-ecrl-reference-alignment';
 await page.waitForFunction(id=>window.ecrlTestMap.queryRenderedFeatures({layers:[id]}).length>0,alignmentLayer);
 const alignment=await page.evaluate(async id=>{
  const map=window.ecrlTestMap, source=map.getSource(id), style=map.getStyle();
  const {features}=await source.getData();
  return {count:features.length,branches:features.filter(f=>f.properties.branch===true).length,
   dash:map.getPaintProperty(id,'line-dasharray'),
   beforeMarker:style.layers.findIndex(l=>l.id===id)<style.layers.findIndex(l=>l.id==='mrs10-v7-ecrl-localities-point'),
   attributed:source.attribution.includes('ODbL 1.0'),
   verifiedLayer:!!map.getLayer('mrs10-v7-ecrl-engineering-alignment')};
 },alignmentLayer);
 assert.deepEqual(alignment,{count:453,branches:7,dash:[2.4,1.5],beforeMarker:true,attributed:true,verifiedLayer:false});
 assert.match(await page.locator('#legend').innerText(),/rujukan OSM.*pembinaan/);
 assert.match(await page.locator('#legend').innerText(),/Jajaran disahkan kejuruteraan.*belum tersedia/);
 assert.match(await page.locator('#legend').innerText(),/Cabang.*tag OSM.*Zum dekat/);
 await page.screenshot({path:out+'/'+engine+'-'+device+'-ecrl-reference-alignment.png'});
 const opener=page.locator('#ecrl-context-open'),panel=page.locator('#ecrl-context');
 const fullscreen=page.locator('#p01-v7-fullscreen');
 const attribution=page.locator('#map .maplibregl-ctrl-attrib');
 const attributionToggle=attribution.locator('summary');
 const credits=attribution.locator('.maplibregl-ctrl-attrib-inner');
 const checkAttribution=async()=>{
  if(!await credits.isVisible())await tap(attributionToggle);
  await credits.waitFor();
  assert.match(await credits.innerText(),/OpenStreetMap contributors.*ODbL 1.0/);
  await page.waitForFunction(()=>{
   const credit=document.querySelector('#map .maplibregl-ctrl-attrib').getBoundingClientRect();
   const controls=document.querySelector('.p01-v7-map-actions').getBoundingClientRect();
   return credit.left>=controls.right||credit.top>=controls.bottom+6;
  });
  await tap(attributionToggle);
  await credits.waitFor({state:'hidden'});
 };
 await checkAttribution();
 const mapPath=new URL(page.url()).pathname;
 const camera=()=>page.evaluate(()=>({
  center:window.ecrlTestMap.getCenter().toArray(),
  zoom:window.ecrlTestMap.getZoom(),
  layers:window.ecrlTestMap.getStyle().layers.map(({id})=>id)
 }));
 await tap(fullscreen);
 await checkAttribution();
 await page.waitForFunction(()=>{
  const map=window.ecrlTestMap;
  const container=map.getContainer().getBoundingClientRect();
  return !map.isMoving()&&Math.abs(map.getCanvas().clientHeight-container.height)<2;
 });
 const before=await camera();
 await tap(opener);
 assert.equal(await opener.getAttribute('aria-expanded'),'true');
 assert.match(await panel.locator('#ecrl-context-status').innerText(),/jajaran fizikal belum disahkan/);
 const {records}=await (await page.request.get(base+'/data/ecrl-public-identity-v1.json')).json();
 const tally={STN:0,PL:0,DEPOT:0,YARD:0,PORT:0};
 for(const section of new Set(records.map(row=>row.section))){
  const button=panel.getByRole('button',{name:section,exact:true});
  await tap(button);
  assert.equal(await button.getAttribute('aria-pressed'),'true');
  assert.deepEqual(await panel.locator('li').evaluateAll(items=>items.map(({dataset})=>[dataset.assetId,dataset.type])),
   records.filter(row=>row.section===section).map(({assetId,type})=>[assetId,type]));
  for(const type of Object.keys(tally))tally[type]+=await panel.locator('li[data-type="'+type+'"]').count();
 }
 assert.deepEqual(tally,{STN:20,PL:7,DEPOT:2,YARD:1,PORT:2});
 await tap(panel.getByRole('button',{name:'C2',exact:true}));
 assert.equal(await panel.locator('[data-map-station]').count(),0);
 const c2Stations=panel.locator('li[data-type=STN]');
 assert.equal(await c2Stations.locator('canvas.p01-c2-station-icon[aria-hidden=true]').count(),4);
 assert.equal(await panel.locator('li[data-type=YARD] canvas').count(),0);
 for(const {assetId,name} of records.filter(row=>row.section==='C2'&&row.type==='STN')){
  await tap(panel.getByRole('button',{name,exact:true}));
  assert.equal(await panel.locator('[aria-current=true]').getAttribute('data-asset-id'),assetId);
  assert.deepEqual(await camera(),before);
 }
 await tap(panel.getByRole('button',{name:'Puncak Alam Freight Yard',exact:true}));
 assert.equal(await panel.locator('[aria-current=true]').getAttribute('data-type'),'YARD');
 assert.match(await panel.locator('#ecrl-context-status').innerText(),/Lokasi semasa dan jajaran belum disahkan/);
 assert.deepEqual(await camera(),before);
 await page.screenshot({path:out+'/'+engine+'-'+device+'-c2-reference.png'});
 await tap(panel.getByRole('button',{name:'D',exact:true}));
 assert.equal(await panel.locator('[data-map-station]').count(),0);
 assert.match(await panel.locator('#ecrl-context-status').innerText(),/ECRL 1435 mm.*KTMB 1000 mm.*sambungan.*belum disahkan/);
 for(const [name,id] of [['Northport','ecrl-port-northport'],['Westports','ecrl-port-westports']]){
  await tap(panel.getByRole('button',{name,exact:true}));
  const active=panel.locator('[aria-current=true]');
  assert.equal(await active.getAttribute('data-asset-id'),id);
  assert.equal(await active.getAttribute('data-type'),'PORT');
  assert.deepEqual(await camera(),before);
 }
 await page.screenshot({path:out+'/'+engine+'-'+device+'-d-port-interfaces.png'});
 const bSection=panel.getByRole('button',{name:'B',exact:true});
 await tap(bSection);
 assert.equal(await panel.locator('#ecrl-context-list').evaluate(list=>list.scrollTop),0);
 assert.equal(await panel.locator('[data-asset-id="ecrl-loop-historical-06"]').count(),0);
 assert.deepEqual(await panel.locator('[data-asset-id="ecrl-depot-kuantan"]').evaluate(item=>
  [item.previousElementSibling.dataset.assetId,item.dataset.type,item.nextElementSibling.dataset.assetId]),
 ['ecrl-stn-09','DEPOT','ecrl-stn-10']);
 assert.equal(await panel.locator('#ecrl-context-list').evaluate(list=>{
  list.scrollTop=list.scrollHeight;
  return list.lastElementChild.getBoundingClientRect().bottom<=list.getBoundingClientRect().bottom+1;
 }),true);
 await tap(panel.getByRole('button',{name:'C1',exact:true}));
 assert.equal(await panel.locator('#ecrl-context-list').evaluate(list=>list.scrollTop),0);
 assert.equal(await panel.locator('#ecrl-context-list li').first().getAttribute('data-asset-id'),'ecrl-loop-historical-06');
 assert.equal(await page.locator('#search').inputValue(),'');
 assert.deepEqual(await camera(),before);
 assert.equal(new URL(page.url()).pathname,mapPath);
 assert.equal(await fullscreen.getAttribute('aria-pressed'),'true');
 assert.equal(await panel.evaluate(node=>{
  const box=node.getBoundingClientRect(),map=node.closest('.mapbox').getBoundingClientRect();
  return box.left>=map.left&&box.top>=map.top&&box.right<=map.right&&box.bottom<=map.bottom;
 }),true);
 assert.equal(await page.evaluate(()=>{
  const overlap=(a,b)=>{
   if(!a||!b||a.hidden||b.hidden)return false;
   const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();
   return x.left<y.right&&x.right>y.left&&x.top<y.bottom&&x.bottom>y.top;
  };
  return !overlap(document.querySelector('.p01-v7-map-actions'),document.querySelector('.maplibregl-ctrl-attrib'))
   &&!overlap(document.querySelector('#map-error'),document.querySelector('.maplibregl-ctrl-zoom-in'));
 }),true);
 await page.screenshot({path:out+'/'+engine+'-'+device+'-composition.png'});
 await tap(panel.locator('#ecrl-context-back'));
 assert.equal(await panel.isHidden(),true);
 assert.equal(await opener.evaluate(button=>button===document.activeElement),true);
 const position=await page.evaluate(async ()=>{
  const map=window.ecrlTestMap;
  const data=await map.getSource('mrs10-v7-ecrl-localities').getData();
  const {geometry}=data.features.find(f=>f.properties.code==='STN15');
  map.jumpTo({center:geometry.coordinates,zoom:10});
  const {x,y}=map.project(geometry.coordinates);
  return {x,y};
 });
 await page.waitForFunction(({x,y})=>window.ecrlTestMap.queryRenderedFeatures([x,y],{layers:['mrs10-v7-ecrl-localities-point']})
  .some(f=>f.properties.code==='STN15'),position);
 const canvas=page.locator('#map canvas');
 if(device==='desktop')await canvas.click({position});else await canvas.tap({position});
 assert.equal(await panel.locator('[aria-current=true]').getAttribute('data-asset-id'),'ecrl-stn-14');
 assert.match(await panel.locator('#ecrl-context-detail').innerText(),/KTMB.*Temerloh.*belum disahkan/);
 await page.screenshot({path:out+'/'+engine+'-'+device+'-geographic-stn15.png'});
 await tap(panel.getByRole('button',{name:'Mentakab · KTM ERT'}));
 assert.equal(await panel.isHidden(),true);
 await page.locator('.maplibregl-popup').getByText('MENTAKAB',{exact:true}).waitFor();
 await tap(fullscreen);
 await page.locator('#filters').getByRole('button',{name:'Semua',exact:true}).click();
 assert.equal(await page.locator('#rail-lineup-panel').isVisible(),true);
 await page.locator('#theme').click();
 await page.waitForFunction(id=>window.ecrlTestMap.isStyleLoaded()&&window.ecrlTestMap.hasImage('mrs10-ecrl-station-type-2')&&
  !!window.ecrlTestMap.getLayer(id),alignmentLayer);
 const loopLayer='mrs10-v7-ecrl-loop-reference';
 const waitForVisibility=visibility=>page.waitForFunction(({ids,visibility})=>{
  const map=window.ecrlTestMap;
  return ids.every(id=>map.getLayoutProperty(id,'visibility')===visibility);
 },{ids:[alignmentLayer],visibility});
 await page.locator('#filters').getByRole('button',{name:'KTM',exact:true}).click();
 await waitForVisibility('none');
 await page.locator('#filters').getByRole('button',{name:'ECRL',exact:true}).click();
 await waitForVisibility('visible');
 await page.evaluate(()=>window.ecrlTestMap.jumpTo({zoom:10}));
 const heldCamera=await camera();
 assert.equal(await page.evaluate(id=>!!window.ecrlTestMap.getSource(id)||!!window.ecrlTestMap.getLayer(id),loopLayer),false);
 for(const n of [2,3,4,5]){
  const assetId='ecrl-loop-historical-0'+n;
  await page.locator('#search').fill('PL0'+n);
  await tap(page.locator('#search-results [data-ecrl-identity="'+assetId+'"]'));
  const selectedLoop=panel.locator('[aria-current=true]');
  assert.equal(await selectedLoop.getAttribute('data-asset-id'),assetId);
  assert.match(await selectedLoop.innerText(),/rujukan kawasan; kedudukan pada jajaran belum disahkan/);
  assert.equal(await selectedLoop.locator('[data-map-reference]').count(),0);
  assert.deepEqual(await camera(),heldCamera);
 }
 await tap(fullscreen);
 await tap(panel.getByRole('button',{name:'A',exact:true}));
 await tap(panel.getByRole('button',{name:/PL02/}));
 assert.equal(await panel.locator('[aria-current=true]').getAttribute('data-asset-id'),'ecrl-loop-historical-02');
 assert.deepEqual(await camera(),heldCamera);
 await page.screenshot({path:out+'/'+engine+'-'+device+'-pl-hold-reference.png'});
}

async function checkAlignmentEvidence(page,engine,device){
 const layer='mrs10-v7-ecrl-reference-alignment';
 await page.goto(base+'/unified-map-v7.html');
 await page.waitForFunction(id=>{
  const map=window.ecrlTestMap;
  return window.MRS10V7Diagnostics?.snapshot().ecrlAssetIdentityStatus==='ready'&&
   !!map?.getLayer(id)&&map.getZoom()<9&&!map.isMoving();
 },layer);
 const source=await page.evaluate(async id=>{
  const map=window.ecrlTestMap;
  const {features}=await map.getSource(id).getData();
  let best;
  for(const {id,properties,geometry} of features){
   const coords=geometry.coordinates;
   for(let i=1;i<coords.length;i++){
    const a=coords[i-1],b=coords[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(!best||length>best.length)best={id,way:properties.osmWayId,length,centre:[(a[0]+b[0])/2,(a[1]+b[1])/2]};
   }
  }
  map.jumpTo({center:best.centre,zoom:13});
  return best;
 },layer);
 const position=await page.evaluate(centre=>{
  const {x,y}=window.ecrlTestMap.project(centre);
  return {x,y};
 },source.centre);
 await page.waitForFunction(({layer,position,id})=>{
  const {x,y}=position;
  const hits=window.ecrlTestMap.queryRenderedFeatures([[x-5,y-5],[x+5,y+5]],{layers:[layer]});
  return hits.length>0&&hits.every(hit=>hit.properties.segmentId===id);
 },{layer,position,id:source.id});
 const canvas=page.locator('#map canvas');
 await page.screenshot({path:out+'/'+engine+'-'+device+'-segment-before.png'});
 if(device==='desktop')await canvas.click({position});else await canvas.tap({position});
 const evidence=page.locator('[data-ecrl-reference-segment]');
 await evidence.waitFor();
 assert.equal(await evidence.getAttribute('data-ecrl-reference-segment'),source.id);
 assert.match(await evidence.innerText(),/rujukan OSM.*pembinaan/);
 assert.match(await evidence.innerText(),/Jajaran disahkan kejuruteraan.*belum tersedia/);
 assert.match(await evidence.innerText(),/2026-11-05.*2026-11-07/);
 const link=evidence.getByRole('link',{name:/OpenStreetMap way/});
 assert.equal(await link.getAttribute('href'),'https://www.openstreetmap.org/way/'+source.way);
 assert.equal(await link.getAttribute('rel'),'noopener noreferrer');
 assert.equal(await page.locator('#ecrl-context').isHidden(),true);
 await page.waitForFunction(()=>{
  const popup=document.querySelector('[data-ecrl-reference-segment]').closest('.maplibregl-popup');
  const box=popup.getBoundingClientRect();
  const title=popup.querySelector('strong');
  const heading=title.getBoundingClientRect();
  return box.top>=0&&box.bottom<=window.innerHeight+1&&
   title.contains(document.elementFromPoint(heading.x+heading.width/2,heading.y+heading.height/2));
 });
 assert.equal(await link.evaluate(anchor=>{
  const box=anchor.getClientRects()[0];
  return anchor.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2));
 }),true);
 await page.screenshot({path:out+'/'+engine+'-'+device+'-segment-evidence.png'});
 await page.locator('#filters').getByRole('button',{name:'KTM',exact:true}).click();
 assert.equal(await evidence.count(),0);
 await page.locator('#filters').getByRole('button',{name:'ECRL',exact:true}).click();
 const structures=await page.evaluate(async layer=>{
  const map=window.ecrlTestMap;
  const {features}=await map.getSource(layer).getData();
  const counts={};
  let tunnel;
  for(const {properties,geometry} of features){
   const {structure}=properties;
   counts[structure]=(counts[structure]??0)+1;
   if(structure!=='tunnel')continue;
   const coords=geometry.coordinates;
   for(let i=1;i<coords.length;i++){
    const a=coords[i-1],b=coords[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(!tunnel||length>tunnel.length)tunnel={id:properties.segmentId,length,centre:[(a[0]+b[0])/2,(a[1]+b[1])/2]};
   }
  }
  return {counts,tunnel,color:map.getPaintProperty(layer,'line-color')};
 },layer);
 assert.deepEqual(structures.counts,{tunnel:26,bridge:170,viaduct:6,unclassified:251});
 assert.deepEqual(structures.color,['step',['zoom'],'#168b45',11,
  ['match',['get','structure'],'tunnel','#222c37',['bridge','viaduct'],'#a84a16','#168b45']]);
 assert.match(await page.locator('#legend').innerText(),/Terowong.*tag OSM.*Zum dekat/);
 for(const [zoom,level] of [[8,'corridor'],[10,'locality'],[13,'structure']]){
  await page.evaluate(({centre,zoom})=>window.ecrlTestMap.jumpTo({center:centre,zoom}),{centre:structures.tunnel.centre,zoom});
  await page.waitForFunction(({id,centre,layer})=>{
   const map=window.ecrlTestMap;
   const {x,y}=map.project(centre);
   return map.areTilesLoaded()&&map.queryRenderedFeatures([[x-10,y-10],[x+10,y+10]],{layers:[layer]})
    .some(hit=>hit.properties.segmentId===id&&hit.properties.structure==='tunnel');
  },{...structures.tunnel,layer});
  await page.locator('#map').screenshot({path:out+'/'+engine+'-'+device+'-rail-'+level+'.png'});
 }
}

async function checkMemberReferenceParity(page,engine,device){
 const layer='mrs10-v8-ecrl-reference-alignment';
 const publicPaint=await page.evaluate(()=>window.ecrlTestMap.getPaintProperty('mrs10-v7-ecrl-reference-alignment','line-width'));
 const publicRadius=await page.evaluate(()=>window.ecrlTestMap.getPaintProperty('mrs10-v7-mrt-kajang','circle-radius'));
 assert.deepEqual(publicRadius,sizeSpec([6,8,12,16,18],2));
 assert.equal((await page.goto(base+'/unified-map-v8.html')).status(),200);
 await page.waitForFunction(id=>!!window.ecrlTestMap?.getLayer(id)&&window.ecrlTestMap.isStyleLoaded(),layer,{timeout:45000});
 const spec=await page.evaluate(async id=>{
  const map=window.ecrlTestMap,source=map.getSource(id),{features}=await source.getData();
  return {count:features.length,branch:features.filter(f=>f.properties.branch).length,
   structures:features.filter(f=>f.properties.structure!=='unclassified').length,
   paint:map.getPaintProperty(id,'line-width'),dash:map.getPaintProperty(id,'line-dasharray'),
   separate:map.getLayer(id).source!==map.getLayer('mrs10-v8-geometry').source,
   attributed:source.attribution.includes('ODbL 1.0'),visible:map.getLayoutProperty(id,'visibility')==='visible'};
 },layer);
 assert.deepEqual(spec,{count:453,branch:7,structures:202,paint:publicPaint,dash:[2.4,1.5],separate:true,attributed:true,visible:true});
 const badge=page.locator('.p01-v8-map-badge');await badge.waitFor({state:'visible'});assert.equal(await badge.innerText(),'MR-S10');
 const badgeBox=await badge.boundingBox(),mapBox=await page.locator('.mapbox').boundingBox();
 assert.ok(badgeBox.x>=mapBox.x&&badgeBox.x+badgeBox.width<=mapBox.x+mapBox.width&&badgeBox.y+badgeBox.height<=mapBox.y+mapBox.height);
 assert.deepEqual(await page.evaluate(()=>window.ecrlTestMap.getPaintProperty('mrs10-v8-mrt-kajang-ring','circle-radius')),publicRadius);
 await page.locator('#filters').getByRole('button',{name:'KTM',exact:true}).click();
 assert.equal(await page.evaluate(id=>window.ecrlTestMap.getLayoutProperty(id,'visibility'),layer),'none');
 await page.locator('#filters').getByRole('button',{name:'ECRL',exact:true}).click();
 assert.equal(await page.evaluate(id=>window.ecrlTestMap.getLayoutProperty(id,'visibility'),layer),'visible');
 const centre=await page.evaluate(async id=>{
  const map=window.ecrlTestMap,{features}=await map.getSource(id).getData();
  let best;
  for(const feature of features)for(let i=1;i<feature.geometry.coordinates.length;i++){
   const [a,b]=feature.geometry.coordinates.slice(i-1,i+1),length=Math.hypot(b[0]-a[0],b[1]-a[1]);
   if(!best||length>best.length)best={length,centre:[(a[0]+b[0])/2,(a[1]+b[1])/2]};
  }
  map.jumpTo({center:best.centre,zoom:13});
  return best.centre;
 },layer);
 await page.waitForFunction(({id,centre})=>{
  const map=window.ecrlTestMap,{x,y}=map.project(centre);
  return map.areTilesLoaded()&&map.queryRenderedFeatures([[x-5,y-5],[x+5,y+5]],{layers:[id]}).length>0;
 },{id:layer,centre});
 assert.match(await page.locator('#geometry-status').innerText(),/rujukan OSM.*belum disahkan secara kejuruteraan/);
 await page.locator('.mapbox').screenshot({path:out+'/'+engine+'-'+device+'-member-reference-alignment.png'});
 const position=await page.evaluate(centre=>{const {x,y}=window.ecrlTestMap.project(centre);return {x,y}},centre);
 const canvas=page.locator('#map canvas');
 if(device==='desktop')await canvas.click({position});else await canvas.tap({position});
 const popup=page.locator('.p01-v8-reference-popup');await popup.waitFor({state:'visible'});
 assert.match(await popup.locator('.reference-qualification').innerText(),/belum disahkan secara kejuruteraan/);
 assert.match(await popup.locator('a').getAttribute('href'),/^https:\/\/www\.openstreetmap\.org\/way\/\d+$/);
 assert.match(await popup.locator('a').innerText(),/ODbL 1\.0/);
 await popup.locator('summary').click();assert.equal(await popup.locator('details').getAttribute('open'),'');
 assert.match(await popup.locator('details p').innerText(),/^rg-osm-/);
 await page.screenshot({path:out+'/'+engine+'-'+device+'-member-reference-polish.png'});
 await popup.locator('.maplibregl-popup-close-button').click();await popup.waitFor({state:'hidden'});
}

async function checkMemberC2Type2(page,engine,device){
 const ns='mrs10-v8-ecrl-infra';
 assert.equal((await page.goto(base+'/unified-map-v8.html')).status(),200);
 await page.waitForFunction(ns=>window.ecrlTestMap?.getLayer(ns+'-ring')&&window.ecrlTestMap.isStyleLoaded(),ns);
 const evidence=await page.evaluate(async ns=>{
  const map=window.ecrlTestMap;
  const icon=map.getImage(ns+'-HISTORICAL');
  const expected=window.MRS10P01MapCore.stationType2Canvas(88).getContext('2d').getImageData(0,0,88,88).data;
  const {features}=await map.getSource(ns).getData();
  return {type2:icon.data.data.length===expected.length&&icon.data.data.every((value,i)=>value===expected[i]),
   logicalWidth:icon.data.width/icon.pixelRatio,scale:map.getLayoutProperty(ns+'-ring','icon-size'),
   corridorScale:map.getLayoutProperty(ns+'-station-marker','icon-size'),
   stations:features.filter(feature=>feature.properties.kind==='HISTORICAL').map(feature=>({
    id:feature.properties.assetId,coordinates:feature.geometry.coordinates,qualifier:feature.properties.geometryVerification
   }))};
 },ns);
 assert.equal(evidence.type2,true);
 assert.equal(evidence.logicalWidth,44);
 const historical=['==',['get','kind'],'HISTORICAL'];
 assert.deepEqual(evidence.scale,sizeSpec(stnSizes,44).map((value,i)=>i>=2&&i%2===0?['case',historical,value,0.65]:value));
 assert.deepEqual(evidence.corridorScale,sizeSpec(stnSizes,34));
 assert.deepEqual(evidence.stations.map(row=>row.id),['ecrl-stn-17','ecrl-stn-18','ecrl-stn-19','ecrl-stn-20']);
 const canvas=page.locator('#map canvas');
 for(const {id,coordinates,qualifier} of evidence.stations){
  assert.equal(qualifier,'REFERENCE_ONLY');
  await page.evaluate(center=>window.ecrlTestMap.jumpTo({center,zoom:14}),coordinates);
  const hit=await page.waitForFunction(({ns,id,coordinates})=>{
   const map=window.ecrlTestMap,{x,y}=map.project(coordinates);
   const point=[x,y];
   if(!map.areTilesLoaded()||!map.queryRenderedFeatures(point,{layers:[ns+'-ring']}).some(f=>f.properties.assetId===id))return false;
   if(map.queryRenderedFeatures(point,{layers:[ns+'-inner']}).some(f=>f.properties.assetId===id))return false;
   return {x,y};
  },{ns,id,coordinates});
  const position=await hit.jsonValue();
  if(device==='desktop')await canvas.click({position});else await canvas.tap({position});
  const popup=page.locator('.maplibregl-popup [data-ecrl-asset="'+id+'"]');
  await popup.waitFor({state:'visible'});
  assert.match(await popup.innerText(),/EIA 2017.*bukan lokasi stesen terkini/i);
  const gatewayReturn=page.locator('#ecrl-gateway-return');
  assert.equal(await gatewayReturn.getAttribute('href'),'gateway.html?asset='+id+'#map');
  if(id==='ecrl-stn-18')await page.locator('.mapbox').screenshot({path:out+'/'+engine+'-'+device+'-member-c2-type2.png'});
  await page.locator('.maplibregl-popup-close-button').click();
  await popup.waitFor({state:'hidden'});
  assert.equal(await gatewayReturn.getAttribute('href'),'gateway.html#map');
 }
}

async function checkOwnerRecovery(page,device){
 const ns='mrs10-v8-ecrl-owner-reference',layer=ns+'-symbol';
 // Exercise the real V8 map with the same-origin Gateway session contract.
 assert.match(base,/^http:\/\/127\.0\.0\.1:\d+$/);
 await page.route(base+'/gateway.html?qa-r57',route=>route.fulfill({
  contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<style>html,body,iframe{width:100%;height:100%;margin:0;border:0}</style>'+
  '<script>window.RailwayAccess={status:"authenticated",canAdmin:false}</script>'+
  '<iframe src="/unified-map-v8.html"></iframe>'
 }));
 assert.equal((await page.goto(base+'/unified-map-v7.html')).status(),200);
 assert.equal(await page.locator('#owner-pl-reference').count(),0);
 await page.waitForFunction(()=>window.MRS10V7Diagnostics?.snapshot().ecrlAssetIdentityStatus==='ready');
 assert.equal(await page.evaluate(()=>window.MRS10V7Diagnostics.snapshot().ecrlReferenceLoopMarkers),0);
 assert.equal((await page.goto(base+'/gateway.html?qa-r57')).status(),200);
 const frame=await (await page.locator('iframe').elementHandle()).contentFrame();
 await frame.waitForFunction(()=>window.ecrlTestMap?.getLayer('mrs10-v8-ecrl-infra-ring')&&window.ecrlTestMap.isStyleLoaded());
 const dock=frame.locator('#owner-pl-reference'),input=frame.locator('#owner-pl-file');
 const badge=frame.locator('.p01-v8-map-badge'),search=frame.locator('#search');
 const setRole=(canAdmin,status)=>page.evaluate(({canAdmin,status})=>{
  Object.assign(window.RailwayAccess,{canAdmin,status});
  dispatchEvent(new Event('railway-access-change'));
 },{canAdmin,status});
 assert.equal(await dock.isHidden(),true);
 await input.setInputFiles(privateR57);
 assert.equal(await frame.evaluate(id=>!!window.ecrlTestMap.getSource(id),ns),false);
 await setRole(true,'authenticated');
 await frame.locator('#details-toggle').click();
 await dock.waitFor({state:'visible'});
 await input.setInputFiles({name:'changed.json',mimeType:'application/json',buffer:Buffer.from('{}')});
 await frame.locator('#owner-pl-status').filter({hasText:'could not be verified'}).waitFor();
 assert.equal(await frame.evaluate(id=>!!window.ecrlTestMap.getSource(id),ns),false);
 await input.setInputFiles(privateR57);
 await frame.locator('#owner-pl-status').filter({hasText:'3 R57 references loaded'}).waitFor();
 const actual=await frame.evaluate(async id=>{
  const map=window.ecrlTestMap,{features}=await map.getSource(id).getData();
  return features.map(({properties})=>[properties.code,properties.geometryVerification]);
 },ns);
 assert.deepEqual(actual,['PL01','PL04','PL07'].map(code=>[code,'OWNER_REFERENCE_NOT_TRACK']));
 await frame.locator('#filters').getByRole('button',{name:'ECRL',exact:true}).click();
 const centreOn=async(code,zoom)=>frame.evaluate(async({ns,code,zoom})=>{
  const map=window.ecrlTestMap,{features}=await map.getSource(ns).getData();
  const center=features.find(f=>f.properties.code===code).geometry.coordinates;
  map.jumpTo({center,zoom});const {x,y}=map.project(center);return {x,y};
 },{ns,code,zoom});
 await centreOn('PL01',8);
 await frame.waitForFunction(()=>window.ecrlTestMap.areTilesLoaded());
 assert.equal(await frame.evaluate(id=>window.ecrlTestMap.queryRenderedFeatures({layers:[id]}).length,layer),0);
 assert.equal(await frame.evaluate(id=>window.ecrlTestMap.getLayer(id).minzoom,layer),9);
 assert.equal(await badge.isVisible(),true);
 for(const code of ['PL01','PL04','PL07']){
  const position=await centreOn(code,13);
  await frame.waitForFunction(({code,layer,position})=>window.ecrlTestMap.queryRenderedFeatures([position.x,position.y],{layers:[layer]}).some(f=>f.properties.code===code),{code,layer,position});
  const canvas=frame.locator('#map canvas');
  if(device==='desktop')await canvas.click({position});else await canvas.tap({position});
  const popup=frame.locator('.maplibregl-popup');
  await popup.locator('.ecrl-owner-coordinate-warning').waitFor();
  assert.match(await popup.innerText(),new RegExp(code));
  assert.equal(await badge.isHidden(),true);
  if(code!=='PL07'){
   await popup.locator('.maplibregl-popup-close-button').click();
   await badge.waitFor({state:'visible'});
  }
 }
 await setRole(false,'authenticated');
 await badge.waitFor({state:'visible'});
 assert.equal(await frame.locator('.ecrl-owner-coordinate-warning').count(),0);
 assert.equal(await dock.isHidden(),true);
 assert.equal(await frame.evaluate(id=>!!window.ecrlTestMap.getSource(id),ns),false);
 await search.fill('PL02');
 await frame.locator('#search-results button').first().click();
 await frame.locator('#ecrl-no-point').waitFor();
 assert.equal(await badge.isHidden(),true);
 await frame.locator('#ecrl-no-point button').first().click();
 await badge.waitFor({state:'visible'});
 const kinds=await frame.evaluate(()=>{
  const {dataContract}=window.MRS10P01MapCore.createEcrlContext();
  return ['PL','DEPOT'].map(kind=>dataContract.records.filter(r=>r.type===kind).length);
 });
 assert.deepEqual(kinds,[7,2]);
 await setRole(false,'signed-out');
 assert.equal(await dock.isHidden(),true);
}

async function checkRailDetail(page,engine,device){
 const img=(name)=>page.locator('#map').screenshot({path:out+'/'+engine+'-'+device+'-'+name+'.png'});
 const alignment='mrs10-v7-ecrl-reference-alignment';
 const context='mrs10-v7-rail-context';
 await page.route(base+'/rail-detail-tiles/**',route=>route.fulfill({status:204}));
 await page.route('https://tiles.openfreemap.org/styles/**',route=>route.fulfill({json:{
  version:8,sources:{transport:{type:'vector',tiles:[base+'/rail-detail-tiles/{z}/{x}/{y}.pbf']}},
  layers:[{id:'bg',type:'background',paint:{'background-color':'#dce6e4'}},
   {id:'fixture-transport',type:'line',source:'transport','source-layer':'transportation'}]
 },headers:{'access-control-allow-origin':'*'}}));
 assert.equal((await page.goto(base+'/unified-map-v7.html')).status(),200);
 await page.waitForFunction(({alignment,context})=>window.ecrlTestMap?.getLayer(alignment)&&
  window.ecrlTestMap.getLayer(context)&&window.ecrlTestMap.isStyleLoaded(),{alignment,context});
 assert.deepEqual(await page.evaluate(id=>window.ecrlTestMap.getPaintProperty(id,'line-width'),context),
  ['interpolate',['linear'],['zoom'],8,2.1,11,3.1,13,3.5,15,3.8,17,4.1,18,4.3]);
 const reference=await page.evaluate(async id=>{
  const map=window.ecrlTestMap,{features}=await map.getSource(id).getData();
  const edge=features.find(f=>f.properties.structure==='bridge');
  const coords=edge.geometry.coordinates;
  return {count:features.length,center:coords[Math.floor(coords.length/2)],
   dash:map.getPaintProperty(id,'line-dasharray')};
 },alignment);
 assert.equal(reference.count,453);
 assert.deepEqual(reference.dash,[2.4,1.5]);
 // Exercise a real map tap while several reference segments may share the hit box.
 await page.locator('#map').scrollIntoViewIfNeeded();
 await page.evaluate(center=>window.ecrlTestMap.jumpTo({center,zoom:10}),reference.center);
 await page.waitForFunction(id=>window.ecrlTestMap.areTilesLoaded()&&window.ecrlTestMap.queryRenderedFeatures({layers:[id]}).length>0,alignment);
 const refTarget=await page.evaluate(center=>{const {x,y}=window.ecrlTestMap.project(center);return {x,y}},reference.center);
 const publicCanvas=page.locator('#map canvas');
 if(device==='desktop')await publicCanvas.click({position:refTarget});else await publicCanvas.tap({position:refTarget});
 const ecrlPopup=page.locator('.maplibregl-popup [data-ecrl-reference-segment]');
 await ecrlPopup.waitFor();
 assert.match(await ecrlPopup.innerText(),/Segmen rujukan ECRL/);
 await img('v7-ecrl-z10-tap');
 await page.locator('.maplibregl-popup-close-button').click();
 for(const zoom of [8,13,17]){
  await page.evaluate(({center,zoom})=>window.ecrlTestMap.jumpTo({center,zoom}),{center:reference.center,zoom});
  await page.waitForFunction(id=>window.ecrlTestMap.areTilesLoaded()&&window.ecrlTestMap.queryRenderedFeatures({layers:[id]}).length>0,alignment);
  await img('v7-ecrl-z'+zoom);
 }
 const layer='mrs10-v8-geometry',source='mrs10-v8-physical';
 assert.equal((await page.goto(base+'/unified-map-v8.html')).status(),200);
 const waitForTrackLayers=()=>page.waitForFunction(({layer,source})=>{
  const map=window.ecrlTestMap;
  return map?.isStyleLoaded()&&map.getLayer('mrs10-v8-rail-context')&&map.getLayer(layer)&&map.getSource(source);
 },{layer,source});
 await waitForTrackLayers();
 // Replacing a vector style must restore the shared context and physical layer.
 await page.locator('#theme').click();
 await page.waitForFunction(()=>document.documentElement.dataset.theme==='dark');
 await waitForTrackLayers();
 await page.locator('#theme').click();
 await page.waitForFunction(()=>document.documentElement.dataset.theme==='light');
 await waitForTrackLayers();
 const physical=await page.evaluate(async ({layer,source})=>{
  const map=window.ecrlTestMap,{features}=await map.getSource(source).getData();
  return {count:features.length,approximate:features.filter(f=>f.properties.geometryVerification==='SECONDARY_APPROXIMATE').length,
   width:map.getPaintProperty(layer,'line-width'),
   opacity:map.getPaintProperty(layer,'line-opacity'),
   dash:map.getPaintProperty(layer,'line-dasharray'),
   separate:map.getLayer('mrs10-v8-ecrl-reference-alignment')?.source!==source};
 },{layer,source});
 assert.ok(physical.count>0);
 assert.equal(physical.approximate,0);
 assert.equal(physical.separate,true);
 const approximate=['==',['get','geometryVerification'],'SECONDARY_APPROXIMATE'];
 const w=(matched,secondary)=>['case',approximate,secondary,matched];
 assert.deepEqual(physical.width,['interpolate',['linear'],['zoom'],8,w(2.4,1),11,w(3.2,1.3),13,w(3.8,1.6),15,w(4.3,1.9),17,w(4.8,2.2)]);
 assert.deepEqual(physical.opacity,['case',approximate,0.55,0.85]);
 assert.deepEqual(physical.dash.slice(0,3),['case',approximate,['literal',[1,2]]]);
 const {center,segmentId}=await page.evaluate(async id=>{
  const {features}=await window.ecrlTestMap.getSource(id).getData();
  const edge=features.find(f=>!f.properties.routeIds.length&&f.properties.osmTags?.service==='crossover');
  const [a,b]=edge.geometry.coordinates;
  return {center:[(a[0]+b[0])/2,(a[1]+b[1])/2],segmentId:edge.properties.segmentId};
 },source);
 await page.locator('#map').scrollIntoViewIfNeeded();
 for(const zoom of [8,11,13,15,17]){
  await page.evaluate(({center,zoom})=>window.ecrlTestMap.jumpTo({center,zoom}),{center,zoom});
  await page.waitForFunction(id=>window.ecrlTestMap.areTilesLoaded()&&window.ecrlTestMap.queryRenderedFeatures({layers:[id]}).length>0,layer);
  await img('v8-source-detail-z'+zoom);
 }
 const point=await page.evaluate(center=>{const {x,y}=window.ecrlTestMap.project(center);return {x,y}},center);
 const canvas=page.locator('#map canvas');
 if(device==='desktop')await canvas.click({position:point});else await canvas.tap({position:point});
 const popup=page.locator('.maplibregl-popup');
 await popup.waitFor();
 assert.ok((await popup.innerText()).includes(segmentId),'tap must select the targeted source segment');
 const badge=page.locator('.p01-v8-map-badge');
 assert.equal(await badge.isHidden(),true);
 const provenance=popup.locator('details').first();
 await provenance.locator('summary').click();
 assert.match(await provenance.innerText(),/OSM_TOPOLOGY_MATCHED/);
 await page.locator('.maplibregl-popup-close-button').click();
 await badge.waitFor({state:'visible'});
 await page.locator('#details-toggle').click();
 await page.locator('#approximate').check();
 await page.waitForFunction(async id=>(await window.ecrlTestMap.getSource(id).getData()).features
  .filter(f=>f.properties.geometryVerification==='SECONDARY_APPROXIMATE').length===13,source);
 await page.locator('#approximate').uncheck();
 await page.waitForFunction(async ({source,count})=>(await window.ecrlTestMap.getSource(source).getData()).features.length===count,{source,count:physical.count});
}

async function checkEcrlTapPriority(page,engine,device){
 const referenceLayer='mrs10-v8-ecrl-reference-alignment',trackLayer='mrs10-v8-geometry';
 const fixtureId='QA-APPROXIMATE-OVERLAP';
 const reference=await (await page.request.get(base+'/data/ecrl-reference-alignment.geojson')).json();
 let edge;
 for(const feature of reference.features){
  const coordinates=feature.geometry.coordinates;
  for(let i=1;i<coordinates.length;i++){
   const [a,b]=coordinates.slice(i-1,i+1),length=Math.hypot(b[0]-a[0],b[1]-a[1]);
   if(!edge||length>edge.length)edge={feature,length,center:[(a[0]+b[0])/2,(a[1]+b[1])/2]};
  }
 }
 // Create a coincident test line from public reference data in the browser only.
 await page.route(base+'/data/unified-v8/physical-network.json',async route=>{
  const response=await route.fetch(),network=await response.json();
  const approximate=network.segments.find(s=>s.geometryVerification==='SECONDARY_APPROXIMATE');
  network.segments.push({...approximate,segmentId:fixtureId,routeIds:[],geometry:edge.feature.geometry});
  await route.fulfill({response,json:network});
 });
 assert.equal((await page.goto(base+'/unified-map-v8.html')).status(),200);
 await page.waitForFunction(({referenceLayer,trackLayer})=>{
  const map=window.ecrlTestMap,diagnostics=window.MRS10V8Diagnostics?.snapshot();
  return diagnostics?.stage==='DONE'&&map?.isStyleLoaded()&&map.getLayer(referenceLayer)&&map.getLayer(trackLayer);
 },{referenceLayer,trackLayer});
 await page.locator('#details-toggle').click();
 await page.locator('#approximate').check();
 await page.locator('#map').scrollIntoViewIfNeeded();
 await page.evaluate(center=>window.ecrlTestMap.jumpTo({center,zoom:15}),edge.center);
 const hit={center:edge.center,referenceLayer,trackLayer,fixtureId};
 await page.waitForFunction(async ({center,referenceLayer,trackLayer,fixtureId})=>{
  const map=window.ecrlTestMap,{x,y}=map.project(center);
  const box=[[x-5,y-5],[x+5,y+5]];
  return map.areTilesLoaded()&&
   new Set(map.queryRenderedFeatures(box,{layers:[referenceLayer]}).map(f=>f.properties.segmentId)).size===1&&
   map.getFilter(trackLayer)[2][1].includes(fixtureId)&&
   (await map.getSource('mrs10-v8-physical').getData()).features.some(f=>f.properties.segmentId===fixtureId);
 },hit,{timeout:12000});
 const position=await page.evaluate(center=>{
  const {x,y}=window.ecrlTestMap.project(center);return {x,y};
 },edge.center);
 const canvas=page.locator('#map canvas');
 if(device==='desktop')await canvas.click({position});else await canvas.tap({position});
 const popup=page.locator('.maplibregl-popup');
 await popup.waitFor({state:'visible',timeout:6000});
 await page.locator('#map').screenshot({path:out+'/'+engine+'-'+device+'-ecrl-overlap-popup.png'});
 const provenance=popup.locator('[data-ecrl-reference-segment]');
 assert.equal(await provenance.count(),1,'Rendered ECRL reference must win over approximation. Popup: '+await popup.innerText());
 assert.match(await provenance.locator('a').getAttribute('href'),new RegExp('/way/'+edge.feature.properties.osmWayId+'$'));
 assert.match(await provenance.locator('.reference-qualification').innerText(),/belum disahkan secara kejuruteraan/);
}

async function checkIconZoomTiers(page,engine,device,member){
 const mapSource=member?'mrs10-v8-ecrl-infra':'mrs10-v7-ecrl-localities';
 const panel=page.locator('#ecrl-schematic');
 if(member){
  assert.deepEqual(await page.evaluate(()=>window.ecrlTestMap.getPaintProperty('mrs10-v8-mrt-kajang-interchange','circle-radius')),sizeSpec(interchangeSizes,2));
  await panel.locator('summary').click();
 }
 for(const [zoom,stn,facility] of [[5,8,0],[6,16,0],[9,24,16],[13,34,24],[16,34,26]]){
  await page.evaluate(async ({zoom,mapSource})=>{
   const map=window.ecrlTestMap,{features}=await map.getSource(mapSource).getData();
   map.jumpTo({center:features[5].geometry.coordinates,zoom});
  },{zoom,mapSource});
  await page.waitForFunction(z=>window.ecrlTestMap.getZoom()===z&&window.ecrlTestMap.areTilesLoaded(),zoom);
  if(member){
    await page.waitForFunction(size=>document.getElementById('ecrl-schematic').style.getPropertyValue('--p01-stn-icon')===size+'px',stn);
   const station=panel.locator('.ecrl-schematic-stn .ecrl-design-icon').first();
   assert.equal(await station.evaluate(n=>n.getBoundingClientRect().width),stn);
   assert.ok(await panel.locator('.ecrl-schematic-stn button').first().evaluate(n=>n.getBoundingClientRect().height)>=44);
   for(const [kind,n] of [['pl',7],['depot',2]]){
    const markers=panel.locator('.ecrl-schematic-'+kind+' .ecrl-design-icon:visible');
    assert.equal(await markers.count(),facility?n:0);
    if(facility)assert.deepEqual(await markers.first().evaluate(n=>({width:n.getBoundingClientRect().width,
     color:getComputedStyle(n).backgroundColor})),{width:facility,color:kind==='pl'?'rgb(180, 92, 9)':'rgb(15, 118, 110)'});
   }
   if(zoom===13)await panel.screenshot({path:out+'/'+engine+'-'+device+'-v8-schematic-z13.png'});
  }
  if([5,9,13,16].includes(zoom)){
   if(member)await panel.locator('summary').click();
   await page.locator('.mapbox').screenshot({path:out+'/'+engine+'-'+device+(member?'-v8':'-v7')+'-icons-z'+zoom+'.png'});
   if(member)await panel.locator('summary').click();
  }
 }
 if(member)await panel.locator('summary').click();
}

async function checkRailwayHierarchy(page,engine,device){
 // Deterministic overlap fixture for two existing station identities. Never published as data.
 const coordinate=[101.58,3.17];
 const specs={
  kajang:'mrs10-v7-mrt-kajang',putrajaya:'mrs10-v7-mrt-putrajaya',
  road:'fixture-road-label',water:'fixture-water-label',place:'fixture-place-label'
 };
 await page.route('**/FeatureServer/6/query?*',route=>route.fulfill({json:{features:[
  {attributes:{STN_NAME:'Kwasa Damansara',STN_CODE:'KG01'},geometry:{x:coordinate[0],y:coordinate[1]}}
 ]},headers:{'access-control-allow-origin':'*'}}));
 await page.route('**/FeatureServer/8/query?*',route=>route.fulfill({json:{features:[
  {attributes:{STN_NAME:'Kwasa Damansara',STN_CODE:'PY01'},geometry:{x:coordinate[0],y:coordinate[1]}}
 ]},headers:{'access-control-allow-origin':'*'}}));
 await page.route(base+'/hierarchy-fixture-tiles/**',route=>route.fulfill({status:204}));
 await page.route('https://tiles.openfreemap.org/styles/**',route=>{
  const dark=route.request().url().endsWith('/dark');
  return route.fulfill({json:{
   version:8,sources:{labels:{type:'vector',tiles:[base+'/hierarchy-fixture-tiles/{z}/{x}/{y}.pbf']}},
   layers:[{id:'bg',type:'background',paint:{'background-color':dark?'#16272a':'#dce6e4'}},
    {id:specs.road,type:'symbol',source:'labels','source-layer':'transportation_name',paint:{'text-opacity':dark?0.6:0.8}},
    {id:specs.water,type:'symbol',source:'labels','source-layer':'water_name'},
    {id:specs.place,type:'symbol',source:'labels','source-layer':'place',paint:{'text-opacity':0.9}}
   ]},headers:{'access-control-allow-origin':'*'}});
 });
 assert.equal((await page.goto(base+'/unified-map-v7.html')).status(),200);
 const ready=()=>page.waitForFunction(()=>{
  const d=window.MRS10V7Diagnostics?.snapshot();
  return d?.stage==='DONE'&&d.styleLoaded&&d.webglReady&&d.layerCount>0;
 },null,{timeout:45000});
 const position=()=>page.evaluate(center=>window.ecrlTestMap.jumpTo({center,zoom:12}),coordinate);
 const snapshot=()=>page.evaluate(({specs,coordinate})=>{
  const map=window.ecrlTestMap,point=map.project(coordinate);
  return {
   pick:map.queryRenderedFeatures(point,{layers:[specs.kajang,specs.putrajaya,specs.kajang+'-interchange',specs.putrajaya+'-interchange']}).map(x=>x.layer.id.replace(/-interchange$/,'')),
   road:map.getPaintProperty(specs.road,'text-opacity'),
   water:map.getPaintProperty(specs.water,'text-opacity')??null,
   place:map.getPaintProperty(specs.place,'text-opacity'),
   railOpacity:map.getPaintProperty(specs.putrajaya,'circle-opacity'),
   colours:[map.getPaintProperty(specs.kajang,'circle-color'),map.getPaintProperty(specs.putrajaya,'circle-color')]
  };
 },{specs,coordinate});
 const picture=label=>page.locator('#map').screenshot({path:out+'/'+engine+'-'+device+'-'+label+'.png'});
 const waitForTop=top=>page.waitForFunction(({top,specs,coordinate})=>{
  const map=window.ecrlTestMap;
  return map?.queryRenderedFeatures(map.project(coordinate),{layers:[specs.kajang,specs.putrajaya,specs.kajang+'-interchange',specs.putrajaya+'-interchange']})[0]?.layer.id.replace(/-interchange$/,'')===top;
 },{top,specs,coordinate},{timeout:12000});
 await ready();
 await page.locator('#filters').getByRole('button',{name:'Semua',exact:true}).click();
 await position();
 await waitForTop(specs.putrajaya);
 assert.deepEqual(await page.evaluate(id=>window.ecrlTestMap.getPaintProperty(id+'-interchange','circle-radius'),specs.putrajaya),sizeSpec(interchangeSizes,2));
 const before=await snapshot();
 assert.deepEqual(before.pick,[specs.putrajaya,specs.kajang]);
 assert.equal(before.road,0.8);
 await picture('overview');
 await page.locator('#route-buttons button').filter({hasText:'MRT Kajang'}).click();
 await position();
 await waitForTop(specs.kajang);
 const focus=await snapshot();
 assert.deepEqual(focus.pick,[specs.kajang,specs.putrajaya]);
 assert.equal(focus.road,0.4);
 assert.equal(focus.water,0.5);
 assert.equal(focus.place,before.place);
 assert.equal(focus.railOpacity,0.65);
 assert.deepEqual(focus.colours,before.colours);
 await picture('railway-focus');
 await page.locator('#theme').click();
 await ready();
 await position();
 await waitForTop(specs.kajang);
 assert.equal((await snapshot()).road,0.3);
 await page.locator('#search').fill('PL 1');
 await page.locator('[data-ecrl-identity="ecrl-loop-historical-01"]').click();
 await waitForTop(specs.putrajaya);
 const context=await snapshot();
 assert.equal(context.road,0.6);
 assert.equal(context.water,null);
 assert.equal(context.railOpacity,1);
 await page.locator('#ecrl-context-back').click();
 await page.locator('#route-buttons button').filter({hasText:'MRT Kajang'}).click();
 await page.locator('#reset').click();
 assert.equal(await page.locator('#filters [aria-pressed=true]').innerText(),'ECRL');
 await page.locator('#filters').getByRole('button',{name:'Semua',exact:true}).click();
 await position();
 await waitForTop(specs.putrajaya);
 const reset=await snapshot();
 assert.equal(reset.road,0.6);
 assert.equal(reset.railOpacity,1);
 assert.deepEqual(reset.colours,before.colours);
}

async function checkMemberKeyboardSearch(page){
  const search=page.locator('#search'), searchResults=page.locator('#search-results');
  await search.fill('PL01');
  const result=searchResults.getByRole('button',{name:/ecrl-loop-historical-01/i});
  await result.waitFor();
  await search.press('ArrowDown');
  assert.equal(await result.evaluate(button=>document.activeElement===button),true);
  await result.press('ArrowUp');
  assert.equal(await search.evaluate(input=>document.activeElement===input),true);
  await search.press('ArrowDown');
  await result.press('Escape');
  assert.equal(await search.inputValue(),'');
  assert.equal(await searchResults.isHidden(),true);
  assert.equal(await search.evaluate(input=>document.activeElement===input),true);
  await search.fill('PL01');
  await search.press('ArrowDown');
  await result.press('Enter');
  await page.locator('#ecrl-no-point').waitFor();
  assert.match(await page.locator('#ecrl-no-point').innerText(),/Lokasi PL belum disahkan/);
  assert.equal(await searchResults.isHidden(),true);
  assert.equal(await search.evaluate(input=>document.activeElement===input),true);
  await page.locator('#ecrl-no-point > button').click();
}

async function checkPublicNavigation(page,engine,device){
 const otherDeployments=[];
 page.setDefaultTimeout(12000);
 const recordNavigation=frame=>{
  const url=frame.url();
  if(url.startsWith('http')&&new URL(url).origin!==new URL(base).origin)otherDeployments.push(url);
 };
 page.on('framenavigated',recordNavigation);
 try{
  await page.route('https://cdn.jsdelivr.net/npm/@supabase/**',r=>r.abort());
  await page.goto(base+'/index.html',{waitUntil:'domcontentloaded'});
  await page.locator('#continue').click();
  await page.waitForURL('**/gateway.html');
  await page.locator('[data-category="map"]').click();
  const stage=page.locator('[data-map-audience="public"]');
  await stage.locator('iframe[src="unified-map-v7.html"]').waitFor();
  assert.equal(await page.locator('[data-gis-reference],iframe[src="unified-map-v8.html"]').count(),0);
  await stage.locator('a[href="unified-map-v7.html"]').click();
  await page.waitForURL('**/unified-map-v7.html');
  await page.locator('#search').fill('Kajang');
  assert.ok(await page.locator('#search-results button').count()>0);
  const filter=page.locator('#filters button').last();
  await filter.click();
  assert.equal(await filter.getAttribute('aria-pressed'),'true');
  const fullscreen=page.locator('#p01-v7-fullscreen');
  await fullscreen.click();
  assert.equal(await fullscreen.getAttribute('aria-pressed'),'true');
  await page.screenshot({path:out+'/'+engine+'-'+device+'-public-fullscreen.png'});
  await page.keyboard.press('Escape');
  assert.equal(await fullscreen.getAttribute('aria-pressed'),'false');
  await page.locator('.p01-public-map-nav a[href^="map-language-lab.html"]').click();
  await page.waitForURL('**/map-language-lab.html?railPilot=1');
  await page.locator('#visitor-map canvas').waitFor({timeout:45000});
  const expand=page.locator('#map-expand');
  await expand.click();
  assert.equal(await expand.getAttribute('aria-expanded'),'true');
  await expand.click();
  assert.equal(await expand.getAttribute('aria-expanded'),'false');
  await page.locator('.p01-public-map-nav a[href="ecrl-asset-reference.html"]').click();
  await page.waitForURL('**/ecrl-asset-reference.html');
  const assets=page.locator('#asset-reference-list');
  await assets.locator('li').first().waitFor();
  assert.equal(await assets.locator('[data-type=STN]').count(),16);
  assert.equal(await assets.locator('[data-type=PL]').count(),7);
  assert.equal(await assets.locator('[data-type=DEPOT]').count(),2);
  assert.equal(await assets.getByText('STN10',{exact:false}).count(),0);
  await checkPublicAssetLookup(page);
  await page.locator('[data-asset-kind=ALL]').click();
  await page.locator('#asset-search').fill('STN12');
  assert.equal(await assets.locator('li').count(),1);
  assert.match(await assets.innerText(),/Lokasi fizikal belum disahkan/);
  await page.locator('#asset-search').fill('');
  await page.locator('[data-asset-kind=PL]').click();
  assert.equal(await assets.locator('li').count(),7);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
  await page.screenshot({path:out+'/'+engine+'-'+device+'-ecrl-public.png'});
  await page.locator('.p01-public-map-nav a[href="gateway.html#map"]').click();
  await page.waitForURL('**/gateway.html#map');
  await page.locator('[data-map-audience="public"] iframe[src="unified-map-v7.html"]').waitFor();
  await page.locator('[data-map-audience="public"] a[href="unified-map-v7.html"]').click();
  await page.locator('footer a[href="./ampang-line-r219.html"]').click();
  await page.waitForURL('**/ampang-line-r219.html');
  await page.locator('a[href="./gateway.html#map"]').click();
  await page.waitForURL('**/gateway.html#map');
  await page.locator('a[href="index.html"]').first().click();
  await page.waitForURL('**/index.html');
  assert.deepEqual(otherDeployments,[]);
 }finally{page.off('framenavigated',recordNavigation)}
}
async function checkUnavailableRenderer(browser){
 const page=await browser.newPage();
 try{
  await page.route(moduleRoot+'**',r=>r.abort());
  await page.route(arcgis,emptyGis);
  for(const version of [7,8]){
   assert.equal((await page.goto(base+'/unified-map-v'+version+'.html')).status(),200);
   await page.waitForFunction(v=>window['MRS10V'+v+'Diagnostics']?.snapshot()?.stage==='DONE'&&
    document.querySelector('#lineup li')&&document.querySelector('#map-error')?.textContent.includes('gagal dimuatkan'),version);
   assert.match(await page.locator('#map-error').innerText(),/Peta geografi gagal dimuatkan/);
   assert.ok(await page.locator('#lineup li').count()>0);
  }
  console.log('P01_MAPLIBRE_UNAVAILABLE_CATALOGUE_PASS V7 V8');
 }finally{await page.close()}
}
for(const [engine,driver] of [['chromium',chromium],['webkit',webkit]]){
 const browser=await driver.launch({headless:true,args:engine==='chromium'?['--use-gl=angle','--use-angle=swiftshader','--enable-webgl']:[]});
 try{
  if(!batchOnly&&!sharedOnly&&!hierarchyOnly&&!compositionOnly&&!iconsOnly&&!privateR57&&!railDetailOnly&&!ecrlTapOnly&&!memberAlignmentRetryOnly&&engine==='chromium')await checkUnavailableRenderer(browser);
  for(const [device,originalWidth,height] of profiles){
   const width=(privateR57||railDetailOnly||ecrlTapOnly)&&device==='ipad'?700:originalWidth;
   if((batchOnly||sharedOnly||hierarchyOnly)&&!["desktop","iphone"].includes(device))continue;
   if((railDetailOnly||ecrlTapOnly)&&device==='iphone-landscape')continue;
   if(memberAlignmentRetryOnly&&!['desktop','iphone'].includes(device))continue;
   const page=await browser.newPage({viewport:{width,height},hasTouch:device!=='desktop',isMobile:device!=='desktop'});
   // Run the local smoke test with the application's opt-out for external analytics.
   await page.addInitScript(()=>Object.defineProperty(navigator,'globalPrivacyControl',{value:true}));
   const errors=[];
   const localFailures=[];
   page.on('response',r=>{if(r.url().startsWith(base+'/')&&!r.ok())localFailures.push(new URL(r.url()).pathname)});
   page.on('pageerror',e=>errors.push(e.message));
   page.on('console',m=>{if(/^V8_MAP_LAYER_INSTALL_FAILED/.test(m.text())) errors.push(m.text())});
   if(privateR57)await page.route('**/*',route=>route.request().url().startsWith(base+'/')?route.fallback():route.abort('blockedbyclient'));
   const allowedAssets=new Set(['maplibre-gl.css','maplibre-gl.mjs','maplibre-gl-shared.mjs','maplibre-gl-worker.mjs']);
   await page.route(moduleRoot+'**',async r=>{
    const name=new URL(r.request().url()).pathname.split('/').pop();
    assert.ok(allowedAssets.has(name),name);
    return r.fulfill({
     path:vendor+'/'+name,contentType:name.endsWith('.css')?'text/css':'application/javascript',
     headers:{'access-control-allow-origin':'*'}
    });
   });
   await page.route(base+'/assets/p01-maplibre.js',r=>r.fulfill({body:loaderWithProbe,contentType:'application/javascript'}));
   await page.route('https://tiles.openfreemap.org/styles/**', r=>r.fulfill({json:{version:8,sources:{},layers:[{id:'bg',type:'background',paint:{'background-color':'#dce6e4'}}]},headers:{'access-control-allow-origin':'*'}}));
   await page.route(arcgis,emptyGis);
   try{
    if(memberAlignmentRetryOnly){
     await checkMemberAlignmentRetry(page,device);
     assert.deepEqual(errors,[]);
     assert.deepEqual(localFailures,['/data/ecrl-reference-alignment.geojson']);
     rows.push({engine,device,status:'PASS',memberAlignmentRetry:true,referenceSegments:453});
     continue;
    }
    if(ecrlTapOnly){
     await checkEcrlTapPriority(page,engine,device);
     assert.deepEqual(errors,[]);
     assert.deepEqual(localFailures,[]);
     rows.push({engine,device,status:'PASS',ecrlReferencePriority:true,approximateOverlapFixture:true});
     continue;
    }
    if(railDetailOnly){
     await checkRailDetail(page,engine,device);
     assert.deepEqual(errors,[]);
     assert.deepEqual(localFailures,[]);
     rows.push({engine,device,status:'PASS',railDetail:true,ecrlReferences:453,zoomStops:5,approximateOptIn:true});
     continue;
    }
    if(privateR57){
     await checkOwnerRecovery(page,device);
     assert.deepEqual(errors,[]);
     assert.deepEqual(localFailures,[]);
     rows.push({engine,device,status:'PASS',referenceAssets:3,publicAndMemberIsolation:true,badgeRestore:true,holdInventory:[7,2]});
     continue;
    }
    if(iconsOnly){
     assert.equal((await page.goto(base+'/unified-map-v7.html')).status(),200);
     await page.waitForFunction(()=>window.ecrlTestMap?.getLayer('mrs10-v7-ecrl-localities-point')&&window.ecrlTestMap.isStyleLoaded());
     const publicScales=await page.evaluate(()=>{
      const map=window.ecrlTestMap;
      return {station:map.getLayoutProperty('mrs10-v7-ecrl-localities-point','icon-size'),
       facilityLayer:!!map.getLayer('mrs10-v7-ecrl-loop-reference')};
     });
     assert.deepEqual(publicScales,{station:sizeSpec(stnSizes,34),facilityLayer:false});
     await checkIconZoomTiers(page,engine,device,false);
     await checkMemberC2Type2(page,engine,device);
     await checkIconZoomTiers(page,engine,device,true);
     assert.deepEqual(errors,[]);
     assert.deepEqual(localFailures,[]);
     rows.push({engine,device,status:'PASS',iconZoomTiers:5,publicV7:true,memberV8:true,c2Popups:4});
     continue;
    }
    if(compositionOnly){
     await checkMapComposition(page,engine,device);
     await checkIconZoomTiers(page,engine,device,false);
     await checkAlignmentEvidence(page,engine,device);
     await checkMemberReferenceParity(page,engine,device);
     await checkMemberC2Type2(page,engine,device);
     await checkIconZoomTiers(page,engine,device,true);
     await checkReferenceRoundtrip(page,device);
     if(device==='desktop'){
      await checkSharedIdentity(page);
      await checkAlignmentRetry(page);
      await checkMemberAlignmentRetry(page,device);
      await checkAssetIdentityRetry(page);
      await checkCatalogueRetry(page);
      await checkCatalogueMapHandoff(page);
      await checkGatewayAssetContinuity(page);
      assert.equal((await page.goto(base+'/unified-map-v8.html')).status(),200);
      const lanchang=await page.evaluate(()=>{
       const {dataContract}=window.MRS10P01MapCore.createEcrlContext();
       const current=dataContract.records.find(row=>row.code==='PL06');
       const evidence=window.MRS10ECRLAlignmentEvidence.passingLoops.find(row=>row.code==='PL06');
       return {contractSection:current.section,evidenceSection:evidence.section,historicalSection:evidence.historicalSection};
      });
      assert.deepEqual(lanchang,{contractSection:'C1',evidenceSection:'C1',historicalSection:'B'});
     }
     assert.deepEqual(errors,[]);
     assert.ok(localFailures.every(path=>path==='/data/ecrl-public-identity-v1.json'||
      device==='desktop'&&path==='/data/ecrl-reference-alignment.geojson'));
     rows.push({engine,device,status:'PASS',mapComposition:true,memberReferenceParity:true,physicalLayersUnchanged:true,
      plReferenceCards:4,plReferenceMarkers:0,alignmentRetry:device==='desktop',
      memberAlignmentRetry:device==='desktop',iconZoomTiers:5,touch:device!=='desktop'});
     continue;
    }
    if(hierarchyOnly){
     await checkRailwayHierarchy(page,engine,device);
     assert.deepEqual(errors,[]);
     assert.deepEqual(localFailures,[]);
     rows.push({engine,device,status:'PASS',railwayHierarchy:true,renderedOverlap:true,basemapLabelFocus:true});
     continue;
    }
    if(sharedOnly){
     await checkSharedIdentity(page);
     assert.deepEqual(errors,[]);
     assert.ok(localFailures.every(path=>path==='/data/ecrl-public-identity-v1.json'));
     rows.push({engine,device,status:'PASS',sharedIdentity:true,g1DataStaticBoundary:true,referenceContext:true});
     continue;
    }
    if(batchOnly){
     assert.equal((await page.goto(base+'/ecrl-asset-reference.html')).status(),200);
     await checkPublicAssetLookup(page);
     assert.equal((await page.goto(base+'/unified-map-v8.html')).status(),200);
     await page.waitForFunction(()=>{
      const d=window.MRS10V8Diagnostics?.snapshot();
      return d?.stage==='DONE'&&d.styleLoaded&&d.webglReady&&d.ecrl?.layersPresent;
     },null,{timeout:45000});
     await checkMemberKeyboardSearch(page);
     assert.equal(await page.evaluate(()=>window.MRS10V8Diagnostics.snapshot().ecrl.physicalSegments),0);
     assert.deepEqual(errors,[]);
     assert.deepEqual(localFailures,[]);
     rows.push({engine,device,status:'PASS',publicAssetLookup:true,memberKeyboardSearch:true});
     continue;
    }
    await checkPublicNavigation(page,engine,device);
    assert.equal((await page.goto(base+'/unified-map-v7.html')).status(),200);
    await page.waitForFunction(()=>{
     const d=window.MRS10V7Diagnostics?.snapshot();
     return d?.stage==='DONE'&&d.styleLoaded&&d.webglReady&&d.layerCount>0;
    },null,{timeout:45000});
    assert.equal(await page.evaluate(()=>window.ecrlTestVersion),'6.13.0');
    assert.equal((await page.goto(base+'/unified-map-v8.html')).status(),200);
    assert.equal(await page.evaluate(()=>window.ecrlTestVersion),'6.13.0');
    assert.equal(await page.evaluate(()=>window.MRS10RailwayDataContractV1.VERSION),1);
    assert.equal(await page.locator('.mrs10-product-badge').innerText(),'MR-S10 · Railway Intelligence');
    await page.waitForFunction(()=>{const d=window.MRS10V8Diagnostics?.snapshot();return d?.stage==='DONE'&&d.styleLoaded&&d.webglReady&&d.ecrl?.layersPresent},null,{timeout:45000});
    await checkMemberKeyboardSearch(page);
    await page.locator('#filters').getByRole('button',{name:'ECRL',exact:true}).click();
    await page.locator('#map-fullscreen').click();
    const panel=page.locator('#ecrl-schematic');
    assert.equal(await panel.locator('[data-schematic-asset]').count(),25);
    assert.deepEqual(await page.evaluate(()=>window.ecrlTestMap.getLayoutProperty('mrs10-v8-ecrl-infra-station-marker','icon-size')),
     sizeSpec(stnSizes,34));
    for(const [tier,zoom,pl,depot,spur,stnSize,facilitySize] of [['far',7,0,0,0,16,0],['mid',9,7,2,0,24,16],['near',12,7,2,7,24,16]]){
     await page.evaluate(z=>window.ecrlTestMap.jumpTo({center:[103,3.8],zoom:z}),zoom);
     await page.waitForFunction(k=>document.querySelector('#ecrl-schematic').dataset.detail===k,tier);
     if(tier==='far')await panel.locator('summary').click();
     assert.match(await panel.innerText(),/bukan peta jajaran fizikal/);
     for(const [type,n] of [['stn',16],['pl',pl],['depot',depot],['spur',spur]])
      assert.equal(await panel.locator('.ecrl-schematic-'+type+':visible').count(),n);
     const size=await panel.locator('.ecrl-schematic-stn .ecrl-design-icon').first().evaluate(n=>n.getBoundingClientRect().width);
     assert.equal(size,stnSize);
     if(pl)assert.equal(await panel.locator('.ecrl-schematic-pl .ecrl-design-icon').first().evaluate(n=>n.getBoundingClientRect().width),facilitySize);
     if(depot)assert.equal(await panel.locator('.ecrl-schematic-depot .ecrl-design-icon').first().evaluate(n=>n.getBoundingClientRect().width),facilitySize);
     const panelBox=await panel.boundingBox(), fullscreenBox=await page.locator('#map-fullscreen').boundingBox();
     assert.ok(panelBox.x>=fullscreenBox.x+fullscreenBox.width);
     if(device==='iphone'||tier==='near')await page.screenshot({path:`${out}/${engine}-${device}-${tier}.png`});
    }
    await panel.locator('[data-schematic-asset="ecrl-loop-historical-01"]').click();
    await page.locator('#ecrl-no-point').waitFor();
    assert.match(await page.locator('#ecrl-no-point').innerText(),/Lokasi PL belum disahkan/);
    await page.locator('#ecrl-no-point > button').click();
    assert.equal(await page.evaluate(()=>window.MRS10ECRLCandidateQA.inspectAsset('ecrl-stn-11')),true);
    const canvas=page.locator('#map canvas');
    const hit=await page.waitForFunction(()=>{
     const m=window.ecrlTestMap,n='mrs10-v8-ecrl-infra';
     const info=m?.getImage(n+'-train');
     if(!info||!m.isStyleLoaded())return null;
     const matched=m.queryRenderedFeatures({layers:[n+'-station-marker']}).find(f=>f.properties.assetId==='ecrl-stn-11');
     if(!matched)return null;
     return {size:info.data.width/info.pixelRatio,point:m.project(matched.geometry.coordinates)};
    },null,{timeout:10000});
    const {point,size}=await hit.jsonValue();
    assert.equal(size,34);
    await canvas.click({position:point});
    const popup=page.locator('.p01-map-popup');
    await popup.getByText('STN12 · Kota SAS',{exact:true}).waitFor();
    const measure=()=>page.evaluate(()=>{
     const bounds=s=>document.querySelector(s).getBoundingClientRect();
     const p=bounds('.p01-map-popup'),c=bounds('.maplibregl-popup-close-button');
     const overlaps=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
     const controls=['#map-fullscreen','#my-location','.maplibregl-ctrl-top-right'];
     return {inside:p.top>=0&&p.left>=0&&p.bottom<=innerHeight+1&&p.right<=innerWidth+1,
      obstruction:controls.some(s=>overlaps(p,bounds(s))),
      closeVisible:c.top>=p.top&&c.bottom<=p.bottom&&c.width>=44&&c.height>=44};
    });
    assert.deepEqual(await measure(),{inside:true,obstruction:false,closeVisible:true});
    await popup.locator('.ecrl-engineering > summary').click();
    assert.equal(await popup.locator('.ecrl-engineering').evaluate(e=>e.open),true);
    assert.ok(await popup.locator('.maplibregl-popup-content').evaluate(e=>{
     e.scrollTop=e.scrollHeight;
     return e.scrollTop>0;
    }));
    assert.deepEqual(await measure(),{inside:true,obstruction:false,closeVisible:true});
    await page.screenshot({path:`${out}/${engine}-${device}-popup.png`});
    await popup.locator('.maplibregl-popup-close-button').click();
    await popup.waitFor({state:'detached'});
    const fullscreen=page.locator('#map-fullscreen');
    await fullscreen.click();
    await page.waitForFunction(()=>!document.fullscreenElement&&!document.querySelector('.mapbox').classList.contains('is-fullscreen'));
    await page.locator('.mapbox').evaluate(box=>{
     box.requestFullscreen=()=>Promise.reject(new Error('Fullscreen API unavailable'));
    });
    await fullscreen.click();
    await page.waitForFunction(()=>!document.querySelector('#map-fullscreen').disabled);
    assert.equal(await fullscreen.getAttribute('aria-label'),'Keluar daripada skrin penuh');
    assert.equal(await fullscreen.getAttribute('aria-pressed'),'true');
    assert.equal(await page.evaluate(()=>document.fullscreenElement),null);
    await canvas.focus();
    await page.keyboard.press('Escape');
    assert.equal(await fullscreen.getAttribute('aria-label'),'Skrin penuh');
    assert.equal(await fullscreen.getAttribute('aria-pressed'),'false');
    assert.equal(await fullscreen.evaluate(button=>document.activeElement===button),true);
    assert.equal(await page.locator('.mapbox.is-fullscreen').count(),0);
    await fullscreen.click();
    await fullscreen.click();
    await page.waitForFunction(()=>document.querySelector('#map-fullscreen').getAttribute('aria-pressed')==='false');
    assert.equal(await page.evaluate(()=>window.MRS10V8Diagnostics.snapshot().ecrl.physicalSegments),0);
    assert.deepEqual(errors,[]);
    assert.deepEqual(localFailures,[]);
    rows.push({engine,device,status:'PASS',maplibre:'6.13.0',publicV7:true,publicNavigation:true,tiers:[[16,0,0,0],[16,7,2,0],[16,7,2,7]],stationPopup:true,popupScroll:true,controlsClear:true,plNoPoint:true,fullscreenFallbackEscape:true});
   }catch(e){rows.push({engine,device,status:'FAIL',error:String(e.stack||e)});if(!privateR57)await page.screenshot({path:`${out}/${engine}-${device}-fail.png`}).catch(()=>{})}
   finally{await fs.writeFile(out+'/visual-qa.json',JSON.stringify(rows,null,2));console.log(JSON.stringify(rows.at(-1)));await page.close()}
  }
 }finally{await browser.close()}
}
if(rows.some(row=>row.status==='FAIL'))process.exitCode=1;
