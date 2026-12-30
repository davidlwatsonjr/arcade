import type {Game} from '../lobby/organize';
import {GameGlyph} from '../components/GameGlyph';

export function MatchGameIcon({games,slug}:{games:readonly Game[];slug:string}){
  const index=games.findIndex(game=>game.slug===slug);
  if(index<0)return null;
  return <span className={'match-game-icon game-icon icon-'+index%8} aria-hidden="true"><GameGlyph game={games[index]}/></span>;
}
