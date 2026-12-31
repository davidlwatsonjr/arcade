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
        {game.slug === 'word-tiles' && <section className="help-rules"><h4>Rules &amp; scoring</h4><p>Use seven rack tiles to form words horizontally or vertically. The first word covers the center star; later words connect to tiles already on the board. Every new crossing word must be valid.</p><p>DL and TL multiply new letter values; DW and TW multiply the entire word. A blank represents any letter but scores zero. Use all seven tiles in one turn for 40 bonus points. Exchanges and passes use a turn. The game ends when a player empties their rack after the bag is depleted or after six consecutive scoreless turns. Remaining tile values are deducted; a player who empties their rack receives the opponent’s deduction.</p><p><a href="/word-tiles-dictionary-license.txt">English dictionary license</a></p></section>}
        {game.slug === 'checkers' && <section className="help-rules">
          <h4>Rules</h4>
          <p>If you can capture, you must. You may choose which capture to make. Keep jumping with the same piece while it can capture again.</p>
          <p>A piece that reaches the far row becomes a king, which also moves and captures backward. Crowning ends the turn, even if the new king could jump.</p>
          <p>You lose when you have no pieces left or no legal move.</p>
          <p>The game is a draw when the same position comes up three times with the same player to move, or when each side makes 40 moves in a row with no capture and no uncrowned piece moved.</p>
        </section>}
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
