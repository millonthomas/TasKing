import { z } from 'zod';

export const createWidgetConfigSchema = z
  .object({
    name: z.string().trim().min(1, 'Widget name is required').max(80),
    selectedCategoryIds: z.array(z.string().min(1).max(128)).max(50).optional().default([]),
    selectedTaskIds: z.array(z.string().min(1).max(128)).max(200).optional().default([]),
    excludedTaskIds: z.array(z.string().min(1).max(128)).max(200).optional().default([]),
    includeCompleted: z.boolean().optional().default(false),
    groupBy: z.enum(['urgency', 'category', 'type', 'none']).optional().default('urgency'),
    androidAppWidgetId: z.number().int().nullable().optional().default(null)
  })
  .strict();

export const updateWidgetConfigSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    selectedCategoryIds: z.array(z.string().min(1).max(128)).max(50).optional(),
    selectedTaskIds: z.array(z.string().min(1).max(128)).max(200).optional(),
    excludedTaskIds: z.array(z.string().min(1).max(128)).max(200).optional(),
    includeCompleted: z.boolean().optional(),
    groupBy: z.enum(['urgency', 'category', 'type', 'none']).optional(),
    androidAppWidgetId: z.number().int().nullable().optional()
  })
  .strict();
