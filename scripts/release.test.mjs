import test from 'node:test';
import assert from 'node:assert/strict';
import {nextVersion,parseNote,parseRoadmap,releaseBody,parseEntry,checkChanges} from './release.mjs';
import {mkdtempSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';

test('version policy: largest conventional change; a deployed maintenance build gets a patch',()=>{
  assert.equal(nextVersion('0.24.0',['fix: tile layout','feat: game history']),'0.25.0');
  assert.equal(nextVersion('0.24.0',['release!: production readiness']),'1.0.0');
  assert.equal(nextVersion('1.3.9',['fix: regression']),'1.3.10');
  assert.equal(nextVersion('1.3.9',['docs: instructions']),'1.3.10');
  assert.equal(nextVersion('1.3.9',['chore: merge'],[{type:'feature'}]),'1.4.0');
});
test('only curated notes survive serialization; unapproved prose and URLs do not',()=>{
  const entry={version:'1.2.3',date:'2026-12-26',notes:[{type:'fix',summary:'Fixed tile layout.'}]};
  assert.deepEqual(parseEntry(releaseBody(entry),entry.version),entry);
  assert.equal(parseEntry('Internal incident details',entry.version),null);
  assert.equal(parseEntry(releaseBody(entry),'1.2.4'),null);
  assert.throws(()=>parseNote({type:'fix',summary:'https://example.com/private'}));
  assert.throws(()=>parseNote({type:'fix',summary:'Nice',secret:'hidden'}));
});
test('only explicitly labelled, curated open roadmap items are exported',()=>{
  const item={state:'open',labels:[{name:'public-roadmap'}],body:'Private technical context\n<!-- public-roadmap\n{"title":"Friends","summary":"Play with friends.","status":"planned"}\n-->'};
  assert.deepEqual(parseRoadmap(item),{title:'Friends',summary:'Play with friends.',status:'planned'});
  assert.equal(parseRoadmap({...item,labels:[]}),null);
  assert.equal(parseRoadmap({...item,state:'closed'}),null);
  assert.equal(parseRoadmap({...item,pull_request:{}}),null);
  assert.equal(parseRoadmap({...item,body:'Internal body'}),null);
});
test('parallel feature notes and dependency edits pass; version edits and changed past notes fail',()=>{
  const dir=mkdtempSync(join(tmpdir(),'release-contract-')), orig=process.cwd();
  const run=(...args)=>execFileSync('git',args,{stdio:'pipe',encoding:'utf8'}).trim();
  try {
    process.chdir(dir);
    run('init','-q');run('config','user.email','test@example.invalid');run('config','user.name','Test');
    writeFileSync('package.json','{"version":"0.2.0","dependencies":{}}');
    writeFileSync('package-lock.json','{"version":"0.2.0","packages":{"":{"version":"0.2.0"}}}');
    mkdirSync('release-notes');writeFileSync('release-notes/prior.json','{"type":"fix","summary":"Earlier fix."}');
    run('add','.');run('commit','-qm','baseline');const base=run('rev-parse','HEAD');
    writeFileSync('package.json','{"version":"0.2.0","dependencies":{"foo":"1.0.0"}}');
    writeFileSync('release-notes/first-feature.json','{"type":"feature","summary":"First feature."}');
    writeFileSync('release-notes/second-feature.json','{"type":"feature","summary":"Second feature."}');
    run('add','.');run('commit','-qm','feat: two independent notes');
    assert.doesNotThrow(()=>checkChanges(base));
    writeFileSync('package.json','{"version":"0.3.0"}');run('add','.');run('commit','-qm','bad version');
    assert.throws(()=>checkChanges(base),/Do not change/);
    run('reset','--hard','HEAD~1');
    writeFileSync('release-notes/prior.json','{"type":"fix","summary":"Rewritten history."}');run('add','.');run('commit','-qm','bad note');
    assert.throws(()=>checkChanges(base),/append-only/);
  } finally {process.chdir(orig);rmSync(dir,{recursive:true,force:true});}
});
