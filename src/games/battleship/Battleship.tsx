import {useEffect,useState} from 'react';
import {LearningTip} from '../../learning/Learning';
import {GameAction,Thinking} from '../../components/GameFeedback';
import {computerDelay} from '../../accessibility/preferences';
import {usePersistentState} from '../../hooks/usePersistentState';
import {clear,computer,fire,fresh,layout,names,ready,remaining,sunk,targets,type Fleet,type State} from './engine';
import {Grid,Placement,spot} from './Placement';
import './style.css';

const mark={hit:'✕',sunk:'◆',miss:'•'};
const left=(f:Fleet)=>{const n=remaining(f);return n+(n===1?' ship':' ships');};

function Waters({fleet,own,takeFocus,onFire}:{fleet:Fleet;own?:boolean;takeFocus?:boolean;onFire?:(square:number)=>void}){
  return <Grid label={own?'Your fleet':'Enemy waters'} ships={fleet.ships} outlined={id=>!!own||sunk(fleet,id)} takeFocus={takeFocus}
    square={i=>{
      const id=fleet.ships[i],shot=fleet.shots[i],down=shot&&id>=0&&sunk(fleet,id);
      const result=!shot?null:id<0?'miss':down?'sunk':'hit';
      const words=[!result?(own?(id<0?'water':'your '+names[id]):'unfired')
        :result==='miss'?'miss':own||down?`${names[id]} ${result}`:'hit',fleet.last===i&&'last shot'];
      return {
        name:words.filter(Boolean).join(', '),
        className:[own&&id>=0&&'ship',result,fleet.last===i&&'last'].filter(Boolean).join(' '),
        content:result&&mark[result],
        disabled:!onFire||shot,
      };
    }} onSquare={onFire}/>;
}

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
      <div className="fleet-switch" role="group" aria-label="Fleet view">
        <button type="button" aria-pressed={view==='enemy'} onClick={()=>setView('enemy')}>Enemy waters <small>{left(fleets[1])}</small></button>
        <button type="button" aria-pressed={view==='own'} onClick={()=>setView('own')}>Your fleet <small>{left(fleets[0])}</small></button>
      </div>
      <div className="ex-fleets" data-view={view}>
        <section className="enemy-fleet"><h2>Enemy waters · {left(fleets[1])} left</h2>
          <Waters fleet={fleets[1]} takeFocus={games>0||started} onFire={yours?i=>setGame(old=>old===game?fire(old,i):old):undefined}/></section>
        <section className="own-fleet"><h2>Your fleet · {left(fleets[0])} left</h2><Waters fleet={fleets[0]} own/></section>
      </div>
      <div className="arc-message" aria-live={over?'off':'polite'}>{game.message}{yours&&game.shots>0&&' Your turn.'}</div>
    </>}
    <GameAction inProgress={game.shots>0} result={over?winner===0?'You win!':'Computer wins':null} victory={winner===0}
      detail={game.shots+' shots'} className="play arc-action" onClick={again}>New game</GameAction>
    {!placing&&<div className="fleet-key" aria-hidden="true"><span>{mark.miss} Miss</span><span>{mark.hit} Hit</span><span>{mark.sunk} Sunk</span><span><i/> Last shot</span></div>}
    <div className="arc-score">Wins {game.record[0]} · Losses {game.record[1]}</div>
  </main>;
}
