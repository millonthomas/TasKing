import { z } from 'zod';

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

export const createCategorySchema = z
  .object({
    name: z.string().trim().min(1, 'Category name is required').max(60),
    color: z.string().regex(HEX_COLOR_REGEX, 'Color must be a 6-digit hex code'),
    icon: z.string().trim().max(40).optional().default('folder'),
    order: z.number().int().min(0).max(10000).optional().default(0)
  })
  .strict();

export const updateCategorySchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    color: z.string().regex(HEX_COLOR_REGEX).optional(),
    icon: z.string().trim().max(40).optional(),
    order: z.number().int().min(0).max(10000).optional()
  })
  .strict();
