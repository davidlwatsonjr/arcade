export function hiddenView(match, seat) {
  const { secretWord, guesses = [], choices = {} } = match;
  if (match.game === 'hangman') {
    const reveal = seat === 1 || match.outcome !== null;
    const word = secretWord && [...secretWord].map(letter =>
      reveal || letter === ' ' || guesses.includes(letter) ? letter : '_').join('');
    return { word: word || '', guesses };
  }
  if (match.game === 'rock-paper-scissors') {
    return { choice: choices[seat] ?? null, revealedChoices: match.finishReason === 'played' ? choices : null,
      opponentChosen: choices[3 - seat] !== undefined };
  }
  return {};
}

export function playHiddenRound(match, seat, target) {
  if (match.game === 'rock-paper-scissors') {
    if (!Number.isInteger(target) || target < 0 || target > 2 || match.choices?.[seat] !== undefined) return false;
    match.choices = { ...match.choices, [seat]: target };
    const { 1: first, 2: second } = match.choices;
    if (first !== undefined && second !== undefined) {
      match.outcome = first === second ? 'draw' : (first - second + 3) % 3 === 1 ? 1 : 2;
    }
  } else if (!match.secretWord) {
    if (typeof target !== 'string' || target.length > 32 ||
        /[^A-Z ]/.test(target) || target !== target.trim() || target.includes('  ') ||
        target.replaceAll(' ', '').length < 3) return false;
    match.secretWord = target;
    match.turn = 2;
  } else {
    const guesses = match.guesses ?? [];
    if (typeof target !== 'string' || target.length !== 1 || !/^[A-Z]$/.test(target) || guesses.includes(target)) return false;
    match.guesses = [...guesses, target];
    if ([...match.secretWord].every(letter => letter === ' ' || match.guesses.includes(letter))) match.outcome = 2;
    else if (match.guesses.filter(letter => !match.secretWord.includes(letter)).length >= 6) match.outcome = 1;
  }
  if (match.outcome !== null) match.finishReason = 'played';
  return true;
}
