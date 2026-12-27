// Reproducible difficulty calibration without a browser:
// node scripts/simulate-word-tiles.mjs [games per pairing] [seed]
import {start,play,computerMove} from '../server/src/word-tiles/engine.mjs';

const games=Number(process.argv[2]??12),seed=Number(process.argv[3]??581);
if(!Number.isSafeInteger(games)||games<2||games%2||!Number.isSafeInteger(seed)){
 throw Error('Use an even positive game count and an integer seed.');
}
const rng=initial=>{
 let n=initial>>>0;
 return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/2**32);
};
const levels=['easy','normal','hard'];
for(let i=0;i<levels.length;i++)for(let j=i+1;j<levels.length;j++){
 const pair=[levels[i],levels[j]],results=pair.map(level=>({level,wins:0,draws:0,points:0,placementPoints:0,placements:0,decisions:0,ms:0}));
 for(let game=0;game<games;game++){
  // Replay each initial deal with opposite seat assignment. Keep AI randomness
  // independent of the bag's exchange shuffle.
  const dealSeed=seed+Math.floor(game/2);
  const bagRandom=rng(dealSeed),random=[rng(dealSeed+701),rng(dealSeed+1301)];
  let state=start(bagRandom);
  while(state.outcome===null){
   if(state.moves>150)throw Error('Simulation did not terminate.');
   const seat=state.turn-1,index=(seat+game%2)%2,stats=results[index];
   const before=performance.now();
   const action=computerMove(state,pair[index],random[seat]);
   stats.ms+=performance.now()-before;stats.decisions++;
   const next=play(state,action,bagRandom);
   if(!next)throw Error('AI returned an illegal move.');
   if(action.kind==='place'){stats.placements++;stats.placementPoints+=next.last.score;}
   state=next;
  }
  for(let seat=0;seat<2;seat++){
   const stats=results[(seat+game%2)%2];
   stats.points+=state.scores[seat];
   if(state.outcome===seat+1)stats.wins++;
   if(state.outcome==='draw')stats.draws++;
  }
 }
 console.table(results.map(r=>({level:r.level,games,wins:r.wins,draws:r.draws,
  meanScore:(r.points/games).toFixed(1),pointsPerPlacement:(r.placementPoints/r.placements).toFixed(1),
  msPerDecision:(r.ms/r.decisions).toFixed(1)})));
}
