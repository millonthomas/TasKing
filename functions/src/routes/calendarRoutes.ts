import { Router } from 'express';
import type { Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import { requireFirebaseJwtOnly } from '../security/authMiddleware.js';
import {
  connectGoogleCalendar,
  disconnectGoogleCalendar,
  getCalendarConnectionStatus,
  runBidirectionalCalendarSync
} from '../services/calendarSyncService.js';
import type { GoogleCalendarGateway } from '../services/googleCalendarClient.js';

const connectCalendarSchema = z
  .object({
    authCode: z.string().min(10).max(2048),
    useDedicatedCalendar: z.boolean().optional().default(true),
    dedicatedCalendarName: z.string().trim().min(1).max(60).optional().default('TasKing'),
    bidirectionalSyncEnabled: z.boolean().optional().default(true)
  })
  .strict();

export interface CalendarRouterDeps {
  db: Firestore;
  encryptionKeyHex: string;
  gateway: GoogleCalendarGateway;
}

/**
 * Input: deps - Firestore instance, AES-256 encryption key, and Google Calendar gateway.
 * Output: Express Router serving `/api/v1/calendar` (restricted to Firebase JWT auth).
 * Goal: Securely connect, synchronize bidirectionally, check status, and disconnect Google Calendar.
 */
export function createCalendarRouter(deps: CalendarRouterDeps): Router {
  const router = Router();
  router.use(requireFirebaseJwtOnly);

  router.get('/status', async (req, res, next) => {
    try {
      const status = await getCalendarConnectionStatus(deps.db, req.principal!.uid);
      res.status(200).json({ calendar: status });
    } catch (error) {
      next(error);
    }
  });

  router.post('/connect', async (req, res, next) => {
    try {
      const parsed = connectCalendarSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'validation_error',
          message: 'Invalid Google Calendar connect payload.',
          details: parsed.error.flatten()
        });
        return;
      }

      const status = await connectGoogleCalendar(
        deps.db,
        req.principal!.uid,
        parsed.data.authCode,
        parsed.data.useDedicatedCalendar,
        parsed.data.dedicatedCalendarName,
        parsed.data.bidirectionalSyncEnabled,
        deps.encryptionKeyHex,
        deps.gateway
      );
      res.status(200).json({ calendar: status });
    } catch (error) {
      next(error);
    }
  });

  router.post('/sync', async (req, res, next) => {
    try {
      const summary = await runBidirectionalCalendarSync(
        deps.db,
        req.principal!.uid,
        deps.encryptionKeyHex,
        deps.gateway
      );
      res.status(200).json({ summary });
    } catch (error) {
      next(error);
    }
  });

  router.post('/disconnect', async (req, res, next) => {
    try {
      await disconnectGoogleCalendar(deps.db, req.principal!.uid);
      res.status(200).json({ disconnected: true });
    } catch (error) {
      next(error);
    }
  });

  return router;
}
