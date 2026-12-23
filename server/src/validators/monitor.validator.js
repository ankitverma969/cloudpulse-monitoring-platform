import mongoose from 'mongoose';
import { z } from 'zod';
import {
  DEFAULT_EXPECTED_STATUS_CODES,
  DEFAULT_MONITOR_INTERVAL_MINUTES,
  DEFAULT_MONITOR_TIMEOUT_MS,
  MAX_MONITOR_INTERVAL_MINUTES,
  MAX_MONITOR_TIMEOUT_MS,
  MIN_MONITOR_INTERVAL_MINUTES,
  MIN_MONITOR_TIMEOUT_MS,
  MONITOR_METHODS,
  MONITOR_STATUSES
} from '../models/constants.js';
import { sanitizeRequestHeaders, SsrfError } from '../utils/ssrf.js';

const headersSchema = z.record(z.string(), z.string()).superRefine((headers, ctx) => {
  try {
    sanitizeRequestHeaders(headers);
  } catch (err) {
    ctx.addIssue({
      code: 'custom',
      message: err instanceof SsrfError ? err.message : 'Invalid request headers'
    });
  }
});

export const monitorIdParamSchema = z.object({
  id: z
    .string({ error: 'Monitor ID is required' })
    .trim()
    .refine((value) => mongoose.Types.ObjectId.isValid(value), 'Invalid monitor ID format')
});

export const createMonitorSchema = z.object({
  name: z
    .string({ error: 'Monitor name is required' })
    .trim()
    .min(1, 'Monitor name cannot be empty')
    .max(120, 'Monitor name cannot exceed 120 characters'),
  url: z
    .string({ error: 'Target URL is required' })
    .trim()
    .min(1, 'Target URL is required')
    .max(2048, 'Target URL cannot exceed 2048 characters'),
  method: z.enum(MONITOR_METHODS).default('GET'),
  expectedStatusCodes: z
    .array(z.number().int().min(100).max(599))
    .min(1, 'At least one expected status code is required')
    .max(20, 'Cannot specify more than 20 expected status codes')
    .default([...DEFAULT_EXPECTED_STATUS_CODES]),
  intervalMinutes: z
    .number()
    .int()
    .min(MIN_MONITOR_INTERVAL_MINUTES)
    .max(MAX_MONITOR_INTERVAL_MINUTES)
    .default(DEFAULT_MONITOR_INTERVAL_MINUTES),
  timeoutMs: z
    .number()
    .int()
    .min(MIN_MONITOR_TIMEOUT_MS)
    .max(MAX_MONITOR_TIMEOUT_MS)
    .default(DEFAULT_MONITOR_TIMEOUT_MS),
  headers: headersSchema.optional().default({}),
  body: z.string().max(16384, 'Request body cannot exceed 16384 characters').nullable().optional(),
  isActive: z.boolean().optional().default(true)
});

export const updateMonitorSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Monitor name cannot be empty')
      .max(120, 'Monitor name cannot exceed 120 characters')
      .optional(),
    url: z
      .string()
      .trim()
      .min(1, 'Target URL cannot be empty')
      .max(2048, 'Target URL cannot exceed 2048 characters')
      .optional(),
    method: z.enum(MONITOR_METHODS).optional(),
    expectedStatusCodes: z
      .array(z.number().int().min(100).max(599))
      .min(1, 'At least one expected status code is required')
      .max(20, 'Cannot specify more than 20 expected status codes')
      .optional(),
    intervalMinutes: z
      .number()
      .int()
      .min(MIN_MONITOR_INTERVAL_MINUTES)
      .max(MAX_MONITOR_INTERVAL_MINUTES)
      .optional(),
    timeoutMs: z.number().int().min(MIN_MONITOR_TIMEOUT_MS).max(MAX_MONITOR_TIMEOUT_MS).optional(),
    headers: headersSchema.optional(),
    body: z
      .string()
      .max(16384, 'Request body cannot exceed 16384 characters')
      .nullable()
      .optional(),
    isActive: z.boolean().optional()
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one updatable field must be provided'
  });

export const listMonitorsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  isActive: z
    .enum(['true', 'false'])
    .transform((val) => val === 'true')
    .optional(),
  status: z.enum([MONITOR_STATUSES.UP, MONITOR_STATUSES.DOWN]).optional(),
  search: z.string().trim().max(100).optional(),
  sortBy: z
    .enum(['createdAt', 'updatedAt', 'name', 'lastCheckAt', 'lastStatus'])
    .default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc')
});
