import './style.css';
import { useState } from 'react';

export const choices = ['Rock', 'Paper', 'Scissors'] as const;
const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
const words = ['ARCADE', 'CASTLE', 'JUNGLE', 'PLANET', 'RIDDLE', 'TURTLE', 'VOLCANO', 'WATERFALL'];
const pickWord = () => words[Math.floor(Math.random() * words.length)];

export function ChoiceButtons({ disabled, choose }: { disabled?: boolean; choose: (choice: number) => void }) {
  return <div className="hidden-round-choices">{choices.map((choice, index) =>
    <button key={choice} type="button" disabled={disabled} onClick={() => choose(index)}>{choice}</button>)}</div>;
}

export function GuessBoard({ word, guesses, disabled, guess }: {
  word: string; guesses: string[]; disabled?: boolean; guess: (letter: string) => void;
}) {
  const misses = guesses.filter(letter => !word.includes(letter)).length;
  return <>
    <p role="status" aria-label="Word and guesses remaining">{[...word].join(' ')} · {6 - misses} incorrect guesses left</p>
    <div className="hidden-round-choices" aria-label="Letters">
      {letters.map(letter => <button key={letter} type="button" disabled={disabled || guesses.includes(letter)}
        onClick={() => guess(letter)}>{letter}</button>)}
    </div>
  </>;
}

export function Hangman() {
  const [answer, setAnswer] = useState(pickWord);
  const [guesses, setGuesses] = useState<string[]>([]);
  const word = [...answer].map(letter => guesses.includes(letter) ? letter : '_').join('');
  const won = !word.includes('_');
  const lost = guesses.filter(letter => !answer.includes(letter)).length >= 6;
  return <section aria-label="Hangman solo">
    <p>Guess the computer’s word before you make six incorrect guesses.</p>
    <GuessBoard word={won || lost ? answer : word} guesses={guesses} disabled={won || lost}
      guess={letter => setGuesses(previous => previous.includes(letter) ? previous : [...previous, letter])} />
    {(won || lost) && <p role="status">{won ? 'You guessed the word!' : 'The word was ' + answer + '.'}</p>}
    <button type="button" onClick={() => { setAnswer(pickWord()); setGuesses([]); }}>New word</button>
  </section>;
}

export function RockPaperScissors() {
  const [round, setRound] = useState<{ player: number; computer: number }>();
  const [score, setScore] = useState({ wins: 0, losses: 0, draws: 0 });
  const result = (player: number, computer: number) =>
    player === computer ? 'draws' : (player - computer + 3) % 3 === 1 ? 'wins' : 'losses';
  return <section aria-label="Rock, Paper, Scissors solo">
    <p>Choose rock, paper, or scissors to play a round against the computer.</p>
    <ChoiceButtons choose={player => {
      const computer = Math.floor(Math.random() * choices.length);
      const outcome = result(player, computer);
      setRound({ player, computer });
      setScore(previous => ({ ...previous, [outcome]: previous[outcome] + 1 }));
    }} />
    <p role="status">{round && <>You chose {choices[round.player]}. The computer chose {choices[round.computer]}. {
      { wins: 'You win!', losses: 'Computer wins!', draws: 'Draw.' }[result(round.player, round.computer)]
    } </>}Wins {score.wins} · Losses {score.losses} · Draws {score.draws}</p>
  </section>;
}
