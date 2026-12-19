import {GameGlyph} from '../components/GameGlyph';
import type {Game} from './organize';
export function GameTile({game,index,pinned,onPin,pinDisabled}:{game:Game,index:number,pinned?:boolean,onPin?:()=>void,pinDisabled?:boolean}){
return <article className={'game-card available '+(pinned?'is-pinned':'')}>
 {onPin && (
   <button type="button" className="pin-game" aria-pressed={!!pinned} disabled={pinDisabled} aria-busy={pinDisabled||undefined}
     aria-label={(pinned ? 'Unpin ' : 'Pin ') + game.name}
     title={(pinned ? 'Unpin ' : 'Pin ') + game.name} onClick={onPin}>
     <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24"
       fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
       <path d="M12 16v6" />
       <path fill={pinned ? 'currentColor' : 'none'} d="M7 3h10l-2 3v5l3 3v2H6v-2l3-3V6z" />
     </svg>
   </button>
 )}
 <div className={'game-icon icon-'+(index%8)} aria-hidden="true"><GameGlyph game={game}/></div>
 <div className="card-content"><h3>{game.name}</h3><p>{game.subtitle}</p></div>
 <a className="game-card-link" href={'/games/'+game.slug+'/'} aria-label={'Play '+game.name}><span className="sr-only">Open {game.name}</span></a>
</article>}
