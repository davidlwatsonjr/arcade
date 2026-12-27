import {GameGlyph} from '../components/GameGlyph';
import type {Game} from './organize';
import type {HighlightKind} from './recent';
import type {Match} from '../multiplayer/client';
import {matchStatus,needsMove} from '../multiplayer/matchPresentation';
import {NavigationIcon} from '../components/ArcadeNavigation';
import {ShareInvitationButton} from '../multiplayer/Invitation';
export function GameTile({game,index,pinned,onPin,pinDisabled,match,online=true,onShare,highlight}:{game:Game,index:number,pinned?:boolean,onPin?:()=>void,pinDisabled?:boolean,match?:Match,online?:boolean,highlight?:HighlightKind,onShare?:(match:Match,trigger:HTMLElement)=>void}){
 const opponent=match?.names[match.seat===1?1:0];
 const status=match?matchStatus(match):undefined;
 const unread=match?.notifications?.length??0;
 const label=match?[game.name,status,opponent?"vs "+opponent:undefined,unread?unread+" unread":undefined].filter(Boolean).join(" "):"Play "+game.name;
return <article className={'game-card available '+(pinned?'is-pinned':'')+(match?' multiplayer-card':'')} data-match-id={match?.id} data-turn={match?needsMove(match):undefined} data-offline={match&&!online||undefined}>
 {match&&<span className="card-multiplayer-icon" role="img" aria-label="Multiplayer" title="Multiplayer"><NavigationIcon name="players"/></span>}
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
 <div className="card-content"><h3>{game.name}</h3>{match?<div className="card-match-details">
   {opponent&&<p className="card-opponent">vs {opponent}</p>}
   <p className="card-match-status">{status}</p>
   {unread>0&&<p className="card-match-unread">{unread} unread</p>}
   {!online&&<p>Offline</p>}
 </div>:<>{highlight&&<span className="game-highlight" data-kind={highlight}>{highlight}</span>}<p className="card-subtitle">{game.subtitle}</p></>}</div>
 {match&&onShare&&<ShareInvitationButton match={match} online={online} onShare={onShare}/>}
 <a className="game-card-link" href={match&&!online?undefined:'/games/'+game.slug+'/'+(match?'#match='+encodeURIComponent(match.id):'')} role="link" aria-disabled={match&&!online||undefined} aria-label={label}><span className="sr-only">{label}</span></a>
</article>}
