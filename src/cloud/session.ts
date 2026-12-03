import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { firebaseConfig } from './config';

export function arcadeAuth() {
  return getAuth(initializeApp(firebaseConfig, 'arcade-cloud'));
}
