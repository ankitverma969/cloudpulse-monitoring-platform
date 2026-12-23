import mongoose from 'mongoose';
import { z } from 'zod';
import { INCIDENT_STATUSES, MONITOR_STATUSES } from '../models/constants.js';

const objectIdSchema = z
  .string()
  .trim()
  .refine((value) => mongoose.Types.ObjectId.isValid(value), 'Invalid ID format');

const isoDateStringSchema = z
  .string()
  .trim()
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Invalid ISO date string');

function addDateOrderRefinement(schema) {
  return schema.superRefine((data, ctx) => {
    if (data.from && data.to && Date.parse(data.from) >= Date.parse(data.to)) {
      ctx.addIssue({
        code: 'custom',
        path: ['from'],
        message: '"from" must be strictly earlier than "to"'
      });
    }
  });
}

export const incidentIdParamSchema = z.object({
  id: objectIdSchema
});

export const dashboardQuerySchema = addDateOrderRefinement(
  z.object({
    range: z.enum(['24h', '7d', '30d']).optional(),
    from: isoDateStringSchema.optional(),
    to: isoDateStringSchema.optional(),
    bucket: z.enum(['hour', 'day']).optional(),
    monitorId: objectIdSchema.optional(),
    recentIncidentsLimit: z.coerce.number().int().min(1).max(50).optional(),
    recentChecksLimit: z.coerce.number().int().min(1).max(50).optional()
  })
);

export const checkHistoryQuerySchema = addDateOrderRefinement(
  z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    monitorId: objectIdSchema.optional(),
    status: z.enum([MONITOR_STATUSES.UP, MONITOR_STATUSES.DOWN]).optional(),
    range: z.enum(['24h', '7d', '30d']).optional(),
    from: isoDateStringSchema.optional(),
    to: isoDateStringSchema.optional()
  })
);

export const listIncidentsQuerySchema = addDateOrderRefinement(
  z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum([INCIDENT_STATUSES.OPEN, INCIDENT_STATUSES.RESOLVED]).optional(),
    monitorId: objectIdSchema.optional(),
    from: isoDateStringSchema.optional(),
    to: isoDateStringSchema.optional()
  })
);
