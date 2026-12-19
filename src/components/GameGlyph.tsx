import './game-glyph.css';

/** A compact, font-independent symbol for the five-letter word puzzle. */
export function GameGlyph({game}:{game:{name:string;icon:string}}){
  if(game.name!=='Wordle')return <>{game.icon}</>;
  return <span className="wordle-glyph" aria-hidden="true">{Array.from({length:6},(_,i)=><i key={i}/>)}</span>;
}
