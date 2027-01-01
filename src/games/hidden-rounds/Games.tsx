import { LearningTip } from '../../learning/Learning';
import { usePersistentState } from '../../hooks/usePersistentState';
import { computerDelay } from '../../accessibility/preferences';
import { GameAction, Thinking } from '../../components/GameFeedback';
import './style.css';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useBoardFocus } from '../../hooks/useBoardFocus';
import { useConfirm } from '../../components/confirm';
import { GameSetupChoice } from '../../settings/GameSettings';
import { choices, lock, newSeries, nextRound, reason, result, reveal, seriesLengths, seriesStarted, seriesWinner, winsNeeded, type Solo } from './rps';
import { drawWord, firstRound, saveHistory } from './words';

const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];

function MoveArt({ index }: { index: number }) {
  return <svg viewBox="0 0 64 64" aria-hidden="true" className={'move-art move-' + index}
    stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" fill="none">
    {index === 0 ? <>
      <path fill="currentColor" opacity=".2" d="M5 39 16 16 38 9 54 22 60 43 44 55 17 54Z"/>
      <path d="M5 39 16 16 38 9 54 22 60 43 44 55 17 54ZM5 39 23 35 34 19 54 22M38 9 34 19M23 35 44 55M23 35 17 54"/>
    </> : index === 1 ? <g transform="rotate(12 32 32)">
      <path fill="currentColor" fillOpacity=".16" d="M13 6H39L52 19V58H13Z"/>
      <path d="M39 6V19H52M22 28H43M22 37H43M22 46H35"/>
    </g> : <>
      <circle cx="15" cy="48" r="10"/><circle cx="49" cy="48" r="10"/>
      <path d="M22 41 49 6Q53 15 45 23L27 37M42 41 15 6Q11 15 19 23L25 28"/>
      <circle cx="32" cy="29" r="2"/>
    </>}
  </svg>;
}

/** Both sides of a round. `locked` says that the rival has chosen, even while the choice itself is hidden;
 * an older server does not say. */
export function Duel({ player, opponent, rival, locked, over = false, waiting }: {
  player?: number; opponent?: number; rival: string; locked?: boolean; over?: boolean; waiting: string;
}) {
  const outcome = player != null && opponent != null ? result(player, opponent) : undefined;
  const side = (name: string, choice: number | undefined, win: 'wins' | 'losses', chosen: boolean | undefined, prompt: string) =>
    <div className={outcome === win ? 'won' : undefined}>
      {name}{choice == null ? <b aria-hidden="true">?</b> : <MoveArt index={choice} />}
      <span>{choice != null ? choices[choice] : chosen !== false ? 'Hidden' : over ? 'No choice' : prompt}</span>
      <small>{outcome ? outcome === win ? '✓ Winner' : outcome === 'draws' ? 'Draw' : '' : chosen && !over ? '✓ Locked in' : ''}</small></div>;
  return <div className="duel">
    {side('You', player, 'wins', player != null, 'Choose')}
    <span>VS</span>
    {side(rival, opponent, 'losses', locked, waiting)}
  </div>;
}

/** Nothing shows while the round is `over`. The focus of a replay button then moves to the first choice. */
export function ChoiceButtons({ disabled, chosen, over, choose }: {
  disabled?: boolean; chosen?: number; over: boolean; choose: (choice: number) => void;
}) {
  const { board, restart } = useBoardFocus(0);
  const wasOver = useRef(over);
  useEffect(() => {
    if (wasOver.current && !over) restart();
    wasOver.current = over;
  }, [over]);
  if (over) return null;
  // The buttons stay enabled for the keyboard, so choosing does not lose the focus.
  return <div className="hidden-round-choices" role="group" aria-label="Your choice" ref={board}>{choices.map((choice, index) =>
    <button key={choice} type="button" aria-disabled={disabled || undefined} aria-pressed={chosen === index} onClick={() => {if (!disabled) choose(index);}}>
      <MoveArt index={index} />{choice}</button>)}</div>;
}

const strokes = [
  'M181 56a13 13 0 1 0 26 0a13 13 0 1 0 -26 0',
  'M194 69v40', 'M194 79l-19 16', 'M194 79l19 16',
  'M194 109l-16 26', 'M194 109l16 26',
];

function NightScene({ misses }: { misses: number }) {
  return <svg className="hm-scene" viewBox="0 0 340 166" aria-hidden="true">
    <circle cx="267" cy="44" r="38" fill="#ffdf94" opacity=".06"/>
    <path fill="#ffe1a8" d="M273 23a22 22 0 1 0 15 32 22 22 0 0 1-15-32"/>
    {[[54,39],[85,72],[233,29],[310,71],[151,63],[222,87],[28,81],[77,17]].map(([x,y],i) =>
      <path key={x} transform={`translate(${x} ${y}) scale(${i%3===0 ? 1 : .47})`} fill="#e2cdff" d="M0-6 1-1 6 0 1 1 0 6-1 1-6 0-1-1Z"/>)}
    <path fill="#57468b" d="M0 116 58 83 140 137 236 100 258 108 304 80 340 102V166H0Z"/>
    <path fill="#393565" d="M0 95 90 135 153 110 221 145 340 101V166H0Z"/>
    <g fill="#191932">
      {[12,36,56,86,254,281,305,329].map((x,i) =>
        <path key={x} transform={`translate(${x} 159) scale(${[1.4,1,.7,.45,.58,1,1.4,1][i]})`}
          d="M0-56-10-34H-6L-14-18H-9L-18-4H18L9-18H14L6-34H10Z"/>)}
      <path d="M0 142Q155 158 340 138V166H0Z"/>
    </g>
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path stroke="#c5a4ff" strokeWidth="6" d="M96 148H219M121 146V20H205M121 51L152 20"/>
      <path stroke="#ffcf89" strokeWidth="3" d="M194 21V42"/>
      {strokes.slice(0, misses).map(d => <path key={d} className="hm-part" stroke="#fff4dd" strokeWidth="4" d={d}/>)}
    </g>
  </svg>;
}

/** While a guess is `busy`, more letters wait their turn.
 * `round` changes when another word starts. The focus of a replay button then moves to the round. */
export function GuessBoard({ word, guesses, round, over = false, busy = false, disabled, guess, setter = false, empty, showKeyboard = true }: {
  word: string; guesses: string[]; round: string; over?: boolean; busy?: boolean; disabled?: boolean; guess: (letter: string) => void;
  setter?: boolean; empty?: ReactNode; showKeyboard?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const keys = useBoardFocus(0);
  const canGuess = (letter: string) => !disabled && !!word && !guesses.includes(letter);

  const waiting = useRef<string[]>([]);
  const sent = useRef('');
  function send(letter: string) {
    if (!canGuess(letter)) return;
    if (busy) {
      if (letter !== sent.current && !waiting.current.includes(letter)) waiting.current.push(letter);
      return;
    }
    sent.current = letter;
    guess(letter);
  }
  useEffect(() => {
    if (busy) return;
    // Drop the rest if the last guess did not arrive.
    const letter = guesses.includes(sent.current) ? waiting.current.shift() : undefined;
    if (letter) send(letter);
    else waiting.current = [];
  }, [busy]);

  const shown = useRef(round);
  useEffect(() => {
    if (shown.current === round) return;
    shown.current = round;
    if (showKeyboard) keys.restart();
    else if (document.activeElement === document.body) panel.current?.querySelector('input')?.focus({preventScroll: true});
  }, [round]);
  // The entry form is gone once the word is set.
  const wasEmpty = useRef(!word);
  useEffect(() => {
    if (setter && word && wasEmpty.current && document.activeElement === document.body) panel.current?.focus({preventScroll: true});
    wasEmpty.current = !word;
  }, [!word]);

  const type = useRef<(event: KeyboardEvent) => void>(() => {});
  type.current = event => {
    const letter = event.key?.toUpperCase();
    if (!/^[A-Z]$/.test(letter ?? '') || event.repeat || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey
      || !canGuess(letter) || panel.current?.closest('[hidden], [inert]')
      || (event.target as Element).closest?.('input, textarea, select, [contenteditable=true], [role=listbox], [role=combobox]')
      || document.querySelector('#game-menu[aria-expanded=true], dialog[open], [aria-modal=true]')) return;
    keys.setActive(letters.indexOf(letter));
    send(letter);
  };
  useEffect(() => {
    if (!showKeyboard) return;
    const listen = (event: KeyboardEvent) => type.current(event);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, [showKeyboard]);

  const last = guesses.at(-1);
  const missed = guesses.filter(letter => !word.includes(letter));
  const left = strokes.length - missed.length;
  const letterCount = word.replaceAll(' ', '').length;
  const words = word.split(' ');
  return <div className="hm-board">
    <div className="hm-panel" ref={panel} tabIndex={-1}>
      <NightScene misses={missed.length} />
      <div className="hm-meter">
        <span>{word ? letterCount + ' letters' : 'New round'}</span>
        <span aria-hidden="true">{strokes.map((d,i) => <b key={d}>{i < left ? '♥' : '♡'}</b>)}</span>
        <span>{left} {left === 1 ? 'miss' : 'misses'} left</span>
      </div>
      {word ? <div className="hm-word" role="status" aria-live={over ? 'off' : 'polite'} aria-atomic="true"
        style={{'--longest': Math.max(...words.map(token => token.length))} as CSSProperties}>
        <span className="hm-reader">{last && `${last} is ${word.includes(last) ? '' : 'not '}in the ${words.length > 1 ? 'phrase' : 'word'}. `}{words.map(token => [...token].map(letter =>
          letter === '_' ? 'blank' : setter ? letter + (guesses.includes(letter) ? ' guessed' : ' not guessed') : letter
        ).join(' ')).join(', space, ')}. {left} incorrect guesses left.</span>
        {words.map((token,index) => <div className="hm-token" key={index} aria-hidden="true">
          {[...token].map((letter,i) => <span key={i}
            className={'hm-tile' + (letter === '_' ? '' : guesses.includes(letter) ? ' found' : ' revealed')}>
            {letter === '_' ? '' : letter}
          </span>)}
        </div>)}
      </div> : <div className="hm-empty">{empty}</div>}
      {setter && word && <div className="hm-setter-progress">
        <span>Underlined letters are guessed.</span>
        {missed.length > 0 && <span>Missed: <strong>{missed.join(' · ')}</strong></span>}
      </div>}
    </div>
    {showKeyboard && <div className="hm-keys" role="group" aria-label="Letters" ref={keys.board}>
      {letters.map((letter, i) => {
        const used = guesses.includes(letter);
        const hit = word.includes(letter);
        return <button key={letter} type="button" {...keys.square(i)} aria-disabled={!canGuess(letter) || undefined}
          className={used ? hit ? 'hit' : 'miss' : ''}
          onClick={() => send(letter)}>{letter}{used && <span className="sr-only"> {hit ? 'correct' : 'missed'}</span>}</button>;
      })}
    </div>}
  </div>;
}

export function Hangman() {
  const [{ answer, history, guesses }, setRound] = usePersistentState('arcade:hangman:v1',
    () => ({...firstRound(), guesses: [] as string[]}));
  useEffect(() => saveHistory(history), [history]);

  const word = [...answer].map(letter => guesses.includes(letter) ? letter : '_').join('');
  const won = !word.includes('_');
  const lost = guesses.filter(letter => !answer.includes(letter)).length >= 6;
  return <section className="hm-solo" aria-label="Hangman solo"><LearningTip tip={()=>won||lost?'Start another word to practice your guesses.':!guesses.length?'Start with common vowels such as E or A, then use the shape of the revealed word.':'Try '+('ETAOINSHRDLUCMFPGWYBVKXJQZ'.split('').find(letter=>!guesses.includes(letter))??'an unused letter')+'. Use the revealed pattern to narrow your guesses.'}/>
    <GuessBoard word={won || lost ? answer : word} guesses={guesses} round={answer} over={won || lost} disabled={won || lost}
      guess={letter => setRound(s => s.guesses.includes(letter) ? s : {...s, guesses: [...s.guesses, letter]})} />
    <div className="hm-tools">
      <strong>{won ? "You guessed it!" : lost ? "Out of guesses" : "Guess the word"}</strong>
      <GameAction inProgress={guesses.length > 0} result={won||lost ? won?'You guessed it!':'Out of guesses' : null} victory={won} detail={answer} className="restart" type="button" onClick={() => {
        setRound({...drawWord(history), guesses: []});
      }}>{won || lost ? "Play again" : "New word"}</GameAction>
    </div>
  </section>;
}

const seriesOptions = [{value: 0, label: 'Independent rounds'}, ...seriesLengths.map(length => ({value: length, label: `Best of ${length}`}))];

export function RockPaperScissors() {
  const ask = useConfirm();
  const [solo, save] = usePersistentState<Solo>('arcade:rps:v1', () => ({score: {wins: 0, losses: 0, draws: 0}}));
  const {round, score, pending, series} = solo;
  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => save(reveal), computerDelay(450));
    return () => clearTimeout(timer);
  }, [pending]);
  async function choose(length: number) {
    if (seriesStarted(series) && !await ask('Change the series? The series score will be lost.', 'Change series')) return;
    save(saved => newSeries(saved, seriesLengths.find(known => known === length)));
  }
  const outcome = round && result(round.player, round.computer);
  const title = outcome && { wins: 'You win!', losses: 'Computer wins!', draws: 'Draw.' }[outcome];
  const winner = series ? seriesWinner(series) : null;
  const standing = series && `You ${series.wins[0]} · Computer ${series.wins[1]}`;
  const why = round && `You: ${choices[round.player]} · Computer: ${choices[round.computer]}. ${reason(round.player, round.computer)}.`;
  const roundTitle = !series ? title : outcome && { wins: 'You win the round!', losses: 'Computer wins the round!', draws: 'Draw. Play it again.' }[outcome];
  const again = () => save(saved => newSeries(saved, saved.series?.length));
  return <section className="rps-game" aria-label="Rock, Paper, Scissors solo"><LearningTip tip={()=>pending||winner!==null?null:round?'Play another round. The computer selects randomly; previous choices do not predict its next move.':'Choose any move. Rock beats scissors, scissors beats paper, and paper beats rock. No choice has an inherent advantage against random play.'}/>
    <GameSetupChoice label="Series" value={series?.length ?? 0} options={seriesOptions} onChange={choose} disabled={!!pending} />
    <Duel player={(pending ?? round)?.player} opponent={round?.computer} rival="Computer" locked={false}
      waiting={pending ? 'Choosing…' : 'Waiting'} />
    {pending && <span aria-hidden="true"><Thinking /></span>}
    <ChoiceButtons disabled={!!pending} chosen={pending?.player} over={!!round} choose={player => save(saved => lock(saved, {player, computer: Math.floor(Math.random() * choices.length)}))} />
    <div className="arc-message" aria-live={round ? 'off' : 'polite'}>{round ? `${reason(round.player, round.computer)}. ${winner === null ? roundTitle : winner ? 'Computer wins the series!' : 'You win the series!'}`
      : pending ? `You chose ${choices[pending.player]}. The computer is choosing.` : 'Choose your move'}</div>
    {winner !== null ? <GameAction key="series" className="restart" result={winner ? 'Computer wins the series!' : 'You win the series!'} victory={!winner}
      detail={`Best of ${series!.length}: ${standing}. ${why ?? ''}`} onClick={again}>New series</GameAction>
      : round && <GameAction key="round" className="restart" result={roundTitle} victory={outcome === 'wins'}
        detail={series ? `${why} Series: ${standing}.` : why} onClick={() => save(nextRound)}>{series ? 'Next round' : 'Play again'}</GameAction>}
    {series && winner === null && <GameAction disabled={!!pending} inProgress={seriesStarted(series)} onClick={again}>New series</GameAction>}
    {series && <div className="arc-score rps-series">Best of {series.length} · First to {winsNeeded(series.length)} · {standing}</div>}
    <div className="arc-score">{series && 'All rounds: '}Wins {score.wins} · Losses {score.losses} · Draws {score.draws}</div>
  </section>;
}
