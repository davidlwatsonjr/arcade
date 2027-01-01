import {useEffect,useState} from 'react';
import {LearningTip} from '../../learning/Learning';
import {GameAction,Thinking} from '../../components/GameFeedback';
import {computerDelay} from '../../accessibility/preferences';
import {usePersistentState} from '../../hooks/usePersistentState';
import {clear,computer,fire,fresh,layout,ready,remaining,seenBy,sunk,targets,type Fleet,type State} from './engine';
import {Placement,spot} from './Placement';
import {FleetKey,Fleets,Waters} from './Waters';
import './style.css';

const left=(f:Fleet)=>{const n=remaining(f);return n+(n===1?' ship':' ships');};

export function Battleship({onBack:_}:{onBack:()=>void}){
  const [game,setGame]=usePersistentState<State>('arcade:battleship:v1',fresh);
  const [view,setView]=useState<'enemy'|'own'>('enemy');
  // Ready and New game disappear when used; the next grid then takes the focus they lose.
  const [started,setStarted]=useState(false);
  const [games,setGames]=useState(0);
  const {fleets,winner,turn}=game,placing=layout(game);
  const over=winner!==null,yours=turn===0&&!over;

  useEffect(()=>{
    if(turn!==1||over)return;
    const timer=setTimeout(()=>setGame(old=>computer(old)),computerDelay(530));
    return()=>clearTimeout(timer);
  },[game,turn,over,setGame]);

  const hint=()=>{
    if(placing)return 'Spread your ships out, and leave some away from the edges.';
    if(over)return 'Review the hit pattern before starting another game.';
    if(!yours)return null;
    const enemy=fleets[1],next=targets(enemy)[0];
    const chasing=enemy.shots.some((shot,i)=>shot&&enemy.ships[i]>=0&&!sunk(enemy,enemy.ships[i]));
    return `Try ${spot(next)}. `+(chasing?'Search adjacent to a visible hit.':'A checkerboard search covers water efficiently.');
  };
  const again=()=>{
    setGame(old=>layout(old)?clear(old):fresh(old.record));
    setView('enemy');setGames(n=>n+1);
  };

  return <main className="arc-game arc-wide battleship-game">
    <LearningTip tip={hint}/>
    {placing?<Placement key={games} mine={placing} game={game} setGame={setGame} takeFocus={games>0||started} onReady={()=>{setGame(ready);setStarted(true);}}/>:<>
      {turn===1&&!over&&<span aria-hidden="true"><Thinking/></span>}
      <Fleets view={view} setView={setView} enemyLeft={left(fleets[1])} ownLeft={left(fleets[0])}
        enemy={<Waters squares={seenBy(fleets[1])} last={fleets[1].last} takeFocus={games>0||started} onFire={yours?i=>setGame(old=>old===game?fire(old,i):old):undefined}/>}
        own={<Waters own squares={seenBy(fleets[0])} ships={fleets[0].ships} last={fleets[0].last}/>}/>
      <div className="arc-message" aria-live={over?'off':'polite'}>{game.message}{yours&&game.shots>0&&' Your turn.'}</div>
    </>}
    <GameAction inProgress={game.shots>0} result={over?winner===0?'You win!':'Computer wins':null} victory={winner===0}
      detail={game.shots+' shots'} className="play arc-action" onClick={again}>New game</GameAction>
    {!placing&&<FleetKey/>}
    <div className="arc-score">Wins {game.record[0]} · Losses {game.record[1]}</div>
  </main>;
}
