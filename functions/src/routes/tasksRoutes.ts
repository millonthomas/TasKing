import {
  createTaskSchema,
  updateTaskProgressSchema,
  updateTaskSchema,
  type TaskPriority,
  type TaskStatus,
  type TaskType
} from '@tasking/shared';
import { Router } from 'express';
import type { Firestore } from 'firebase-admin/firestore';
import { requireScope } from '../security/authMiddleware.js';
import {
  completeUserTask,
  createUserTask,
  deleteUserTask,
  getUserTaskById,
  listUserTasks,
  updateUserTask
} from '../services/taskService.js';

export interface TasksRouterDeps {
  db: Firestore;
  onTaskChanged?: (uid: string, taskId: string) => Promise<void>;
  onTaskDeleted?: (uid: string, deletedTask: import('@tasking/shared').Task) => Promise<void>;
}

/**
 * Input: deps - Firestore instance and optional async Calendar sync callbacks.
 * Output: Express Router serving `/api/v1/tasks`.
 * Goal: Provide secure, validated CRUD, progress, and completion endpoints for tasks.
 */
export function createTasksRouter(deps: TasksRouterDeps): Router {
  const router = Router();

  router.get('/', requireScope('tasks:read'), async (req, res, next) => {
    try {
      const uid = req.principal!.uid;
      const tasks = await listUserTasks(deps.db, uid, {
        status: req.query.status as TaskStatus | undefined,
        type: req.query.type as TaskType | undefined,
        categoryId: req.query.categoryId as string | undefined,
        priority: req.query.priority as TaskPriority | undefined,
        search: req.query.search as string | undefined
      });
      res.status(200).json({ tasks, count: tasks.length });
    } catch (error) {
      next(error);
    }
  });

  router.post('/', requireScope('tasks:write'), async (req, res, next) => {
    try {
      const parsed = createTaskSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'validation_error',
          message: 'Invalid task payload.',
          details: parsed.error.flatten()
        });
        return;
      }

      const uid = req.principal!.uid;
      const created = await createUserTask(deps.db, uid, parsed.data, 'api');
      if (deps.onTaskChanged) {
        await deps.onTaskChanged(uid, created.id).catch(() => undefined);
      }
      res.status(201).json({ task: created });
    } catch (error) {
      next(error);
    }
  });

  router.get('/:taskId', requireScope('tasks:read'), async (req, res, next) => {
    try {
      const task = await getUserTaskById(deps.db, req.principal!.uid, String(req.params.taskId));
      if (!task) {
        res.status(404).json({ error: 'not_found', message: 'Task not found.' });
        return;
      }
      res.status(200).json({ task });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:taskId', requireScope('tasks:write'), async (req, res, next) => {
    try {
      const parsed = updateTaskSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'validation_error',
          message: 'Invalid task update payload.',
          details: parsed.error.flatten()
        });
        return;
      }

      const uid = req.principal!.uid;
      const updated = await updateUserTask(deps.db, uid, String(req.params.taskId), parsed.data, 'api');
      if (!updated) {
        res.status(404).json({ error: 'not_found', message: 'Task not found.' });
        return;
      }
      if (deps.onTaskChanged) {
        await deps.onTaskChanged(uid, updated.id).catch(() => undefined);
      }
      res.status(200).json({ task: updated });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:taskId/progress', requireScope('tasks:write'), async (req, res, next) => {
    try {
      const parsed = updateTaskProgressSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'validation_error',
          message: 'Invalid progress payload.',
          details: parsed.error.flatten()
        });
        return;
      }

      const uid = req.principal!.uid;
      const updated = await updateUserTask(deps.db, uid, String(req.params.taskId), parsed.data, 'api');
      if (!updated) {
        res.status(404).json({ error: 'not_found', message: 'Task not found.' });
        return;
      }
      if (deps.onTaskChanged) {
        await deps.onTaskChanged(uid, updated.id).catch(() => undefined);
      }
      res.status(200).json({ task: updated });
    } catch (error) {
      next(error);
    }
  });

  router.post('/:taskId/complete', requireScope('tasks:write'), async (req, res, next) => {
    try {
      const uid = req.principal!.uid;
      const completed = await completeUserTask(deps.db, uid, String(req.params.taskId));
      if (!completed) {
        res.status(404).json({ error: 'not_found', message: 'Task not found.' });
        return;
      }
      if (deps.onTaskChanged) {
        await deps.onTaskChanged(uid, completed.id).catch(() => undefined);
      }
      res.status(200).json({ task: completed });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:taskId', requireScope('tasks:write'), async (req, res, next) => {
    try {
      const uid = req.principal!.uid;
      const deleted = await deleteUserTask(deps.db, uid, String(req.params.taskId));
      if (!deleted) {
        res.status(404).json({ error: 'not_found', message: 'Task not found.' });
        return;
      }
      if (deps.onTaskDeleted) {
        await deps.onTaskDeleted(uid, deleted).catch(() => undefined);
      }
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  return router;
}
