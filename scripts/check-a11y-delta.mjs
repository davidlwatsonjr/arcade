import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const [previous,current]=process.argv.slice(2);
if(!previous||!current)throw Error('Usage: node scripts/check-a11y-delta.mjs BASELINE.json CURRENT.json');
const load=file=>JSON.parse(readFileSync(file,'utf8'));
const baseline=load(previous),candidate=load(current);
assert.ok(baseline.length&&candidate.length,'Accessibility reports must not be empty');
const names=new Set(candidate.map(r=>r.game));
for(const game of baseline)assert.ok(names.has(game.game),'Missing candidate route audit: '+game.game);
const violations=rows=>new Map(rows.flatMap(row=>row.violations.map(v=>[row.game+':'+v.id,new Set(v.nodes.map(node=>JSON.stringify(node.target)))])));
const old=violations(baseline),next=violations(candidate);
const added=[];
for(const [key,targets] of next){
 const known=old.get(key)||new Set();
 for(const target of targets)if(!known.has(target))added.push(key+' '+target);
}
if(added.length)throw Error('New accessibility findings (review and fix or explicitly update the policy):\n'+added.join('\n'));
console.log('No new audited accessibility rule/target combinations compared with base.');
