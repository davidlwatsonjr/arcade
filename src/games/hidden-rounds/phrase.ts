// Match the authoritative API's canonical phrase format. Keep a single trailing
// space while editing so a player can start the next word; trim on submission.
export const maxPhraseLength = 32;

export function cleanPhraseEntry(value: string) {
  return value.replace(/[^a-zA-Z ]/g, '').toUpperCase().replace(/ +/g, ' ').trimStart().slice(0, maxPhraseLength);
}

export function canSetPhrase(value: string) {
  return value === cleanPhraseEntry(value) && value.trim().replaceAll(' ', '').length >= 3;
}
