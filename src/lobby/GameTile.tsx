import type {Game} from './organize';
export function GameTile({game,index,pinned,onPin}:{game:Game,index:number,pinned?:boolean,onPin?:()=>void}){
return <article className={'game-card available '+(pinned?'is-pinned':'')}>
 {onPin&&<button type="button" className="pin-game" aria-pressed={!!pinned} aria-label={(pinned?'Unpin ':'Pin ')+game.name} title={(pinned?'Unpin ':'Pin ')+game.name} onClick={onPin}>{pinned?'★':'☆'}</button>}
 <div className={'game-icon icon-'+(index%8)} aria-hidden="true">{game.icon}</div>
 <div className="card-content"><h4>{game.name}</h4><p>{game.subtitle}</p></div>
 <a className="game-card-link" href={'/games/'+game.slug+'/'} aria-label={'Play '+game.name}><span className="sr-only">Open {game.name}</span></a>
</article>}
