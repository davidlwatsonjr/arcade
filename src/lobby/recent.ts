import type {Game} from './organize';

export const recentSectionTitle = 'New & Improved';
export type HighlightKind = 'New' | 'Improved';
type Highlight = {kind:HighlightKind; date:string};
const dayMs = 86_400_000;
export const recentDays = 14;
export const recentLimit = 6;

// Curate only new games and material player-facing changes (not routine fixes).
// Dates are UTC release dates; update a game's entry alongside its release note.
export const gameHighlights: Readonly<Record<string,Highlight>> = {
  'word-tiles': {kind:'Improved', date:'2026-12-31'},
  checkers: {kind:'Improved', date:'2027-01-01'},
  battleship: {kind:'Improved', date:'2026-12-31'},
  reversi: {kind:'Improved', date:'2026-12-31'},
  'tic-tac-toe': {kind:'Improved', date:'2026-12-31'},
  'ultimate-tic-tac-toe': {kind:'Improved', date:'2026-12-31'},
  backgammon: {kind:'Improved', date:'2026-12-31'},
  farkle: {kind:'Improved', date:'2026-12-31'},
  mancala: {kind:'Improved', date:'2026-12-31'},
  'connect-four': {kind:'Improved', date:'2026-12-31'},
  dominoes: {kind:'Improved', date:'2026-12-31'},
  uno: {kind:'Improved', date:'2026-12-31'},
  chess: {kind:'Improved', date:'2027-01-01'},
  yahtzee: {kind:'Improved', date:'2027-01-01'},
  hangman: {kind:'Improved', date:'2026-12-31'},
  'spider-solitaire': {kind:'Improved', date:'2026-12-25'},
  wordle: {kind:'Improved', date:'2026-12-19'},
  memory: {kind:'Improved', date:'2026-12-31'},
  'gin-rummy': {kind:'Improved', date:'2026-12-31'},
  cribbage: {kind:'Improved', date:'2026-12-31'},
  'chinese-checkers': {kind:'Improved', date:'2026-12-31'},
  'go-fish': {kind:'Improved', date:'2026-12-31'},
  tonk: {kind:'Improved', date:'2026-12-31'},
  'rock-paper-scissors': {kind:'Improved', date:'2026-12-31'},
};

export function recentGames(games:readonly Game[], now:number, highlights=gameHighlights) {
  const today=Math.floor(now/dayMs);
  return games.flatMap(game=>{
    const highlight=highlights[game.slug];
    if(!highlight)return [];
    const day=Date.parse(highlight.date+'T00:00:00Z')/dayMs;
    const age=today-day;
    return age>=0&&age<recentDays?[{game,kind:highlight.kind,day}]:[];
  }).sort((a,b)=>b.day-a.day || (a.kind===b.kind?0:a.kind==='New'?-1:1) || a.game.name.localeCompare(b.game.name))
    .slice(0,recentLimit);
}

export const recentDay = () => Math.floor(Date.now()/dayMs)*dayMs;
export function subscribeRecentDay(refresh:()=>void) {
  const timer=window.setInterval(refresh,60_000);
  window.addEventListener('focus',refresh);
  document.addEventListener('visibilitychange',refresh);
  return ()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)};
}
