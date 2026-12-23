import { ApiError } from '../utils/apiError.js';

function formatZodIssues(issues) {
  return issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message
  }));
}

/**
 * Validate request body, query, and/or params against Zod schemas.
 * @param {{ body?: import('zod').ZodType, query?: import('zod').ZodType, params?: import('zod').ZodType }} schemas
 */
export function validateRequest(schemas) {
  return (req, _res, next) => {
    const validated = {};
    const errors = [];

    for (const part of ['params', 'query', 'body']) {
      const schema = schemas[part];
      if (!schema) {
        continue;
      }

      const result = schema.safeParse(req[part]);
      if (!result.success) {
        errors.push(...formatZodIssues(result.error.issues));
      } else {
        validated[part] = result.data;
        if (part === 'body') {
          req.body = result.data;
        }
      }
    }

    if (errors.length > 0) {
      next(ApiError.badRequest('Validation failed', errors, 'VALIDATION_ERROR'));
      return;
    }

    req.validated = { ...(req.validated || {}), ...validated };
    next();
  };
}
