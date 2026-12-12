export const firebaseConfig = {
  apiKey: import.meta.env.VITE_ARCADE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_ARCADE_FIREBASE_AUTH_DOMAIN,
  projectId: 'davidlwatsonjr',
  appId: import.meta.env.VITE_ARCADE_FIREBASE_APP_ID,
};
export const apiUrl: string | undefined = import.meta.env.VITE_ARCADE_API_URL;
export const cloudSavesEnabled = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.appId && apiUrl,
);

export const emailLinkEnabled = cloudSavesEnabled && import.meta.env.VITE_ARCADE_EMAIL_LINK_ENABLED === 'true';
