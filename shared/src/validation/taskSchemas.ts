import { z } from 'zod';

const ISO_DATE_STRING = z.string().datetime({ offset: true });

export const subtaskSchema = z
  .object({
    id: z.string().min(1).max(100),
    title: z.string().trim().min(1).max(200),
    isCompleted: z.boolean(),
    order: z.number().int().min(0)
  })
  .strict();

export const recurrenceRuleSchema = z
  .object({
    frequency: z.enum(['daily', 'weekly', 'monthly', 'custom_days']),
    interval: z.number().int().min(1).max(365),
    daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).optional()
  })
  .strict();

export const reminderConfigSchema = z
  .object({
    enabled: z.boolean(),
    offsetMinutesBefore: z.number().int().min(0).max(43200),
    preferredTimeOfDay: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .nullable()
      .optional(),
    snoozedUntil: ISO_DATE_STRING.nullable().optional()
  })
  .strict();

const baseTaskFields = {
  title: z.string().trim().min(1, 'Task title is required').max(200),
  description: z.string().max(5000).optional().default(''),
  type: z.enum(['deadline', 'scheduled', 'flexible']),
  categoryId: z.string().min(1).max(128).nullable().optional().default(null),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional().default('medium'),
  subtasks: z.array(subtaskSchema).max(100).optional().default([]),
  autoCompletionFromSubtasks: z.boolean().optional().default(true),
  deadlineAt: ISO_DATE_STRING.nullable().optional().default(null),
  hasDeadlineTime: z.boolean().optional().default(false),
  estimatedDurationMinutes: z.number().int().min(1).max(525600).nullable().optional().default(null),
  startAt: ISO_DATE_STRING.nullable().optional().default(null),
  endAt: ISO_DATE_STRING.nullable().optional().default(null),
  isAllDay: z.boolean().optional().default(false),
  completionMode: z.enum(['percentage', 'binary']).optional(),
  completionPercentage: z.number().int().min(0).max(100).optional().default(0),
  isCompleted: z.boolean().optional().default(false),
  isRecurring: z.boolean().optional().default(false),
  recurrenceRule: recurrenceRuleSchema.nullable().optional().default(null),
  personalGoalDate: ISO_DATE_STRING.nullable().optional().default(null),
  reminderConfig: reminderConfigSchema.nullable().optional().default(null)
};

export const createTaskSchema = z
  .object(baseTaskFields)
  .strict()
  .superRefine((data, ctx) => {
    if (data.type === 'deadline' && !data.deadlineAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['deadlineAt'],
        message: 'Deadline tasks require deadlineAt'
      });
    }
    if (data.type === 'scheduled') {
      if (!data.startAt || !data.endAt) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['startAt'],
          message: 'Scheduled tasks require both startAt and endAt'
        });
      } else if (Date.parse(data.endAt) <= Date.parse(data.startAt)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['endAt'],
          message: 'endAt must be strictly after startAt'
        });
      }
    }
    if (data.type === 'flexible' && data.isRecurring && !data.recurrenceRule) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['recurrenceRule'],
        message: 'Recurring tasks require a recurrenceRule'
      });
    }
  });

export const updateTaskSchema = z
  .object({
    title: z.string().trim().min(1).max(200).optional(),
    description: z.string().max(5000).optional(),
    type: z.enum(['deadline', 'scheduled', 'flexible']).optional(),
    categoryId: z.string().min(1).max(128).nullable().optional(),
    priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
    status: z.enum(['todo', 'in_progress', 'completed', 'archived']).optional(),
    subtasks: z.array(subtaskSchema).max(100).optional(),
    autoCompletionFromSubtasks: z.boolean().optional(),
    deadlineAt: ISO_DATE_STRING.nullable().optional(),
    hasDeadlineTime: z.boolean().optional(),
    estimatedDurationMinutes: z.number().int().min(1).max(525600).nullable().optional(),
    startAt: ISO_DATE_STRING.nullable().optional(),
    endAt: ISO_DATE_STRING.nullable().optional(),
    isAllDay: z.boolean().optional(),
    completionMode: z.enum(['percentage', 'binary']).optional(),
    completionPercentage: z.number().int().min(0).max(100).optional(),
    isCompleted: z.boolean().optional(),
    isRecurring: z.boolean().optional(),
    recurrenceRule: recurrenceRuleSchema.nullable().optional(),
    personalGoalDate: ISO_DATE_STRING.nullable().optional(),
    reminderConfig: reminderConfigSchema.nullable().optional()
  })
  .strict();

export const updateTaskProgressSchema = z
  .object({
    completionPercentage: z.number().int().min(0).max(100).optional(),
    isCompleted: z.boolean().optional(),
    subtasks: z.array(subtaskSchema).max(100).optional()
  })
  .strict();
