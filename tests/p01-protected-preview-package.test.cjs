'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const pkg=process.env.P01_PREVIEW_PACKAGE;
assert.ok(pkg,'Set P01_PREVIEW_PACKAGE to the generated package root');
const staticRoot=path.join(pkg,'.vercel','output','static');
const read=(root,file)=>fs.readFileSync(path.join(root,file),'utf8');
const json=(root,file)=>JSON.parse(read(root,file));
const manifest=json(pkg,'release-manifest.json');

test('package uses checked-out SHA, includes source-exact map and keeps config outside served assets',()=>{
 const expected=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
 const stamp=JSON.parse(read(staticRoot,'assets/build-info.js').match(/Object\.freeze\((.*)\);/)[1]);
 assert.equal(manifest.sourceSha,expected);
 assert.equal(manifest.target,'preview');
 assert.equal(stamp.gitSha,expected);
 assert.equal(stamp.environment,'preview');
 assert.equal(stamp.deploymentId,null);
 assert.equal(stamp.deploymentUrl,null);
 for(const file of ['gateway.html','unified-map-v7.html','unified-map-v8.html','assets/access.js',
  'data/ecrl-reference-alignment.geojson','assets/p01-maplibre.js','assets/p01-maplibre-worker.js','assets/unified-ecrl/route-lab-ui.js','assets/unified-ecrl/railway-data-contract-v1.js']){
  assert.equal(read(staticRoot,file),execFileSync('git',['show',expected+':'+file],{encoding:'utf8'}),file);
 }
 assert.equal(read(pkg,'vercel.json'),read(process.cwd(),'vercel.json'));
 for(const file of ['vercel.json','release-manifest.json','data/owner-project-registry.json','api','supabase','assets/quiz-core.js','data/regional-gis/source','engineering/pipeline','data/ecrl-engineering-alignment.geojson']){
  assert.equal(fs.existsSync(path.join(staticRoot,file)),false,file);
 }
});

test('prebuilt routes preserve gateway and global security headers from repository configuration',()=>{
 const config=json(pkg,'.vercel/output/config.json');
 assert.equal(config.version,3);
 assert.deepEqual(config.routes.at(-1),{handle:'filesystem'});
 const validate=(uri,expected)=>{
  const headers=Object.assign({},...config.routes.filter(route=>route.src&&new RegExp(route.src).test(uri)).map(route=>route.headers));
  assert.deepEqual(headers,expected);
 };
 const global={'X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'};
 validate('/gateway.html',{'Cache-Control':'private, no-store, max-age=0','Referrer-Policy':'no-referrer',...global});
 validate('/assets/p01-maplibre-worker.js',global);
 validate('/unified-map-v8.html',global);
});

test('manifest covers every packaged file and matches their SHA-256 digests',()=>{
 const expected=fs.readdirSync(pkg,{recursive:true,withFileTypes:true})
  .filter(entry=>entry.isFile()).map(entry=>path.relative(pkg,path.join(entry.parentPath,entry.name)).split(path.sep).join('/'))
  .filter(file=>file!=='release-manifest.json').sort();
 assert.deepEqual(manifest.files.map(file=>file.path).sort(),expected);
 for(const {path:file,sha256} of manifest.files){
  assert.equal(createHash('sha256').update(fs.readFileSync(path.join(pkg,file))).digest('hex'),sha256,file);
 }
});

test('Public ECRL identity is derived from V1 and exposes only existing identity fields',()=>{
 const vm=require('node:vm');
 const mapCore=require('../assets/p01-map-core.js');
 const deps={
  MRS10UnifiedECRL:require('../assets/unified-ecrl/adapter.js'),
  MRS10ECRLMasterIntelligence:require('../assets/unified-ecrl/master-intelligence.js'),
  MRS10RailwayDataContractV1:require('../assets/unified-ecrl/railway-data-contract-v1.js')
 };
 for(const file of ['data.js','i18n.js']){
  vm.runInNewContext(read(process.cwd(),'assets/unified-ecrl/source/'+file),{window:deps});
 }
 const {dataContract,adapter}=mapCore.createEcrlContext(deps);
 const projected=json(staticRoot,'data/ecrl-public-identity-v1.json');
 assert.deepEqual(Object.keys(projected).sort(),['corridor','records','version']);
 assert.equal(projected.version,dataContract.version);
 assert.equal(projected.corridor,dataContract.corridor);
 assert.equal(projected.records.length,32);
 assert.deepEqual(projected.records,mapCore.publicAssetIdentity(dataContract,adapter));
 for(const [i,row] of projected.records.entries()){
  assert.deepEqual(Object.keys(row).sort(),['assetId','code','name','section','type']);
  if(i<25)for(const key of Object.keys(row))assert.equal(row[key],dataContract.records[i][key]);
  else assert.equal(row.code,null);
 }
 assert.deepEqual(mapCore.findPublicAssets(projected.records,'PL 1','PL').map(r=>r.code),['PL01']);
 assert.deepEqual(mapCore.findPublicAssets(projected.records,'ecrl-depot-kuantan').map(r=>r.type),['DEPOT']);
 assert.deepEqual(mapCore.findPublicAssets(projected.records,'STN10'),[]);
 for(const html of ['unified-map-v7.html','ecrl-asset-reference.html']){
  assert.doesNotMatch(read(staticRoot,html),/src="[^"]*unified-ecrl\//);
 }
});

test('Preview serves the MRS10 identity without personal records or source maps',()=>{
 const entries=fs.readdirSync(staticRoot,{recursive:true,withFileTypes:true}).filter(entry=>entry.isFile());
 const paths=entries.map(entry=>path.relative(staticRoot,path.join(entry.parentPath,entry.name)));
 assert.ok(paths.every(file=>!/\.(?:map|pem|key)$/i.test(file)&&!/(?:^|[\\/])\.env(?:[.]|$)/i.test(file)));
 assert.ok(paths.every(file=>!/(?:^|[\\/])(?:r57[.\-_]|owner-profile[.\-_])/i.test(file)));
 for(const file of paths.filter(file=>/\.(?:html|js|mjs|json|jsonld|geojson|css|md|xml|svg|txt)$/i.test(file))){
  const body=read(staticRoot,file);
  assert.doesNotMatch(body,/khairul\s+adam|阿当93|"@type"\s*:\s*"Person"|^\s*(?:\/\/|\/\*)[#@]\s*sourceMappingURL\s*=/im,file);
  assert.doesNotMatch(body,/\b[\w.%+-]+@(?:gmail|icloud|yahoo|outlook|hotmail)\.[a-z]+|-----BEGIN [A-Z ]*PRIVATE KEY-----/i,file);
 }
 assert.equal(read(staticRoot,'robots.txt'),'User-agent: *\nDisallow: /\n');
 assert.ok(!fs.existsSync(path.join(staticRoot,'sitemap.xml')));
 assert.match(read(staticRoot,'portfolio.html'),/href="mailto:contact@mrs10\.com"/);
 assert.doesNotMatch(read(staticRoot,'index.html'),/rel="canonical"|property="og:url"|"sameAs"/);
});
