import { expect, test } from 'vitest';
import { signInMethod } from './signInMethod';

test.each([
  [['google.com'], 'Signed in with Google'],
  [['password'], 'Signed in with email'],
  [['google.com', 'password'], 'Google and email sign-in'],
  [['password', 'google.com'], 'Google and email sign-in'],
  [[], 'Signed in'],
  [['github.com'], 'Signed in'],
  [['google.com', 'github.com'], 'Signed in'],
])('providers %j read as "%s"', (ids, text) => {
  expect(signInMethod(ids.map(providerId => ({ providerId })))).toBe(text);
});
