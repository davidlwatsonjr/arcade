/** Says how the player signs in, from the providers linked to the account and nothing else. */
export function signInMethod(providers: readonly { providerId: string }[]): string {
  const ids = [...new Set(providers.map(provider => provider.providerId))].sort().join();
  // Firebase names an emailed sign-in link "password".
  return ids === 'google.com' ? 'Signed in with Google'
    : ids === 'password' ? 'Signed in with email'
    : ids === 'google.com,password' ? 'Google and email sign-in'
    : 'Signed in';
}
