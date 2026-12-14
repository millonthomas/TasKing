import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

/**
 * Input: None.
 * Output: Initialized Firebase Admin App singleton.
 * Goal: Ensure Firebase Admin SDK is initialized exactly once across cold starts and tests.
 */
export function ensureFirebaseAdminInitialized(): void {
  if (getApps().length === 0) {
    initializeApp();
  }
}

/**
 * Input: None.
 * Output: Firebase Admin Firestore instance.
 * Goal: Provide centralized access to Firestore Admin SDK.
 */
export function getAdminFirestore(): Firestore {
  ensureFirebaseAdminInitialized();
  return getFirestore();
}

/**
 * Input: None.
 * Output: Firebase Admin Auth instance.
 * Goal: Provide centralized access to Firebase Auth token verification.
 */
export function getAdminAuth(): Auth {
  ensureFirebaseAdminInitialized();
  return getAuth();
}
