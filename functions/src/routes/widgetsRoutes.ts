import { createWidgetConfigSchema, updateWidgetConfigSchema } from '@tasking/shared';
import { Router } from 'express';
import type { Firestore } from 'firebase-admin/firestore';
import { requireScope } from '../security/authMiddleware.js';
import {
  createUserWidget,
  deleteUserWidget,
  getResolvedWidgetView,
  listUserWidgets,
  updateUserWidget
} from '../services/widgetService.js';

/**
 * Input: db - Firestore Admin instance.
 * Output: Express Router serving `/api/v1/widgets`.
 * Goal: Manage multi-widget configurations and return organized task lists ready for rendering.
 */
export function createWidgetsRouter(db: Firestore): Router {
  const router = Router();

  router.get('/', requireScope('widgets:read'), async (req, res, next) => {
    try {
      const widgets = await listUserWidgets(db, req.principal!.uid);
      res.status(200).json({ widgets, count: widgets.length });
    } catch (error) {
      next(error);
    }
  });

  router.post('/', requireScope('widgets:write'), async (req, res, next) => {
    try {
      const parsed = createWidgetConfigSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'validation_error',
          message: 'Invalid widget config payload.',
          details: parsed.error.flatten()
        });
        return;
      }
      const created = await createUserWidget(db, req.principal!.uid, parsed.data);
      res.status(201).json({ widget: created });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:widgetId', requireScope('widgets:write'), async (req, res, next) => {
    try {
      const parsed = updateWidgetConfigSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'validation_error',
          message: 'Invalid widget update payload.',
          details: parsed.error.flatten()
        });
        return;
      }
      const updated = await updateUserWidget(
        db,
        req.principal!.uid,
        String(req.params.widgetId),
        parsed.data
      );
      if (!updated) {
        res.status(404).json({ error: 'not_found', message: 'Widget configuration not found.' });
        return;
      }
      res.status(200).json({ widget: updated });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:widgetId', requireScope('widgets:write'), async (req, res, next) => {
    try {
      const deleted = await deleteUserWidget(db, req.principal!.uid, String(req.params.widgetId));
      if (!deleted) {
        res.status(404).json({ error: 'not_found', message: 'Widget configuration not found.' });
        return;
      }
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  router.get('/:widgetId/resolved-tasks', requireScope('widgets:read'), async (req, res, next) => {
    try {
      const resolved = await getResolvedWidgetView(
        db,
        req.principal!.uid,
        String(req.params.widgetId)
      );
      if (!resolved) {
        res.status(404).json({ error: 'not_found', message: 'Widget configuration not found.' });
        return;
      }
      res.status(200).json(resolved);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
