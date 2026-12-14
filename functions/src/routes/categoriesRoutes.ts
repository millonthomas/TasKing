import { createCategorySchema, updateCategorySchema } from '@tasking/shared';
import { Router } from 'express';
import type { Firestore } from 'firebase-admin/firestore';
import { requireScope } from '../security/authMiddleware.js';
import {
  createUserCategory,
  deleteUserCategory,
  listUserCategories,
  updateUserCategory
} from '../services/categoryService.js';

/**
 * Input: db - Firestore Admin instance.
 * Output: Express Router serving `/api/v1/categories`.
 * Goal: Expose validated CRUD endpoints for user task categories.
 */
export function createCategoriesRouter(db: Firestore): Router {
  const router = Router();

  router.get('/', requireScope('categories:read'), async (req, res, next) => {
    try {
      const categories = await listUserCategories(db, req.principal!.uid);
      res.status(200).json({ categories, count: categories.length });
    } catch (error) {
      next(error);
    }
  });

  router.post('/', requireScope('categories:write'), async (req, res, next) => {
    try {
      const parsed = createCategorySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'validation_error',
          message: 'Invalid category payload.',
          details: parsed.error.flatten()
        });
        return;
      }
      const created = await createUserCategory(db, req.principal!.uid, parsed.data);
      res.status(201).json({ category: created });
    } catch (error) {
      next(error);
    }
  });

  router.patch('/:categoryId', requireScope('categories:write'), async (req, res, next) => {
    try {
      const parsed = updateCategorySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: 'validation_error',
          message: 'Invalid category update payload.',
          details: parsed.error.flatten()
        });
        return;
      }
      const updated = await updateUserCategory(
        db,
        req.principal!.uid,
        String(req.params.categoryId),
        parsed.data
      );
      if (!updated) {
        res.status(404).json({ error: 'not_found', message: 'Category not found.' });
        return;
      }
      res.status(200).json({ category: updated });
    } catch (error) {
      next(error);
    }
  });

  router.delete('/:categoryId', requireScope('categories:write'), async (req, res, next) => {
    try {
      const deleteTasks = req.query.deleteTasks === 'true';
      const deleted = await deleteUserCategory(
        db,
        req.principal!.uid,
        String(req.params.categoryId),
        deleteTasks
      );
      if (!deleted) {
        res.status(404).json({ error: 'not_found', message: 'Category not found.' });
        return;
      }
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });

  return router;
}
