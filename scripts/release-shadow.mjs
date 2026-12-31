// Read-only observation only. No output here authorizes production deployment.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { readApiBuild } from '../server/scripts/build-identity.mjs';

const sha=/^[a-f0-9]{40}$/;
const apiUrl='https://arcade-api-82074668769.us-east1.run.app';
export const rules={
  frontend:['src/','public/','index.html','package.json','package-lock.json','vite.config.ts','tsconfig.json','release-config.mjs','release-config.d.mts','release-notes/','scripts/'],
  api:['server/'], shared:[],
  ignored:['docs/','README.md','AGENTS.md','GLOSSARY.md','.github/','acceptance/','browser-tests/','playwright.config.ts','.gitignore']
};
const validRun=r=>r.head_branch==='main'&&['push','workflow_dispatch'].includes(r.event)&&sha.test(r.head_sha);
const order=(a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)||b.id-a.id;
export function selectVerified(runs,jobs,kind,live) {
  const relevant=runs.filter(validRun).sort(order);
  for(const r of relevant){
    // Do not infer success from a workflow with a skipped deployment job.
    if(r.status!=='completed'||r.conclusion!=='success') throw new Error('Unsettled '+kind+' attempt: '+r.id);
    const j=jobs(r.id);
    const target=j.find(x=>x.name===(kind==='api'?'deploy':'release'));
    if(target?.conclusion==='skipped') continue;
    const steps=kind==='api'?['Verify deployed API','Verify exact deployed API identity']:['Verify production release identity','Verify read-only production smoke'];
    if(target?.conclusion!=='success'||!steps.every(step=>target.steps?.some(s=>s.name===step&&s.conclusion==='success'))) throw new Error('Missing verified '+kind+' deployment job: '+r.id);
    if(!sha.test(live)||r.head_sha!==live) throw new Error('Live '+kind+' does not match latest verified deployment');
    return {base:r.head_sha,verified:true,run:r.id};
  }
  throw new Error('No verified '+kind+' baseline in bounded history');
}
export function pendingTimes(commits,runs,now){
  const bySha=new Map();
  for(const r of runs.filter(validRun).filter(r=>r.event==='push')){
    const t=Date.parse(r.created_at);
    if(Number.isSafeInteger(t)&&t<=now)bySha.set(r.head_sha,Math.min(bySha.get(r.head_sha)??t,t));
  }
  const times=commits.map(c=>{
    const t=bySha.get(c);
    if(!Number.isSafeInteger(t)) throw new Error('Missing push observation for '+c);
    return t;
  });
  return times.length?{firstPendingAt:Math.min(...times),lastPendingAt:Math.max(...times)}:{};
}
function git(...args){return execFileSync('git',args,{encoding:'utf8',maxBuffer:16*1024*1024}).trim();}
function api(path){return JSON.parse(execFileSync('gh',['api',path],{encoding:'utf8',maxBuffer:16*1024*1024,stdio:['ignore','pipe','pipe']}));}
function ancestor(a,b){
  try{git('merge-base','--is-ancestor',a,b);return true;}catch{return false;}
}
async function observe(){
  assert.equal(process.env.GITHUB_REF,'refs/heads/main');
  assert.equal(process.env.GITHUB_REPOSITORY,'davidlwatsonjr/arcade');
  const candidate=git('rev-parse','HEAD');
  assert.equal(candidate,process.env.GITHUB_SHA);
  const now=Date.now();
  const blocked={candidate,mode:'batched',emergency:false,unresolved:true};
  try{
    const repo=process.env.GITHUB_REPOSITORY;
    const runs=name=>api('repos/'+repo+'/actions/workflows/'+name+'/runs?branch=main&per_page=100').workflow_runs;
    const jobs=id=>api('repos/'+repo+'/actions/runs/'+id+'/jobs?per_page=100').jobs;
    const frontendRuns=runs('deploy.yml'),apiRuns=runs('deploy-api.yml');
    // Existing smoke checks live manifest stability, health and anonymous denial.
    const live=JSON.parse(execFileSync('node',['scripts/production-smoke.mjs'],{encoding:'utf8',timeout:60_000}));
    assert.match(live.version,/^\d+\.\d+\.\d+$/);assert.match(live.build,sha);
    assert.equal(git('rev-list','-n','1','v'+live.version),live.build,'Published tag must match live build');
    const frontend=selectVerified(frontendRuns,jobs,'frontend',live.build);
    const apiBuild=await readApiBuild(apiUrl);
    const backend=selectVerified(apiRuns,jobs,'api',apiBuild);
    assert(ancestor(frontend.base,candidate)&&ancestor(backend.base,candidate),'Deployment baseline not an ancestor');
    const oldest=ancestor(frontend.base,backend.base)?frontend.base:backend.base;
    assert(ancestor(oldest,frontend.base)&&ancestor(oldest,backend.base),'Divergent component baselines');
    const commits=git('rev-list','--first-parent',oldest+'..'+candidate).split('\n').filter(Boolean);
    // Shadow conservatively includes all observed pushes, even docs-only; production
    // must limit timestamps to affected pending pushes and reconcile durable attempts.
    // Docs-only pushes run neither deploy workflow; this workflow sees every main push.
    const times=pendingTimes(commits,[...frontendRuns,...apiRuns,...runs('release-shadow.yml')],now);
    assert.equal(await readApiBuild(apiUrl),apiBuild,'Live API changed during observation');
    console.log('Shadow evidence: frontend run '+frontend.run+', API run '+backend.run+'; exact live API build '+apiBuild+'.');
    return {...blocked,unresolved:false,now,...times,components:{frontend,api:backend},rules};
  }catch(e){
    console.log('Shadow blocked: '+e.message);
    return blocked;
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const state=await observe();
  appendFileSync(process.env.GITHUB_OUTPUT,'state='+JSON.stringify(state)+'\n');
}
