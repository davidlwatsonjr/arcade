import {readFileSync,existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const {requirements,source,baseline}=JSON.parse(readFileSync('acceptance/requirements.json','utf8'));
const counts={A:8,B:5,C:5,D:9,E:8,F:5,G:18,H:5,I:32,J:6};
const expected=Object.entries(counts).flatMap(([group,n])=>Array.from({length:n},(_,i)=>group+(group==='I'?String(i+1).padStart(2,'0'):i+1)));
const ids=requirements.map(r=>r.id);
if(ids.length!==expected.length||new Set(ids).size!==ids.length||expected.some(id=>!ids.includes(id)))throw Error('Missing or duplicate acceptance IDs');
for(const r of requirements){
 if(!['covered','partial','gap','manual'].includes(r.coverage)||!Array.isArray(r.evidence)||(!r.evidence.length&&r.coverage==='covered'))throw Error('Invalid '+r.id);
 for(const path of r.evidence)if(!existsSync(path))throw Error(r.id+': missing evidence '+path);
}
const directory=process.env.ARCADE_REPORT_DIR||'acceptance-report';
mkdirSync(directory,{recursive:true});
const reportPath=resolve(directory,'results.md');
const outcomes=new Map();
const pwPath=resolve(directory,'playwright.json');
if(existsSync(pwPath)){
 const data=JSON.parse(readFileSync(pwPath,'utf8'));
 function visit(suite){
  for(const spec of suite.specs||[]){
   const file='browser-tests/'+spec.file.replace(/^browser-tests\//,'');
   const states=outcomes.get(file)||[];
   states.push(...spec.tests.map(t=>t.status));
   outcomes.set(file,states);
  }
  for(const child of suite.suites||[])visit(child);
 }
 for(const suite of data.suites||[])visit(suite);
}
const evidenceStatus=file=>{
 const states=outcomes.get(file);
 if(!states?.length)return 'not recorded';
 return JSON.stringify(states.reduce((a,s)=>(a[s]=(a[s]||0)+1,a),{}));
};
const lines=['# Arcade acceptance coverage','',`Source: ${source}`,`Audit baseline: ${baseline}`,'','Coverage is a source audit, not an acceptance verdict. Browser file outcomes are supporting evidence only; skipped, missing and partial evidence never count as owner approval.','','| ID | Coverage | Evidence | Remaining |','|---|---|---|---|'];
for(const r of requirements)lines.push(`| ${r.id} | ${r.coverage} | ${r.evidence.map(p=>p+' ('+evidenceStatus(p)+')').join('; ')} | ${r.remaining} |`);
writeFileSync(reportPath,lines.join('\n')+'\n');
console.log(`Validated ${ids.length} acceptance IDs; report: ${reportPath}`);
