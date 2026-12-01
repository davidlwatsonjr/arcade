import { useState } from 'react';
import { SpadesRules } from '../games/spades/SpadesRules';
import { CustomSelect } from './CustomSelect';

type Game = { slug: string; name: string; description: string };

export function GameHelp({ games, activeGame }: { games: Game[]; activeGame?: Game }) {
  const [slug, setSlug] = useState(games[0]?.slug ?? '');
  const game = activeGame ?? games.find(item => item.slug === slug);
  return (
    <div className="settings-dialog-body game-instructions" tabIndex={0}>
      {!activeGame && <CustomSelect label="Game" value={slug} onChange={setSlug}
        options={games.map(item => ({ label: item.name, value: item.slug }))} />}
      {game && <>
        <h3>{game.name}</h3>
        <p>{game.description}</p>
        {game.slug === 'spades' && <SpadesRules />}
      </>}
    </div>
  );
}
