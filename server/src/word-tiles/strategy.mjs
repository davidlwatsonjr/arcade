import familiar from './familiar-words.mjs';

// Rank from weakest to strongest; all three profiles retain a nonzero tail.
// Strategic values are expressed in points and deliberately approximate.
const profiles = {
 easy: {mean:0.17, deviation:0.18, leave:0.1, defense:0, endgame:0.1, unfamiliar:0.04},
 normal: {mean:0.50, deviation:0.18, leave:0.6, defense:0.5, endgame:0.6, unfamiliar:0.25},
 hard: {mean:0.83, deviation:0.18, leave:1, defense:1, endgame:1, unfamiliar:0.85},
};
const vowel = letter => 'AEIOU'.includes(letter);
function known(word){
 if(familiar.has(word))return true;
 // Common inflections of familiar stems; legality is independently checked.
 for(const suffix of ['S','ES','ED','ING','ER','EST','LY']){
  if(!word.endsWith(suffix))continue;
  const stem=word.slice(0,-suffix.length);
  if(familiar.has(stem)||familiar.has(stem+'E')||
    (stem.endsWith('I')&&familiar.has(stem.slice(0,-1)+'Y'))||
    (stem.length>2&&stem.at(-1)===stem.at(-2)&&familiar.has(stem.slice(0,-1))))return true;
 }
 return false;
}

function leaveValue(remaining,values){
 const letters=remaining.filter(l=>l!=='?'),vowels=letters.filter(vowel).length;
 const repeats=letters.length-new Set(letters).size;
 return 5*(remaining.length-letters.length)-2*Math.abs(vowels-letters.length*0.43)
  -2*repeats-0.35*letters.reduce((sum,l)=>sum+values[l],0);
}

// Group equal-quality moves before sampling: a word with many equivalent board
// positions must not drown out a higher-scoring but uniquely placed word.
export function chooseMove(candidates,rack,remaining,values,difficulty,random){
 const profile=Object.hasOwn(profiles,difficulty)?profiles[difficulty]:profiles.normal;
 const tiers=new Map();
 for(const candidate of candidates){
  const used=new Set(candidate.placements.map(p=>p.slot));
  const leave=rack.filter((_,i)=>!used.has(i));
  const endgame=remaining===0
   ? (leave.length===0?15:-leave.reduce((sum,l)=>sum+values[l],0))
   : 0;
  const rank=Math.round(candidate.score+(remaining>0?profile.leave*leaveValue(leave,values):0)
   -profile.defense*candidate.exposure+profile.endgame*endgame);
  const weight=candidate.words.every(known)?1:profile.unfamiliar;
  const tier=tiers.get(rank)??{choices:[],weight:0};
  tier.choices.push({candidate,weight});tier.weight+=weight;
  tiers.set(rank,tier);
 }
 const ordered=[...tiers.entries()].sort((a,b)=>a[0]-b[0]).map(([,tier])=>tier);
 const weighted=ordered.map((tier,i)=>{
  const percentile=ordered.length===1?0.5:i/(ordered.length-1);
  const gaussian=Math.exp(-0.5*((percentile-profile.mean)/profile.deviation)**2);
  return {tier,weight:gaussian*tier.weight/tier.choices.length};
 });
 const choose=items=>{
  let target=random()*items.reduce((sum,item)=>sum+item.weight,0);
  for(const item of items){target-=item.weight;if(target<0)return item;}
  return items.at(-1);
 };
 return choose(choose(weighted).tier.choices).candidate;
}
