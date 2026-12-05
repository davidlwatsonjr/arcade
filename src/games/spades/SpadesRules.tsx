import { useProfileState } from '../../hooks/useProfileState';
import { earlySpadeLeadsKey } from './settings';

export function SpadesRules() {
  const [earlySpadeLeads] = useProfileState(earlySpadeLeadsKey, false);
  return (
    <>
      <h3>Rules &amp; scoring</h3>
      <p>Four players, two teams: you and North face West and East. Each player bids 0–13 after seeing 13 cards. Team bids are added. The player left of the dealer leads the first trick. Follow the suit led if possible; otherwise you may discard or trump with a spade. {earlySpadeLeads?'Spades may be led on any trick.':'Spades can be led once broken or when you have only spades.'}</p>
      <p>Taking at least your team bid earns 10 points per bid trick, plus 1 per overtrick (bag). Missing the bid loses 10 points per bid trick. Each 10 accumulated bags costs 100 points. A Nil bid earns +100 if you take zero tricks, or -100 otherwise; Nil tricks count as bags rather than toward your partner's contract. First team to 500 wins, with the higher score winning if both pass 500 in the same hand. Blind Nil and jokers are not enabled in this first version.</p>
    </>
  );
}
