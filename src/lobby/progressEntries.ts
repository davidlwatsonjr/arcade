import type {Game} from './organize';
import type {Match} from '../multiplayer/client';
import {groupMatches,isInvitationPending} from '../multiplayer/matchPresentation';

export type ProgressEntry = {game:Game;match?:Match};

// Keep every match independent of the solo save and of other matches of the same title.
export function progressEntries(solo:readonly Game[], games:readonly Game[], matches:readonly Match[]):ProgressEntry[]{
  const lookup=new Map(games.map(game=>[game.slug,game]));
  const groups=groupMatches(matches);
  const entries=(list:Match[])=>list.flatMap(match=>{
    const game=lookup.get(match.game);
    return game?[{game,match}]:[];
  });
  return [...entries(groups['Your turn']),...entries(groups.Waiting.filter(isInvitationPending)),...entries(groups.Waiting.filter(match=>!isInvitationPending(match))),...solo.map(game=>({game}))];
}
