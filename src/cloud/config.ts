export const firebaseConfig = {
  apiKey: import.meta.env.VITE_ARCADE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_ARCADE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_ARCADE_FIREBASE_PROJECT_ID,
  messagingSenderId: import.meta.env.VITE_ARCADE_FIREBASE_SENDER_ID,
  appId: import.meta.env.VITE_ARCADE_FIREBASE_APP_ID,
};
export const apiUrl: string | undefined = import.meta.env.VITE_ARCADE_API_URL;
export const matchApiUrl: string | undefined = import.meta.env.VITE_ARCADE_MATCH_API_URL ||
  (apiUrl && apiUrl.replace(/\/+$/, '') + '/v1/pilot');
export const cloudSavesEnabled = Boolean(
  firebaseConfig.apiKey && firebaseConfig.authDomain && firebaseConfig.projectId && firebaseConfig.appId && apiUrl,
);

export const emailLinkEnabled = cloudSavesEnabled && import.meta.env.VITE_ARCADE_EMAIL_LINK_ENABLED === 'true';
