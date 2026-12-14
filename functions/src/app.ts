import cors from 'cors';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import type { Firestore } from 'firebase-admin/firestore';
import helmet from 'helmet';
import type { SecurityRuntimeConfig } from './config/securityConfig.js';
import { createApiKeysRouter } from './routes/apiKeysRoutes.js';
import { createCalendarRouter } from './routes/calendarRoutes.js';
import { createCategoriesRouter } from './routes/categoriesRoutes.js';
import { createPublicDiscoveryRouter } from './routes/openApiRoutes.js';
import { createTasksRouter } from './routes/tasksRoutes.js';
import { createWidgetsRouter } from './routes/widgetsRoutes.js';
import {
  createAuthMiddleware,
  type AuthVerifierDependencies
} from './security/authMiddleware.js';
import { createRateLimiterMiddleware } from './security/rateLimiter.js';
import {
  deleteCalendarEventForTask,
  syncSingleTaskToCalendar
} from './services/calendarSyncService.js';
import type { GoogleCalendarGateway } from './services/googleCalendarClient.js';
import { getUserTaskById } from './services/taskService.js';

export interface CreateAppDependencies {
  db: Firestore;
  securityConfig: SecurityRuntimeConfig;
  authVerifiers: AuthVerifierDependencies;
  calendarGateway: GoogleCalendarGateway;
}

/**
 * Input: deps - Injected Firestore, security config, auth verifiers, and Google Calendar gateway.
 * Output: Hardened Express application serving `/v1/*` and `/api/v1/*`.
 * Goal: Assemble the complete TasKing REST API with Helmet security headers, strict CORS, rate limiting, and error isolation.
 */
export function createTasKingApiApp(deps: CreateAppDependencies): Express {
  const app = express();
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' }
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || deps.securityConfig.allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS policy'));
      },
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key']
    })
  );

  app.use(express.json({ limit: '100kb' }));
  app.use(
    createRateLimiterMiddleware(
      deps.securityConfig.rateLimitMaxRequests,
      deps.securityConfig.rateLimitWindowMs
    )
  );

  const authMiddleware = createAuthMiddleware(deps.authVerifiers);

  const v1Router = express.Router();
  v1Router.use('/', createPublicDiscoveryRouter());
  v1Router.use(authMiddleware);

  v1Router.use(
    '/tasks',
    createTasksRouter({
      db: deps.db,
      onTaskChanged: async (uid, taskId) => {
        if (!deps.securityConfig.tokenEncryptionKeyHex) {
          return;
        }
        const task = await getUserTaskById(deps.db, uid, taskId);
        if (task) {
          await syncSingleTaskToCalendar(
            deps.db,
            uid,
            task,
            deps.securityConfig.tokenEncryptionKeyHex,
            deps.calendarGateway
          );
        }
      },
      onTaskDeleted: async (uid, deletedTask) => {
        if (!deps.securityConfig.tokenEncryptionKeyHex) {
          return;
        }
        await deleteCalendarEventForTask(
          deps.db,
          uid,
          deletedTask,
          deps.securityConfig.tokenEncryptionKeyHex,
          deps.calendarGateway
        );
      }
    })
  );

  v1Router.use('/categories', createCategoriesRouter(deps.db));
  v1Router.use('/widgets', createWidgetsRouter(deps.db));
  v1Router.use('/api-keys', createApiKeysRouter(deps.db));
  v1Router.use(
    '/calendar',
    createCalendarRouter({
      db: deps.db,
      encryptionKeyHex: deps.securityConfig.tokenEncryptionKeyHex,
      gateway: deps.calendarGateway
    })
  );

  app.use('/v1', v1Router);
  app.use('/api/v1', v1Router);

  app.use((_req, res) => {
    res.status(404).json({ error: 'not_found', message: 'Endpoint not found.' });
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    const isCorsError = err.message.includes('CORS');
    const statusCode = isCorsError ? 403 : 500;
    res.status(statusCode).json({
      error: isCorsError ? 'cors_forbidden' : 'internal_error',
      message: isCorsError ? 'Origin not allowed.' : 'An unexpected server error occurred.'
    });
  });

  return app;
}
