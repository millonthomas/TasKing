import { onRequest } from 'firebase-functions/v2/https';
import { createTasKingApiApp } from './app.js';
import { getAdminAuth, getAdminFirestore } from './config/firebaseAdmin.js';
import { loadSecurityConfig } from './config/securityConfig.js';
import { verifyPersonalApiKeyInDb } from './services/apiKeyService.js';
import { createGoogleCalendarGateway } from './services/googleCalendarClient.js';

export { syncTaskToCalendar } from './triggers/onTaskWrittenSync.js';

const securityConfig = loadSecurityConfig();
const db = getAdminFirestore();
const auth = getAdminAuth();

const expressApp = createTasKingApiApp({
  db,
  securityConfig,
  authVerifiers: {
    verifyFirebaseIdToken: async (idToken: string) => {
      const decoded = await auth.verifyIdToken(idToken, true);
      return { uid: decoded.uid, email: decoded.email };
    },
    verifyPersonalApiKey: async (plaintextKey: string) =>
      verifyPersonalApiKeyInDb(db, plaintextKey)
  },
  calendarGateway: createGoogleCalendarGateway(securityConfig)
});

/**
 * Input: HTTPS request routed via Cloud Functions Gen 2 or Firebase Hosting rewrite `/api/**`.
 * Output: JSON REST API response.
 * Goal: Expose the TasKing REST API securely in europe-west1 for Web, Android, external apps, and AI agents.
 */
export const api = onRequest(
  {
    region: 'europe-west1',
    maxInstances: 10,
    timeoutSeconds: 60
  },
  expressApp
);
