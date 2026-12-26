import { LessonPanel } from '../learning/LessonPanel';
import { useState } from 'react';
import { SpadesRules } from '../games/spades/SpadesRules';
import { CustomSelect } from './CustomSelect';
import { GameGlyph } from './GameGlyph';
import type { Game } from '../lobby/organize';
import './game-help.css';

export function GameHelp({ games, activeGame, solo = true, pending=false }: { games: Game[]; activeGame?: Game; solo?: boolean; pending?:boolean }) {
  const [slug, setSlug] = useState(games[0]?.slug ?? '');
  const game = activeGame ?? games.find(item => item.slug === slug);
  return (
    <div className="settings-dialog-body game-instructions" tabIndex={0}>
      {!activeGame && <CustomSelect label="Game" value={slug} onChange={setSlug}
        options={games.map(item => ({ label: item.name, value: item.slug,
          icon: <span className="help-picker-icon" aria-hidden="true"><GameGlyph game={item}/></span> }))} />}
      {game && <>
        <div className="help-game">
          <div className="help-game-heading">
            <span className="help-game-icon" aria-hidden="true"><GameGlyph game={game}/></span>
            <div><h3>{game.name}</h3><span className="help-game-category">{game.category}</span></div>
          </div>
          <p>{game.description}</p>
        </div>
        <LessonPanel key={game.slug} slug={game.slug} solo={solo} pending={pending} />
        {game.slug === 'spades' && <section className="help-rules"><SpadesRules /></section>}
        {game.slug === 'solitaire' && <section className="help-rules">
          <h4>Rules &amp; scoring</h4>
          <p>Undo restores the previous move and score. Enable hints under the game menu → Settings to request a highlighted legal move from the game menu.</p>
          <p>Scoring: +10 for a foundation card, +5 for waste to tableau, +5 for revealing a face-down tableau card, −15 for returning a foundation card to the tableau, and −20 for recycling the waste. Scores never fall below zero.</p>
        </section>}
      </>}
    </div>
  );
}
