/* MR-S10 Owner-only project oversight UI (no write/deploy privileges).
 * PUBLIC data registry contains non-secret evidence ONLY, never Owner/private data.
 * Server-validated RailwayAccess.canAdmin gates dashboard rendering and data reads.
 */
(()=>{
 'use strict';
 const A=window.RailwayAccess;
 const POLICY=window.MRLCheckpointPolicy;
 const gate=document.getElementById('auth-gate');
 const message=document.getElementById('gate-message');
 const dashboard=document.getElementById('dashboard');
 const refreshButton=document.getElementById('refresh-dashboard');
 const $=id=>document.getElementById(id);
 let pending=false,lastAuthorized=false,refreshCount=0,lastRefreshAt=0,roleRevision=0;
 const adminActive=()=>Boolean(A?.canAdmin&&A.status==='authenticated');
 const el=(tag,cls,value)=>{
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(value!=null)node.textContent=String(value);
  return node;
 };
 const safeLink=(title,url)=>{
  if(typeof url!=='string'||!url.startsWith('https://'))return null;
  const link=el('a','',title+' ↗');
  link.href=url;link.target='_blank';link.rel='noopener noreferrer';
  return link;
 };
 const badge=(text,state)=>{const b=el('span','pill',text);b.dataset.state=state||text;return b;};
 const dateLabel=(date)=>{
  const d=new Date(String(date||''));if(Number.isNaN(d.getTime()))return 'Time unverified';
  return new Intl.DateTimeFormat('en-MY',{day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Kuala_Lumpur'}).format(d);
 };
 function guard(){
  if(!adminActive()){
   if(lastAuthorized){
    roleRevision++;
    for(const id of ['project-grid','github-live','vercel-live','source-coverage','roadmap','action-hub']){
     $(id)?.replaceChildren();
    }
    for(const id of ['registry-date','registry-sync-status','project-count','future-count','issues-count','two-way-state','refresh-state']){
     const node=$(id);
     if(node){node.textContent='';delete node.dataset.mode;}
    }
   }
   lastAuthorized=false;
   dashboard.hidden=true;gate.hidden=false;
   const status=A?.status||'unavailable';
   message.textContent=['initializing','restoring-session','validating-user','role-pending','exchanging-code'].includes(status)
    ?'Verifying the current Supabase Owner/Admin session…'
    :'Owner access unavailable. This page does not bypass login; return to Gateway after authentication is repaired.';
  }else{
   gate.hidden=true;dashboard.hidden=false;
   if(!lastAuthorized){lastAuthorized=true;void refresh();}
  }
 }
 function validateRegistry(r){
  if(!r||r.schemaVersion!=='1.0.0'||!Array.isArray(r.projects)||r.projects.length!==3||
   !r.projects.every(p=>p.id&&p.name&&Array.isArray(p.facts)&&Array.isArray(p.deployments)))throw new Error('Registry incomplete or invalid');
  return r;
 }
 function renderProjects(registry,isLive){
  $('project-count').textContent=String(registry.projects.length);
  $('future-count').textContent=String(registry.consolidation?.futureProducts||'—');
  $('issues-count').textContent=String(POLICY?POLICY.summary(registry).unresolved:registry.projects.reduce((n,p)=>n+(p.issues?.length||0),0));
  $('registry-date').textContent=(isLive?'GitHub Registry · ':'Fallback snapshot · ')+dateLabel(registry.capturedOn);
  const hub=$('action-hub');
  if(isLive)window.MRLIssueHandoff?.renderActionHub(registry,hub);
  else if(hub)hub.replaceChildren(el('p','stale-project-warning','LIVE REGISTRY UNAVAILABLE · Historical issues and decisions are not actionable until verified. Retry Refresh sources.'));
  const host=$('project-grid');host.replaceChildren();
  for(const project of registry.projects){
   const card=el('article','project');
   const issues=project.issues||[];
   const active=issues.filter(i=>!POLICY?.classifyIssue(i).isResolved);
   const solved=issues.filter(i=>POLICY?.classifyIssue(i).isResolved);
   const stage=active.length?project.overall:
    (solved.length&&solved.every(i=>POLICY.classifyIssue(i).state==='READY_FOR_GO')?'READY_FOR_GO':
    solved.length?'SOLVED':project.overall);
   const top=el('div','project-top');top.append(el('span','project-code',project.code),badge(stage));
   card.append(top,el('h3','',project.name),el('p','phase',project.phase));
   if(!isLive)card.append(el('p','stale-project-warning','SNAPSHOT ONLY — live status and next action not verified.'));
   const facts=el('ul','facts');
   for(const f of project.facts.slice(0,1)){
    const row=el('li','fact');
    row.append(el('span','name',f.label+' · '+dateLabel(f.verifiedOn)),el('span','value',f.value));
    facts.append(row);
   }
   card.append(facts);
   if(active.length){
    const list=el('details','open-items');
    const summary=el('summary','',active.length+' unresolved checks · View');
    list.append(summary);
    const items=el('ul','facts');
    for(const issue of active){
     const li=el('li','fact');
     li.append(el('span','name',(isLive?'':'HISTORICAL · ')+issue.kind+' · '+issue.label),el('span','value',issue.detail));
     const action=isLive?window.MRLIssueHandoff?.issueActions(project,issue):null;
     if(action)li.append(action);
     items.append(li);
    }
    list.append(items);card.append(list);
   }
   if(solved.length){
    const archive=el('details','completed-checks');
    archive.append(el('summary','', solved.length+' SOLVED / READY FOR GO · Verified'));
    const list=el('ul','facts');
    for(const issue of solved){
     const item=el('li','fact');
     item.append(el('span','name',POLICY.classifyIssue(issue).label+' · '+issue.label));
     item.append(el('span','value',issue.resolution?.summary||'Closure validated by QA evidence; see links below.'));
     const proof=isLive?window.MRLIssueHandoff?.issueActions(project,issue):null;
     if(proof)item.append(proof);
     list.append(item);
    }
    archive.append(list);card.append(archive);
   }
   if(project.facts.length>1){
    const details=el('details','extra-facts');
    details.append(el('summary','', 'Historical QA & all evidence · '+project.facts.length+' entries'));
    const extra=el('ul','facts');
    for(const item of project.facts.slice(1)){
     const entry=el('li','fact');
     entry.append(el('span','name',item.label+' · '+dateLabel(item.verifiedOn)),el('span','value',item.value));
     extra.append(entry);
    }
    details.append(extra);card.append(details);
   }
   for(const d of project.deployments){
    const row=el('div','fact');
    row.append(el('span','name',d.name+' · Vercel snapshot '+dateLabel(d.verifiedOn)));
    const label=el('span','value',d.status);
    if(d.status.startsWith('BLOCKED'))label.style.color='var(--bad)';
    row.append(label);
    card.append(row);
   }
   const next=el('div','next');
   next.append(el('div','label','NEXT VERIFIED ACTION'),
    el('p','',!isLive?'Live Registry temporarily unavailable. Do not repeat old instructions; retry Refresh to verify the current next action.':active.length?project.nextDecision:
     'Semua isu direkodkan sebagai SOLVED atau READY FOR GO mengikut bukti. Semak kelulusan Owner sebelum apa-apa pelepasan.'));
   card.append(next);
   const links=el('div','links');
   for(const l of project.links||[]){const link=safeLink(l.name,l.url);if(link)links.append(link);}
   if(links.childNodes.length)card.append(links);
   host.append(card);
  }
  const roadmap=$('roadmap');roadmap.replaceChildren();
  roadmap.append(el('h2','', 'MRL’S10 — future 2-product architecture'));
  const a=el('p','');a.append(el('strong','', 'WEBSITE  '),el('span','',registry.consolidation.futureWeb));
  const b=el('p','');b.append(el('strong','', 'APP  '),el('span','',registry.consolidation.futureApp));
  roadmap.append(a,b,el('p','support','Current state: 3 separate development tracks. Merge the ECRL Web Simulator only after independent QA, security and corridor-data acceptance. Domain '+registry.consolidation.domain+' is proposed, not registered or verified.'));
 }
 function renderSourceCoverage(registry){
  const host=$('source-coverage');host.replaceChildren();
  for(const s of registry.sources||[]){
   const row=el('div','proof');
   row.dataset.source=s.id;
   const left=el('div','');
   left.append(el('strong','',s.label),el('p','meta',s.notes));
   const status=s.sync==='live-on-open'?'LIVE CHECK':s.sync==='snapshot'?'DATED SNAPSHOT':s.sync==='checkpoint'?'MANUAL CHECKPOINT':s.sync==='verified-checkpoint'?'VERIFIED ENTRY':'NOT CONNECTED';
   const right=el('span','state',status);
   if(s.sync==='live-on-open')right.classList.add('live');
   row.append(left,right);host.append(row);
  }
 }
 // GitHub Registry is the source of truth: no redeploy needed for a verified checkpoint commit.
 // Uses only public repository data; never place secrets or sensitive Owner records in the registry.
 // Live GitHub Registry has priority. GitHub API may rate-limit public Safari traffic:
 // retry through the public raw branch endpoint before falling back to a local build snapshot.
 async function loadRegistry(){
  const repo='khairuladamm1993-web/khairul-adam-ecrlrailway-malaysia-portfolio';
  const ref='feature/owner-r23-verified-checkpoint-sync';
  const path='data/owner-project-registry.json';
  const url='https://api.github.com/repos/'+repo+'/contents/'+path+'?ref='+encodeURIComponent(ref)+'&_mrl='+Date.now();
  const sourceProblems=[];
  const verify=(value)=>{
   const parsed=validateRegistry(value);
   if(parsed.checkpointSynchronization?.branch!==ref)throw new Error('Registry branch mismatch');
   return parsed;
  };
  try{
   const res=await fetch(url,{cache:'no-store',headers:{Accept:'application/vnd.github+json'}});
   if(!res.ok)throw new Error('API HTTP '+res.status);
   const payload=await res.json();
   if(payload.encoding!=='base64'||typeof payload.content!=='string'||typeof payload.sha!=='string')
    throw new Error('Invalid API format');
   const buffer=Uint8Array.from(atob(payload.content.replace(/\s/g,'')),c=>c.charCodeAt(0));
   const parsed=verify(JSON.parse(new TextDecoder().decode(buffer)));
   return {data:parsed,live:true,source:'GitHub Contents API',sha:payload.sha};
  }catch(error){sourceProblems.push(String(error?.message||error));}
  try{
   // Public-safe registry only. No Owner session, token, private email or JWT in this URL.
   const raw='https://raw.githubusercontent.com/'+repo+'/'+ref+'/'+path+'?_mrl='+Date.now();
   const response=await fetch(raw,{cache:'no-store',headers:{Accept:'application/json'}});
   if(!response.ok)throw new Error('Raw HTTP '+response.status);
   const parsed=verify(await response.json());
   return {data:parsed,live:true,source:'GitHub RAW (backup)',sha:parsed.checkpointSynchronization?.latestVerifiedWriteCommit||null};
  }catch(error){sourceProblems.push(String(error?.message||error));}
  const response=await fetch('data/owner-project-registry.json',{cache:'no-store',credentials:'same-origin'});
  if(!response.ok)throw new Error('GitHub unavailable and bundled snapshot missing (HTTP '+response.status+')');
  return {data:validateRegistry(await response.json()),live:false,source:'LOCAL SNAPSHOT',
   error:sourceProblems.join('; ')};
 }
 async function fetchPublicGitHub(item){
  const url='https://api.github.com/repos/'+item.repo+'/commits/'+encodeURIComponent(item.ref);
  const response=await fetch(url,{cache:'no-store',headers:{Accept:'application/vnd.github+json'}});
  if(!response.ok)throw new Error('GitHub HTTP '+response.status);
  const body=await response.json();
  if(!body.sha||!body.html_url)throw new Error('GitHub commit incomplete');
  return {sha:body.sha,source:body.html_url,time:body.commit?.committer?.date||null,subject:body.commit?.message?.split('\n')[0]||''};
 }
 async function fetchGitHubCI(item,sha){
  const url='https://api.github.com/repos/'+item.repo+'/actions/runs?head_sha='+encodeURIComponent(sha)+'&per_page=3';
  const response=await fetch(url,{cache:'no-store',headers:{Accept:'application/vnd.github+json'}});
  if(!response.ok)throw new Error('GitHub Actions status unavailable');
  const payload=await response.json();
  const runs=Array.isArray(payload.workflow_runs)?payload.workflow_runs:[];
  const latest=runs.sort((a,b)=>(b.created_at||'').localeCompare(a.created_at||''))[0];
  if(!latest)return {state:'NO RUN',url:null};
  return {state:latest.status==='completed'?String(latest.conclusion||'UNKNOWN').toUpperCase():'IN PROGRESS',
   url:latest.html_url||null,at:latest.updated_at||null};
 }
 async function renderGitHub(registry,isCurrent){
  const host=$('github-live');host.replaceChildren();
  const configs=registry.projects.flatMap(p=>p.liveGithub||[]);
  for(const item of configs){
   if(!isCurrent())return;
   const row=el('div','proof');
   const left=el('div','');left.append(el('strong','',item.label),el('p','meta',item.repo+' · '+item.ref));
   const right=el('span','state','CHECKING…');
   row.append(left,right);host.append(row);
   try{
    const live=await fetchPublicGitHub(item);
    if(!isCurrent())return;
    const commit=safeLink(live.sha.slice(0,10),live.source);
    const meta=el('p','meta');
    meta.append(el('span','',dateLabel(live.time)+' · '));if(commit)meta.append(commit);
    left.append(meta,el('p','meta',live.subject));
    right.textContent='LIVE COMMIT';right.classList.add('live');
    const ci=el('p','meta','CI: CHECKING…');left.append(ci);
    try{
     const run=await fetchGitHubCI(item,live.sha);
     if(!isCurrent())return;
     ci.replaceChildren(el('span','',run.state==='NO RUN'?'CI: NO RUN — not a test PASS':('CI: '+run.state+' · ')));
     const link=run.url?safeLink('Run details',run.url):null;
     if(link)ci.append(link);
    }catch{ci.textContent='CI: UNVERIFIED (API or rate limit; no PASS inferred)';}
    
   }catch{
    left.append(el('p','meta','Last observed SHA: '+item.lastObservedSha.slice(0,12)+' — not current-verified'));
    right.textContent='UNVERIFIED';
   }
  }
 }
 async function renderVercel(isCurrent){
  const host=$('vercel-live');if(!host)return;
  host.replaceChildren(el('p','support','Owner-only read bridge: checking configuration…'));
  if(typeof A.ownerDashboardAccessToken!=='function'){
   host.replaceChildren(el('p','support','NOT CONNECTED · Public demo or no verified Owner session. Vercel status shown above remains a dated snapshot.'));
   return false;
  }
  try{
   const token=await A.ownerDashboardAccessToken();
   if(!isCurrent())return false;
   if(!token){host.replaceChildren(el('p','support','NOT AUTHORIZED · Vercel live status requires a verified Owner/Admin session.'));return false;}
   const response=await fetch('api/owner-project-status',{
    method:'GET',cache:'no-store',headers:{Authorization:'Bearer '+token,Accept:'application/json'}
   });
   if(!isCurrent())return false;
   if(!response.ok){
    host.replaceChildren(el('p','support','NOT CONNECTED · Live Vercel bridge unavailable (HTTP '+response.status+'). Existing dated snapshots are preserved.'));
    return false;
   }
   const result=await response.json();
   if(result.status!=='OK'||!Array.isArray(result.projects))throw Error('Unexpected project status response');
   if(!isCurrent())return false;
   host.replaceChildren();
   for(const d of result.projects){
    const row=el('div','proof'),left=el('div','');
    left.append(el('strong','',d.name),el('p','meta','Checked '+new Date(result.checkedAt).toLocaleString('en-MY',{timeZone:'Asia/Kuala_Lumpur'})+' MYT · Vercel API'));
    const label=(d.status||'UNVERIFIED')+(d.live===false?' · project not live':'');
    const right=el('span','state',label);
    if(d.status==='READY'&&d.live!==false)right.classList.add('live');
    row.append(left,right);host.append(row);
   }
   const source=$('source-coverage');
   if(source){
    for(const row of source.childNodes||[]){
     if(row.dataset?.source==='vercel'){
      const current=row.childNodes?.[1];
      if(current){current.textContent='LIVE API';current.classList?.add('live');}
     }
    }
   }
   return true;
  }catch{
   if(!isCurrent())return false;
   host.replaceChildren(el('p','support','UNVERIFIED · Vercel bridge could not complete the safe read. No cached snapshot is presented as live.'));
   return false;
  }
 }
 async function refresh(){
  if(pending||!adminActive())return;
  const revision=roleRevision;
  const isCurrent=()=>revision===roleRevision&&adminActive();
  pending=true;lastRefreshAt=Date.now();refreshButton.disabled=true;
  $('refresh-state').textContent='Reading evidence register…';
  try{
   const result=await loadRegistry();
   const r=result.data;
   if(!isCurrent())return;
   renderProjects(r,result.live);renderSourceCoverage(r);
   const two=$('two-way-state');
   if(two){
    const state=window.MRLTwoWayWorkflow?.audit(r,result.live?
      (result.source==='GitHub Contents API'?'LIVE_GITHUB_API':'LIVE_GITHUB_RAW'):
      'LOCAL_SNAPSHOT');
    two.dataset.mode=state?.live?'live':'snapshot';
    two.textContent=state?.live?
      'REGISTRY LIVE · '+result.source+' · '+state.total+' tracked issues · Cross-chat checkpoint readable':
      'SYNC UNVERIFIED · GitHub live registry not reachable; no chat write can be confirmed from this snapshot';
   }
   const sync=$('registry-sync-status');
   if(sync){
    sync.dataset.mode=result.live?'live':'snapshot';
    sync.textContent=result.live?'REGISTER LIVE · '+result.source+' · Latest checkpoint can be read':
     'SNAPSHOT STALE · Both GitHub readers unavailable; old actions must not be treated as current.';
   }
   $('refresh-state').textContent=(result.live?'Registry LIVE from '+result.source:'REGISTRY SNAPSHOT — no live verification')+' · GitHub commits/CI loading · Vercel and Swift not live-linked';
   await renderGitHub(r,isCurrent);
   if(!isCurrent())return;
   const vercelLive=await renderVercel(isCurrent);
   if(isCurrent()){
    refreshCount++;
    const time=new Date().toLocaleString('en-MY',{timeZone:'Asia/Kuala_Lumpur',hour:'2-digit',minute:'2-digit',hour12:false});
    $('refresh-state').textContent='CHECK #'+refreshCount+' · '+time+' MYT · Registry '+(result.live?result.source+' LIVE':'SNAPSHOT / NOT LIVE')+' · Vercel '+(vercelLive?'live':'snapshot')+' · Swift checkpoint · ChatGPT checkpoint via authorized GitHub connector only';
   }
  }catch(error){
   if(isCurrent())$('refresh-state').textContent='UNVERIFIED: '+String(error?.message||error)+' — old snapshots are not treated as live.';
  }finally{
   pending=false;refreshButton.disabled=false;
   if(revision!==roleRevision&&adminActive())void refresh();
  }
 }
 refreshButton.addEventListener('click',()=>void refresh());
 window.addEventListener('railway-access-change',guard);
 function resume(){
  if(document.hidden)return;
  guard();
  if(A?.canAdmin&&A.status==='authenticated'&&Date.now()-lastRefreshAt>120000)void refresh();
 }
 // Read-only auto-monitoring while this dashboard is open; browsers may suspend background tabs.
 // Never poll private sources as Public/Member and never change any deployment or database.
 const AUTO_REFRESH_MS=10*60*1000;
 let autoTimer=null;
 if(typeof setInterval==='function'){
  autoTimer=setInterval(()=>{
   if(document.hidden||!A?.canAdmin||A.status!=='authenticated'||pending)return;
   if(Date.now()-lastRefreshAt>=AUTO_REFRESH_MS)void refresh();
  },AUTO_REFRESH_MS);
 }
 if(autoTimer&&typeof clearInterval==='function')
  window.addEventListener('pagehide',()=>clearInterval(autoTimer));
 document.addEventListener('visibilitychange',resume);
 window.addEventListener('pageshow',event=>{if(event.persisted)resume();});
 if(A){guard();} // access.js manages its own initialization; event will update this view.
 else{message.textContent='MR-S10 authentication library unavailable. Return to Gateway.';}
})();
