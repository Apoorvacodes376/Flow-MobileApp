import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  initializeAuth,
  type Auth,
} from 'firebase/auth';
// Firebase's React Native entry provides this export, but its package typings omit it.
// @ts-expect-error React Native conditional export is missing from Firebase's public types.
import { getReactNativePersistence } from '@firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { Platform } from 'react-native';

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
};

const requiredConfig = [
  ['EXPO_PUBLIC_FIREBASE_API_KEY', firebaseConfig.apiKey],
  ['EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN', firebaseConfig.authDomain],
  ['EXPO_PUBLIC_FIREBASE_PROJECT_ID', firebaseConfig.projectId],
  ['EXPO_PUBLIC_FIREBASE_APP_ID', firebaseConfig.appId],
] as const;

const missingConfig = requiredConfig
  .filter(([, value]) => !value)
  .map(([key]) => key);

export const firebaseSetupMessage =
  missingConfig.length > 0
    ? `Firebase is not configured. Add ${missingConfig.join(', ')} to your .env file.`
    : null;

const firebaseApp = firebaseSetupMessage
  ? null
  : getApps().length > 0
    ? getApp()
    : initializeApp(firebaseConfig);

function initializeFirebaseAuth(): Auth | null {
  if (!firebaseApp) {
    return null;
  }

  if (Platform.OS === 'web') {
    return getAuth(firebaseApp);
  }

  return initializeAuth(firebaseApp, {
    persistence: getReactNativePersistence(AsyncStorage),
  });
}

export const auth = initializeFirebaseAuth();

export const db: Firestore | null = firebaseApp
  ? getFirestore(firebaseApp)
  : null;
