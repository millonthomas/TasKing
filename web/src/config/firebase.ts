import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  connectAuthEmulator,
  getAuth,
  GoogleAuthProvider,
  type Auth
} from 'firebase/auth';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore
} from 'firebase/firestore';

export interface FirebaseRuntimeServices {
  isConfigured: boolean;
  app: FirebaseApp | null;
  auth: Auth | null;
  db: Firestore | null;
  googleProvider: GoogleAuthProvider | null;
}

/**
 * Input: None (reads Vite environment variables).
 * Output: FirebaseRuntimeServices with offline-first Firestore cache enabled when configured.
 * Goal: Initialize Firebase Auth and offline-capable Firestore cleanly, falling back to local mode when cloud keys are absent.
 */
function initializeFirebaseServices(): FirebaseRuntimeServices {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY as string | undefined;
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined;

  if (import.meta.env.MODE === 'test' || !apiKey || !projectId) {
    return {
      isConfigured: false,
      app: null,
      auth: null,
      db: null,
      googleProvider: null
    };
  }

  const app = initializeApp({
    apiKey,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID
  });

  const auth = getAuth(app);
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager()
    })
  });

  if (import.meta.env.VITE_USE_EMULATORS === 'true') {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }

  const googleProvider = new GoogleAuthProvider();
  googleProvider.addScope('https://www.googleapis.com/auth/calendar');
  googleProvider.setCustomParameters({ prompt: 'select_account' });

  return {
    isConfigured: true,
    app,
    auth,
    db,
    googleProvider
  };
}

export const firebaseServices = initializeFirebaseServices();
